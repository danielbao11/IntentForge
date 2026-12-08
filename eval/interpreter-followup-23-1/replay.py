"""Replay 23.1 against three frozen comparators on disclosed data. The provider only serves archived exact requests."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ARMS = ('production', 'prior', 'measured', 'candidate')


def save(path, value):
    path.write_text(json.dumps(value, indent=2, sort_keys=True) + '\n')


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def audit(study, ledger, rub, independent):
    load = lambda name: json.loads((study / name).read_bytes())
    gold = {r['id']: r for r in load('expected.json')}
    inputs = {r['id']: r for r in load('inputs.json')}
    rows = [json.loads(line) for line in ledger.read_bytes().splitlines()]
    in_scope = {r['id'] for r in gold.values() if r['kind'] != 'proposal'}
    guards = load('guard-ids.json') if (study/'guard-ids.json').exists() else {}
    protected = set().union(*guards.values()) & in_scope
    table = {(r['id'],r['arm']):r for r in rows}
    assert len(rows) == len(table) == len(inputs)*len(ARMS) and set(gold) == set(inputs)
    counts = {a:Counter() for a in ARMS}
    targets = {}
    changes = {a:{k:[] for k in ('gainedValid','lostExact','newOrChangedWrong','resolvedWrong','unchangedWrong')} for a in ARMS[:-1]}
    failed,presigned = [], []
    for ident, g in gold.items():
        accrued = {}
        valid = g['kind'] == 'proposal'
        family = g.get('op',{}).get('target') or g.get('op',{}).get('op') or g['kind']
        for a in ARMS:
            r = table[ident,a]
            counter = Counter(scheduled=1, valid=int(valid), controls=int(not valid), protected=int(ident in protected))
            if r['available']:
                result = r['output'] or {}
                grade = rub.classify(result,g,inputs[ident])
                exact = grade == 'exact'
                wrong = rub.proposes(result) and not exact
                assert (exact,wrong) == independent.rate(result,g,inputs[ident])
                accrued[a] = (exact,wrong,rub.proposal_signature(result) if wrong else None)
                counter.update(assessed=1,exact=exact,validExact=valid and exact,wrong=wrong,offers=rub.proposes(result),
                               protectedProposals=ident in protected and rub.proposes(result), zeroAttempt=not r['nativeReceipts'],
                               reusedReplies=len(r['nativeReceipts']))
                if a=='candidate' and ident in protected and rub.proposes(result):
                    presigned.append({'id':ident,'op':result.get('ops'),'refs':result.get('refs')})
            else:
                failed.append({'arm':a,'id':ident,**r['absent']})
            counts[a].update(counter)
            targets.setdefault(family,{arm:Counter() for arm in ARMS})[a].update(counter)
        c = accrued.get('candidate')
        for a in ARMS[:-1]:
            x = accrued.get(a)
            if not c or not x: continue
            for k,yes in (('gainedValid',valid and c[0] and not x[0]),('lostExact',x[0] and not c[0]),
                          ('newOrChangedWrong',c[1] and (not x[1] or x[2]!=c[2])),
                          ('unchangedWrong',c[1] and x[1] and x[2]==c[2]),('resolvedWrong',x[1] and not c[1])):
                if yes: changes[a][k].append(ident)
    return {'cohort':study.name,'counts':counts,'byFamily':targets,'changes':changes,
            'unavailable':failed,'candidateProtectedProposals':presigned,'derivedLedgerSha256':digest(ledger),
            'sourceDigests':{n:digest(study/n) for n in ['inputs.json','expected.json','outcomes.ndjson','physical-responses.ndjson']}}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repository',required=True,type=Path,help='Evidence checkout including eval/source-intent-144 and the original 23 replay bundle')
    parser.add_argument('--candidate',required=True,type=Path,help='Candidate Git repository')
    parser.add_argument('--candidate-sha',required=True)
    parser.add_argument('--revision',default='workshop-interpreter/23.1')
    parser.add_argument('--output',required=True,type=Path)
    parser.add_argument('--only-144',action='store_true',help='Smoke test on the newest disclosed cohort only')
    args=parser.parse_args()
    repo=args.repository.resolve()
    evidence=repo/'eval'
    prev=evidence/'interpreter-source-proof-23'
    sys.path.insert(0,str(prev))
    from run import archive,COHORTS
    from grade import module
    rubric=module(evidence/'interpreter-resolution-300/grade.py','diagnostic_rubric')
    second=module(evidence/'interpreter-resolution-480/independent-score-480.py','secondary_rubric')
    gitgraph=module(evidence/'interpreter-transfer-840/verify.py','source_graph')
    modern=json.loads((evidence/'source-intent-144/identity.json').read_bytes())
    out=args.output.resolve()
    out.mkdir(parents=True,exist_ok=False)
    refs=[modern['sourceCommits'][a] for a in ('previous','retained','candidate')]+[args.candidate_sha]
    assert len(args.candidate_sha)==40
    paths=[repo,repo,repo,args.candidate.resolve()]
    versions=[modern['revisions'][a] for a in ('previous','retained','candidate')]+[args.revision]
    cohorts=['source-intent-144'] if args.only_144 else [*COHORTS,'source-intent-144']
    with tempfile.TemporaryDirectory() as td:
        tmp=Path(td); dirs=[tmp/a for a in ARMS]
        sources={}
        for a,r,p,d,v in zip(ARMS,refs,paths,dirs,versions):
            archive(p,r,d)
            graph=gitgraph.interpreter_sources(p,r)
            sources[a]={'commit':r,'revision':v,'graphSha256':gitgraph.graph_hash(graph)}
            assert all(digest(d/n)==h for n,h in graph.items())
        save(out/'identity.json',sources)
        results=[]
        for name in cohorts:
            study=evidence/name
            checks={**json.loads((study/'manifest.json').read_bytes())['hashes']}
            if (study/'result-hashes.json').exists():
                checks.update(json.loads((study/'result-hashes.json').read_bytes()))
            for n,h in checks.items(): assert digest(study/n)==h,(name,n)
            ledger=out/(name+'.ndjson')
            subprocess.run(['node',HERE/'observe.mjs',repo,name,*dirs,args.revision,ledger],check=True)
            result=audit(study,ledger,rubric,second)
            if name=='source-intent-144':
                original=json.loads((study/'score.json').read_bytes())['totals']
                for a,b in zip(ARMS,('previous','retained','candidate')):
                    for k in ('validExact','exact','wrong'):assert result['counts'][a][k]==original[b][k],(a,k)
            else:
                earlier=json.loads((prev/'cohorts'/(name+'.json')).read_bytes())
                # Comparators replay exactly the original 23 public three-arm evidence;
                # check complete outputs/receipts/order and not just aggregate grades.
                reconstructed=sha256()
                for line in ledger.read_text().splitlines():
                    r=json.loads(line)
                    if r['arm']=='candidate':continue
                    if r['arm']=='measured':line=line.replace('"arm":"measured"','"arm":"candidate"',1)
                    reconstructed.update((line+'\n').encode())
                assert reconstructed.hexdigest()==earlier['evidence']['derivedLedger'],name
            save(out/(name+'.json'),result)
            results.append(result)
        legacy={}
        if not args.only_144:
            for i,a in enumerate(ARMS[:-1]):
                legacy[a]={}
                for n in (660,72):
                    data=subprocess.check_output(['node',prev/f'legacy{n}.mjs',dirs[i],dirs[3],repo,versions[i],args.revision])
                    legacy[a][str(n)]=json.loads(data)
            save(out/'legacy.json',legacy)
        metrics=sorted(set().union(*(r['counts'][a] for r in results for a in ARMS)))
        totals={a:{k:sum(r['counts'][a].get(k,0) for r in results) for k in metrics} for a in ARMS}
        high={a:{k:sum(len(r['changes'][a][k]) for r in results) for k in results[0]['changes'][a]} for a in ARMS[:-1]}
        summary={'sources':sources,'cohorts':list(cohorts),'totals':totals,'paired':high,
                 'legacyAttempted':bool(legacy),'newNativeCalls':0, 'hostedCalls':0,
                 'unavailable':sum(len(r['unavailable']) for r in results)}
        if legacy:
            summary['legacyComparators']={}
            for a,vals in legacy.items():
                first=vals['660']; tail=vals['72']
                older=list(first.values())
                summary['legacyComparators'][a]={'comparable':sum(v['assessed'] for v in older),
                  'losses':sum(len(v['losses']) for v in older),'newWrong':sum(len(v['newWrong']) for v in older),
                  'unmatched':sum(len(v['unmatched']) for v in older),'citation72':tail}
        save(out/'summary.json',summary)
        print(json.dumps({k:v for k,v in summary.items() if k in ('totals','paired','unavailable')},indent=2))

if __name__=='__main__':
    main()
