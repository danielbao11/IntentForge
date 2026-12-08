"""Observe three isolated revision sources with archived replies; score only after observation."""
import argparse
from collections import Counter
import hashlib
import json
import shutil
import posixpath
from pathlib import Path
import subprocess
import tempfile
from grade import ARMS, assess, module, read, tallies
from diagnostics import diagnose

HERE=Path(__file__).resolve().parent
COHORTS=('interpreter-holdout-160','interpreter-confirmation-200','interpreter-citation-240','interpreter-resolution-300','interpreter-resolution-360','interpreter-resolution-420','interpreter-resolution-480','interpreter-confirmation-600','interpreter-transfer-720','interpreter-transfer-840')
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def git(repo,*args):
    return subprocess.check_output(['git',*args],cwd=repo).decode().strip()
def total(rows):
    result=tallies()
    for r in rows:
        result.update(r)
    return dict(result)

def save(path,data):
    with path.open('x') as stream:
        json.dump(data,stream,indent=2,sort_keys=True)
        stream.write('\n')
def archive(repo,ref,dest):
    dest.mkdir()
    packed=dest.with_suffix('.tar')
    subprocess.run(['git','archive','--output',packed,ref,'server','worker','packages','package.json'],cwd=repo,check=True)
    subprocess.run(['tar','-xf',packed,'-C',dest],check=True)
    packed.unlink()

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--evidence',type=Path,required=True)
    ap.add_argument('--prior-ref',required=True,help='Public Git commit or tree for the 22.3 runtime')
    ap.add_argument('--candidate',type=Path,required=True)
    ap.add_argument('--candidate-ref',help='Required for an immutable release receipt. Omit while developing to read the working tree.')
    ap.add_argument('--revision',default='workshop-interpreter/23')
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--cohort',action='append',choices=COHORTS)
    ap.add_argument('--legacy',action='store_true')
    args=ap.parse_args()
    evidence=args.evidence.resolve()
    candidate=args.candidate.resolve()
    out=args.out.resolve()
    out.mkdir(parents=True,exist_ok=False)
    latest=evidence/'eval/interpreter-transfer-840'
    identity=read(latest/'identity.json')
    # The graph is checked against the earlier published source receipts, using
    # content digests independently of any cleaned commit metadata.
    verifier=module(latest/'verify.py','sources')
    prior_graph=verifier.interpreter_sources(evidence,args.prior_ref)
    assert prior_graph==read(evidence/'eval/interpreter-remediation-22-3/runtime-files.json')
    prod_ref=identity['previousSha']
    prod_graph=verifier.interpreter_sources(evidence,prod_ref)
    assert prod_graph==identity['interpreterFiles']['previous']
    with tempfile.TemporaryDirectory() as t:
        temp=Path(t)
        prod=temp/'prod'
        prior=temp/'prior'
        archive(evidence,prod_ref,prod)
        archive(evidence,args.prior_ref,prior)
        if args.candidate_ref:
            child=temp/'candidate'
            archive(candidate,args.candidate_ref,child)
            candidate_graph=verifier.interpreter_sources(candidate,args.candidate_ref)
            assert all(sha(child/file)==val for file,val in candidate_graph.items())
        else:
            child=temp/'candidate'
            child.mkdir()
            for d in ['server','worker','packages']:
                shutil.copytree(candidate/d,child/d,ignore=shutil.ignore_patterns('node_modules','.wrangler','dist'))
            shutil.copyfile(candidate/'package.json',child/'package.json')
            candidate_graph={}
            todo={'server/ai.ts','worker/model-input.ts'}
            while todo:
                name=todo.pop()
                if name in candidate_graph:
                    continue
                blob=(child/name).read_bytes()
                candidate_graph[name]=hashlib.sha256(blob).hexdigest()
                for path in verifier.IMPORT.findall(blob.decode()):
                    todo.add(posixpath.normpath(posixpath.join(posixpath.dirname(name),path)))
        src={'production':{'ref':prod_ref,'files':prod_graph},'prior':{'ref':args.prior_ref,'files':prior_graph},
            'candidate':{'ref':args.candidate_ref or 'snapshot of development working tree','revision':args.revision,'files':candidate_graph},
            'nativeCallsMade':0,'hostedCalls':0}
        save(out/'identity.json',src)
        results=[]
        for name in args.cohort or COHORTS:
            location=evidence/'eval'/name
            hashes=read(location/'manifest.json')['hashes']
            if (location/'result-hashes.json').exists():
                hashes={**hashes,**read(location/'result-hashes.json')}
            for path,value in hashes.items():
                assert sha(location/path)==value,(name,path)
            ledger=out/(name+'.ndjson')
            subprocess.run(['node',HERE/'observe.mjs',evidence,name,prod,prior,child,args.revision,ledger],check=True)
            result=assess(location,ledger)
            result['nativeOnValidMisses']=diagnose(location,list(map(json.loads,ledger.read_text().splitlines())))
            result['evidence']={'originalOutcomes':sha(location/'outcomes.ndjson'),'physicalResponses':sha(location/'physical-responses.ndjson'),'derivedLedger':sha(ledger)}
            save(out/(name+'.json'),result)
            results.append(result)
            print(name,[(a,res['valid'],res['wrong'],res['unavailable']) for a,res in result['totals'].items()],flush=True)
        totals={a:total(r['totals'][a] for r in results) for a in ARMS}
        slices={k:{a:total(r['slices'].get(k,{}).get(a,{}) for r in results) for a in ARMS} for k in sorted(set().union(*(r['slices'] for r in results)))}
        changes={a:{k:sum(len(r['changes'][a][k]) for r in results) for k in results[0]['changes'][a]} for a in ('prior','production')}
        protected={a:sum(len(r['protectedEmits'][a]) for r in results) for a in ARMS}
        misses={a:sum((Counter(r['validMissFinalCodes'][a]) for r in results),Counter()) for a in ARMS}
        full={'studies':[r['study'] for r in results],'totals':totals,'bySlice':slices,'paired':changes,'protectedEmissions':protected,'validMissFinalCodes':misses,'nativelyReproducible':all(r['totals']['candidate']['unavailable']==0 for r in results),'newNativeCalls':0}
        if args.legacy:
            extra={}
            for a,source,rev in [('prior',prior,'workshop-interpreter/22.3'),('production',prod,'workshop-interpreter/18.1')]:
                extra[a]={}
                for n in [660,72]:
                    output=subprocess.check_output(['node',HERE/f'legacy{n}.mjs',source,child,evidence,rev,args.revision])
                    extra[a][str(n)]=json.loads(output)
            save(out/'legacy.json',extra)
        save(out/'summary.json',full)

if __name__=='__main__':
    main()
