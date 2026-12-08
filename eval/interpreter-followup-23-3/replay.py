"""Replay a later safety check against immutable 23.2, using only the original local model replies."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

BASE='eb7927a5d201ac9542033968fb818bac871fc672'
BASE_REPORT='e03c29826e9ceebf196a51f6804ac63fbe869f07'
LOCK='aca638855a2323d5a0bd77db5f59a7ecbe519095'
BASE_REV='workshop-interpreter/23.2'
FIX_REV='workshop-interpreter/23.3'

def read(p): return json.loads(p.read_bytes())
def sha(p): return sha256(p.read_bytes()).hexdigest()
def lines(p):return [json.loads(s) for s in p.read_bytes().splitlines()]
def git(repo,*args): return subprocess.check_output(['git',*args],cwd=repo)
def save(p, value):
    with p.open('x') as f: f.write(json.dumps(value,indent=2,sort_keys=True)+'\n')
def source_id(p, commit, graph, rev):
    files=graph.interpreter_sources(p,commit)
    return {'commit':commit,'tree':git(p,'rev-parse',commit+'^{tree}').decode().strip(),
            'graph':graph.graph_hash(files),'revision':rev,'files':files}
def manifest(root, cohorts):
    paths={}
    for cohort in cohorts:
        folder=root/'eval'/cohort
        hashes=read(folder/'manifest.json')['hashes'].copy()
        if (folder/'result-hashes.json').exists():hashes.update(read(folder/'result-hashes.json'))
        for k,v in hashes.items():
            assert sha(folder/k)==v,(cohort,k)
        paths[cohort]={k:sha(folder/k) for k in ['inputs.json','expected.json','identity.json','outcomes.ndjson','physical-responses.ndjson']}
    return paths
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for n in ('repository','output'):parser.add_argument('--'+n,required=True,type=Path)
    parser.add_argument('--candidate',type=Path)
    parser.add_argument('--candidate-sha')
    parser.add_argument('--revision',choices=('workshop-interpreter/23.3','workshop-interpreter/23.3.1'),default=FIX_REV)
    parser.add_argument('--baseline-only',action='store_true')
    parser.add_argument('--baseline-cache',type=Path)
    parser.add_argument('--original-300',help='Immutable Git commit containing the original complete 300-case study')
    args=parser.parse_args()
    fix=args.revision.split('/')[-1]
    if not args.baseline_only:assert args.candidate and args.candidate_sha and args.original_300
    for ref in [args.candidate_sha,args.original_300]:
        if ref:assert re.fullmatch('[a-f0-9]{40}',ref)
    repo=args.repository.resolve();candidate=(args.candidate or repo).resolve()
    e=repo/'eval';earlier=e/'interpreter-followup-23-2';common=e/'interpreter-source-proof-23'
    sys.path.insert(0,str(common))
    from run import archive,COHORTS
    from grade import module
    graph=module(e/'interpreter-transfer-840/verify.py','graph')
    rubric=module(e/'interpreter-resolution-300/grade.py','primary_rubric')
    second=module(e/'interpreter-resolution-480/independent-score-480.py','second_rubric')
    groups=[*COHORTS,'source-intent-144','source-intent-240','source-intent-300']
    observed=manifest(repo,groups)
    if args.original_300:
        for n in ['inputs.json','expected.json','identity.json','outcomes.ndjson','physical-responses.ndjson','score.json','run.json','result-hashes.json','independent-results.json','manifest.json','groups.json','guard-ids.json']:
            fn='eval/source-intent-300/'+n
            assert git(repo,'show',args.original_300+':'+fn)==(repo/fn).read_bytes(),n
        assert git(repo,'show',LOCK+':eval/source-intent-300/identity.json')==(e/'source-intent-300/identity.json').read_bytes()
    out=args.output.resolve();out.mkdir(parents=True,exist_ok=False)
    baseline=out if args.baseline_only else args.baseline_cache
    if baseline:baseline=baseline.resolve()
    base_report=read(earlier/'results/historical.json')
    sources=base_report['comparisonSources']
    assert sources['candidate']['commit']==BASE
    original_score=read(e/'source-intent-300/score.json')
    original_outcomes={r['id']:r for r in lines(e/'source-intent-300/outcomes.ndjson') if r['arm']=='candidate'}
    assert len(original_outcomes)==300
    assert len(original_score['caseGrades'])==300
    if args.baseline_only:
        fixed=None;new=BASE
    else:
        fixed=source_id(candidate,args.candidate_sha,graph,args.revision)
        new=args.candidate_sha
        if baseline:
            meta=read(baseline/'baseline.json')
            assert meta['candidate']==sources['candidate'] and meta['originalSources']==observed
    summary={'evidenceType':'retrospective on previously disclosed synthetic requests','candidate':fixed,'previous':sources['candidate'],
             'original300':args.original_300,'studyDigests':observed,'hostedCalls':0,'newNativeCalls':0,
             'counts':{},'byFamily':{},'cohorts':{},'legacy':{},'known300':[]}
    with tempfile.TemporaryDirectory() as td:
        tmp=Path(td)
        prevs=[]
        for a in ('production','prior','measured','retained'):
            loc=tmp/a;archive(repo,sources[a]['commit'],loc);prevs.append(loc)
        base_dir=tmp/'23-2';archive(repo,BASE,base_dir)
        if not args.baseline_only:
            fix_dir=tmp/'23-3';archive(candidate,new,fix_dir)
            assert all(sha(fix_dir/n)==h for n,h in fixed['files'].items())
        for cohort in groups:
            old_ledger=(baseline or out)/(cohort+'.ndjson')
            if args.baseline_only or not baseline:
                subprocess.run(['node',earlier/'observe.mjs',repo,cohort,*prevs,base_dir,BASE_REV,old_ledger],check=True)
            rows=lines(old_ledger)
            if cohort!='source-intent-300':
                fn='eval/interpreter-followup-23-2/results/'+cohort+'.json'
                reference=json.loads(git(repo,'show',BASE_REPORT+':'+fn))
                assert sha(old_ledger)==reference['derivedLedgerSha256'],cohort
            else:
                prior={r['id']:r for r in rows if r['arm']=='candidate'}
                assert set(prior)==set(original_outcomes)
                for ident,r in prior.items():
                    x=original_outcomes[ident]
                    assert r['available'] and (r['output'],r['code'],r['nativeReceipts'])==(x['result'].get('output'),x['result'].get('code'),[d['physical'] for d in x['dispatches']]),ident
            if args.baseline_only:continue
            new_ledger=out/(cohort+'.candidate.ndjson')
            subprocess.run(['node',earlier/'observe.mjs',repo,cohort,*prevs,fix_dir,args.revision,new_ledger],check=True)
            new_rows=lines(new_ledger)
            assert [r for r in rows if r['arm']!='candidate']==[r for r in new_rows if r['arm']!='candidate'],cohort
            source=e/cohort
            gold={r['id']:r for r in read(source/'expected.json')}
            inputs={r['id']:r for r in read(source/'inputs.json')}
            guarded=(set().union(*read(source/'guard-ids.json').values()) if (source/'guard-ids.json').exists() else set())
            raw_by_arm={arm:{r['id']:r for r in records if r['arm']=='candidate'} for arm,records in [('23.2',rows),(fix,new_rows)]}
            assert all(s.keys()==gold.keys()==inputs.keys() for s in raw_by_arm.values())
            agg={a:Counter() for a in raw_by_arm};changes={k:[] for k in ('gainedValid','lostExact','newOrChangedWrong','resolvedWrong','unchangedWrong','unavailable')};by_family={}
            for ident,g in gold.items():
                valid=g['kind']=='proposal';protected=(not valid and ident in guarded);f=g.get('op',{}).get('target') or g.get('op',{}).get('op') or g['kind'];grades={}
                for arm,records in raw_by_arm.items():
                    r=records[ident]
                    values=Counter(scheduled=1,valid=int(valid),protected=int(protected))
                    if not r['available']:
                        changes['unavailable'].append([arm,ident,r['absent']])
                    else:
                        value=r['output'] or {};grade=rubric.classify(value,g,inputs[ident]);exact=grade=='exact'
                        wrong=rubric.proposes(value) and not exact
                        assert (exact,wrong)==second.rate(value,g,inputs[ident]),ident
                        grades[arm]=(grade,exact,wrong,rubric.proposal_signature(value) if wrong else None)
                        values.update(assessed=1,offers=rubric.proposes(value),exact=exact,validExact=valid and exact,wrong=wrong,protectedProposals=protected and rubric.proposes(value))
                    agg[arm].update(values);by_family.setdefault(f,{}).setdefault(arm,Counter()).update(values)
                if len(grades)!=2:continue
                _,old_exact,old_wrong,old_signature=grades['23.2'];_,now_exact,now_wrong,now_signature=grades[fix]
                for k,condition in [('gainedValid',valid and now_exact and not old_exact),('lostExact',old_exact and not now_exact),
                   ('newOrChangedWrong',now_wrong and (not old_wrong or now_signature!=old_signature)),
                   ('resolvedWrong',old_wrong and not now_wrong),('unchangedWrong',now_wrong and old_wrong and now_signature==old_signature)]:
                    if condition:changes[k].append(ident)
                if cohort=='source-intent-300' and old_wrong:
                    summary['known300'].append({'id':ident,'family':f,'expected':g['kind'],'protected':protected,
                          **{arm:{'grade':grades[arm][0],'kind':(r['output'] or {}).get('kind'),'output':r['output'],'code':r['code'],'originalReplyIds':r['nativeReceipts']}
                             for arm in raw_by_arm for r in [raw_by_arm[arm][ident]]}})
            for arm,t in agg.items():summary['counts'].setdefault(arm,Counter()).update(t)
            for f,arms in by_family.items():
                for arm,t in arms.items():summary['byFamily'].setdefault(f,{}).setdefault(arm,Counter()).update(t)
            summary['cohorts'][cohort]={'counts':agg,'changes':changes,'byFamily':by_family,'baselineLedgerSha256':sha(old_ledger),'candidateLedgerSha256':sha(new_ledger)}
        if args.baseline_only:
            save(out/'baseline.json',{'candidate':sources['candidate'],'originalSources':observed,'original300BaselineReproduced':True,'modern':5004,'modelCalls':0})
            print('23.2 baseline matched historical per-case hashes and all original 300 outputs, codes and physical receipt IDs.');return
        for n in [72,660]:
            data=subprocess.check_output(['node',common/f'legacy{n}.mjs',base_dir,fix_dir,repo,BASE_REV,args.revision])
            summary['legacy'][str(n)]=json.loads(data)
        old_legacy=json.loads(git(repo,'show',BASE_REPORT+':eval/interpreter-followup-23-2/results/legacy.json'))['production']
        for study,current in summary['legacy']['660'].items():
            old=old_legacy['660'][study]
            assert all(current[f][0]==old[f][1] for f in ('wrong','exact','validExact','observedRepliesRead','zeroAttemptOutcomes')),study
        assert summary['legacy']['72']['totals']['released']==old_legacy['72']['totals']['candidate']
    assert len(summary['known300'])==original_score['totals']['candidate']['wrong']
    prior=summary['cohorts']['source-intent-300']['counts']['23.2']
    for f in ['validExact','exact','wrong']:assert prior[f]==original_score['totals']['candidate'][f],f
    summary['modernCases']=sum(x['counts']['23.2']['scheduled'] for x in summary['cohorts'].values());assert summary['modernCases']==5004
    modern=[x['changes'] for x in summary['cohorts'].values()]
    l660=list(summary['legacy']['660'].values());l72=summary['legacy']['72']
    summary['comparable']=sum(x['counts'][fix]['assessed'] for x in summary['cohorts'].values())+sum(x['assessed'] for x in l660)+l72['cases']
    summary['outcomes']={'modernGainedValid':sum(len(x['gainedValid']) for x in modern),
        'modernLostExact':sum(len(x['lostExact']) for x in modern),'modernNewOrChangedWrong':sum(len(x['newOrChangedWrong']) for x in modern),
        'modernWrongResolved':sum(len(x['resolvedWrong']) for x in modern),'legacyLosses':sum(len(x['losses']) for x in l660)+len(l72['lost']),
        'legacyNewWrong':sum(len(x['newWrong']) for x in l660)+len(l72['newWrong']),
        'legacyUnavailable':sum(len(x['unmatched']) for x in l660)+len(l72['unavailable'])}
    outcomes=summary['outcomes']
    outcomes['allCaseExactLosses']=outcomes['modernLostExact']+outcomes['legacyLosses']
    outcomes['allCaseNewOrChangedWrong']=outcomes['modernNewOrChangedWrong']+outcomes['legacyNewWrong']
    summary['historicalPreservationPassed']=(summary['comparable']==5736 and outcomes['allCaseExactLosses']==0 and outcomes['allCaseNewOrChangedWrong']==0)
    summary['allFiveProtectedRecovered']=len(summary['known300'])==5 and all(row['protected'] and row[fix]['kind']!='proposal' for row in summary['known300'])
    summary['allFiveNowExact']=len(summary['known300'])==5 and all(row[fix]['grade']=='exact' for row in summary['known300'])
    save(out/'results.json',summary)
    print(json.dumps({k:v for k,v in summary.items() if k in ('candidate','comparable','outcomes','counts','allFiveProtectedRecovered','allFiveNowExact','historicalPreservationPassed') and k!='candidate'}, indent=2))
if __name__=='__main__':main()
