"""Compare the two safety revisions case by case, including both legacy scoring protocols."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tempfile

def read(path):return json.loads(path.read_bytes())
def lines(path):return [json.loads(line) for line in path.read_bytes().splitlines()]
def digest(path):return sha256(path.read_bytes()).hexdigest()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for flag in ('repository','first','second','out'):parser.add_argument('--'+flag,type=Path,required=True)
    args=parser.parse_args()
    repo=args.repository.resolve()
    common=repo/'eval/interpreter-source-proof-23'
    sys.path.insert(0,str(common))
    from run import archive
    from grade import module
    rubric=module(repo/'eval/interpreter-resolution-300/grade.py','historical_rubric')
    second=module(repo/'eval/interpreter-resolution-480/independent-score-480.py','independent_audit')
    base=read(args.first/'results.json');new=read(args.second/'results.json')
    a=base['candidate'];b=new['candidate']
    assert a['revision']=='workshop-interpreter/23.3.1' and b['revision'] not in ('workshop-interpreter/23.2','workshop-interpreter/23.3','workshop-interpreter/23.3.1')
    assert a['commit']=='294abad0de1df9304c2b392abae5ab58ab87f8ff'
    assert base['original300']==new['original300']=='616316c26e847fdc399ddc60824db6e62fed3e6d'
    assert base['cohorts'].keys()==new['cohorts'].keys() and base['studyDigests']==new['studyDigests']
    out={'earlier':a['commit'],'later':b['commit'],'original300':base['original300'],'cohorts':{},'legacy':{},'sampledHistoricalFields':{},'nativeCalls':0}
    modern=Counter()
    native=Counter()
    for name in base['cohorts']:
        p=args.first/(name+'.candidate.ndjson');q=args.second/(name+'.candidate.ndjson')
        hashes=(digest(p),digest(q))
        assert hashes==(base['cohorts'][name]['candidateLedgerSha256'],new['cohorts'][name]['candidateLedgerSha256'])
        prev,cur=lines(p),lines(q)
        assert [r for r in prev if r['arm']!='candidate']==[r for r in cur if r['arm']!='candidate']
        prev={r['id']:r for r in prev if r['arm']=='candidate'}
        cur={r['id']:r for r in cur if r['arm']=='candidate'}
        cases={r['id']:r for r in read(repo/'eval'/name/'inputs.json')}
        answers={r['id']:r for r in read(repo/'eval'/name/'expected.json')}
        assert prev.keys()==cur.keys()==cases.keys()==answers.keys()
        changes={k:[] for k in ('gains','losses','newOrChangedWrong','resolvedWrong','unavailable')}
        transitions=Counter()
        field_counts={v:Counter() for v in ('baseline','candidate')}
        dispatch_changes=[]
        for ident,expected in answers.items():
            pair=(prev[ident],cur[ident])
            if any(not r['available'] for r in pair):
                changes['unavailable'].append(ident);continue
            old_ids,new_ids=pair[0]['nativeReceipts'],pair[1]['nativeReceipts']
            if not old_ids and not new_ids:key='zeroBoth'
            elif old_ids==new_ids:key='identicalIndexedPhysical'
            elif not new_ids:key='previousDispatchedNowZero'
            elif not old_ids:key='previousZeroNowDispatched'
            else:key='differentArchivedPhysicalSequence'
            transitions[key]+=1
            transitions['previousPhysicalRepliesRead']+=len(old_ids)
            transitions['candidatePhysicalRepliesRead']+=len(new_ids)
            if key in ('previousDispatchedNowZero','previousZeroNowDispatched','differentArchivedPhysicalSequence'):
                dispatch_changes.append({'id':ident,'previous':old_ids,'candidate':new_ids})
            graded=[]
            for r in pair:
                value=r['output'] or {}
                exact=rubric.classify(value,expected,cases[ident])=='exact'
                wrong=rubric.proposes(value) and not exact
                assert (exact,wrong)==second.rate(value,expected,cases[ident])
                graded.append((exact,wrong,rubric.proposal_signature(value) if wrong else None))
            old,now=graded
            if expected.get('op',{}).get('op')=='addField':
                for label,record,grade in zip(('baseline','candidate'),pair,graded):
                    proposed=rubric.proposes(record['output'] or {})
                    field_counts[label].update(scheduled=1,valid=1,protected=0,assessed=1,offers=proposed,
                        exact=grade[0],validExact=grade[0],wrong=grade[1],protectedProposals=0)
                kind='exact example' if now[0] else 'missed example'
                if kind not in out['sampledHistoricalFields']:
                    out['sampledHistoricalFields'][kind]={'cohort':name,'id':ident,'request':cases[ident]['request'],'expected':expected,
                        'baseline':{'code':pair[0]['code'],'output':pair[0]['output'],'nativeReceiptIds':old_ids},
                        'candidate':{'code':pair[1]['code'],'output':pair[1]['output'],'nativeReceiptIds':new_ids}}
            for key,yes in [('gains',not old[0] and now[0]),('losses',old[0] and not now[0]),
               ('newOrChangedWrong',now[1] and (not old[1] or old[2]!=now[2])),('resolvedWrong',old[1] and not now[1])]:
                if yes:changes[key].append(ident)
        out['cohorts'][name]={'cases':len(cases),'changes':changes,'earlierLedgerSha256':hashes[0],'laterLedgerSha256':hashes[1],'dispatchTransitions':transitions,'changedDispatchIds':dispatch_changes}
        assert dict(field_counts['baseline'])==base['cohorts'][name]['byFamily'].get('addField',{}).get('23.3.1',{})
        out.setdefault('fieldByCohort',{})[name]=field_counts
        native.update(transitions)
        modern['cases']+=len(cases)
        for k,v in changes.items():modern[k]+=len(v)
    with tempfile.TemporaryDirectory() as td:
        dirs=[Path(td)/'old',Path(td)/'new']
        for src,d in zip([a,b],dirs):archive(repo,src['commit'],d)
        historical_native=Counter(); historical_changed=[]
        for n in (660,72):
            meta=Path(td)/('dispatch-'+str(n)+'.json')
            script=Path(__file__).resolve().parent/('dispatch'+str(n)+'.mjs')
            r=subprocess.check_output(['node',script,*dirs,repo,a['revision'],b['revision'],meta])
            out['legacy'][str(n)]=json.loads(r)
            records=read(meta)
            assert len(records)==n and len({(entry['study'],entry['id']) for entry in records})==n
            for entry in records:
                x,y=entry['counts']
                if x is None or y is None:key='unavailable'
                elif not x and not y:key='zeroBoth'
                elif not x:key='previousZeroNowDispatched'
                elif not y:key='previousDispatchedNowZero'
                elif x==y:key='identicalIndexedPhysical'
                else:key='differentArchivedPhysicalSequence'
                historical_native[key]+=1
                historical_native['previousPhysicalRepliesRead']+=x or 0
                historical_native['candidatePhysicalRepliesRead']+=y or 0
                if key not in ('zeroBoth','identicalIndexedPhysical'):
                    historical_changed.append({**entry,'change':key})
        out['legacyNativeComparison']=historical_native
        out['changedLegacyDispatches']=historical_changed
    x=list(out['legacy']['660'].values());y=out['legacy']['72']
    for study,record in out['legacy']['660'].items():
        assert all(record[k][0]==base['legacy']['660'][study][k][1]  for k in ('exact','validExact','wrong')),study
    assert y['totals']['released']==base['legacy']['72']['totals']['candidate']
    out['totals']={'comparable':modern['cases']-modern['unavailable']+sum(r['assessed'] for r in x)+y['cases'],
        'exactGains':modern['gains']+sum(len(r['gains']) for r in x)+y['totals']['candidate']['exact']-y['totals']['released']['exact']+len(y['lost']),
        'allExactLosses':modern['losses']+sum(len(r['losses']) for r in x)+len(y['lost']),
        'allNewOrChangedWrong':modern['newOrChangedWrong']+sum(len(r['newWrong']) for r in x)+len(y['newWrong'])}
    out['modernNativeComparison']=native
    out['allNativeComparison']=native+historical_native
    out['preservedLegacyT05']='t05' not in out['legacy']['660']['transfer']['losses']
    with args.out.open('x') as f:f.write(json.dumps(out,indent=2,sort_keys=True)+'\n')
    print(json.dumps({'totals':out['totals'],'preservedLegacyT05':out['preservedLegacyT05'],'modernNativeComparison':native}))
if __name__=='__main__':main()
