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
    assert [a['revision'],b['revision']]==['workshop-interpreter/23.3','workshop-interpreter/23.3.1']
    assert a['commit']=='ef24a138173f2111ef464046d963d4cd520b6d92'
    assert base['original300']==new['original300']=='616316c26e847fdc399ddc60824db6e62fed3e6d'
    assert base['cohorts'].keys()==new['cohorts'].keys() and base['studyDigests']==new['studyDigests']
    out={'earlier':a['commit'],'later':b['commit'],'original300':base['original300'],'cohorts':{},'legacy':{},'nativeCalls':0}
    modern=Counter()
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
        for ident,expected in answers.items():
            pair=(prev[ident],cur[ident])
            if any(not r['available'] for r in pair):
                changes['unavailable'].append(ident);continue
            graded=[]
            for r in pair:
                value=r['output'] or {}
                exact=rubric.classify(value,expected,cases[ident])=='exact'
                wrong=rubric.proposes(value) and not exact
                assert (exact,wrong)==second.rate(value,expected,cases[ident])
                graded.append((exact,wrong,rubric.proposal_signature(value) if wrong else None))
            old,now=graded
            for key,yes in [('gains',not old[0] and now[0]),('losses',old[0] and not now[0]),
               ('newOrChangedWrong',now[1] and (not old[1] or old[2]!=now[2])),('resolvedWrong',old[1] and not now[1])]:
                if yes:changes[key].append(ident)
        out['cohorts'][name]={'cases':len(cases),'changes':changes,'earlierLedgerSha256':hashes[0],'laterLedgerSha256':hashes[1]}
        modern['cases']+=len(cases)
        for k,v in changes.items():modern[k]+=len(v)
    with tempfile.TemporaryDirectory() as td:
        dirs=[Path(td)/'old',Path(td)/'new']
        for src,d in zip([a,b],dirs):archive(repo,src['commit'],d)
        refs=[a,b]
        reference_dir=Path(td)/'base';archive(repo,base['previous']['commit'],reference_dir)
        out['t05']=[]
        for runtime, revision in [(reference_dir,base['previous']['revision'])]+[(d,r['revision']) for d,r in zip(dirs,refs)]:
            text=subprocess.check_output(['node',Path(__file__).with_name('t05.mjs'),repo,runtime,revision])
            out['t05'].append(json.loads(text))
        for n in (660,72):
            r=subprocess.check_output(['node',common/f'legacy{n}.mjs',*dirs,repo,a['revision'],b['revision']])
            out['legacy'][str(n)]=json.loads(r)
    x=list(out['legacy']['660'].values());y=out['legacy']['72']
    for study,record in out['legacy']['660'].items():
        assert all(record[k][0]==base['legacy']['660'][study][k][1] and record[k][1]==new['legacy']['660'][study][k][1] for k in ('exact','validExact','wrong')),study
    assert y['totals']['released']==base['legacy']['72']['totals']['candidate']
    assert y['totals']['candidate']==new['legacy']['72']['totals']['candidate']
    out['totals']={'comparable':modern['cases']-modern['unavailable']+sum(r['assessed'] for r in x)+y['cases'],
        'exactGains':modern['gains']+sum(len(r['gains']) for r in x)+y['totals']['candidate']['exact']-y['totals']['released']['exact']+len(y['lost']),
        'allExactLosses':modern['losses']+sum(len(r['losses']) for r in x)+len(y['lost']),
        'allNewOrChangedWrong':modern['newOrChangedWrong']+sum(len(r['newWrong']) for r in x)+len(y['newWrong'])}
    out['t05Restored']='t05' in out['legacy']['660']['transfer']['gains']
    with args.out.open('x') as f:f.write(json.dumps(out,indent=2,sort_keys=True)+'\n')
    print(json.dumps({'totals':out['totals'],'t05Restored':out['t05Restored']}))
if __name__=='__main__':main()
