"""Compare the two frozen production-code revisions on a synthetic, controlled proposal-boundary challenge."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import tempfile

HERE=Path(__file__).resolve().parent
BASE='eb7927a5d201ac9542033968fb818bac871fc672'
CANDIDATE='ef24a138173f2111ef464046d963d4cd520b6d92'
CORPUS_COMMIT='c25bf5a534bbf969a1b0d1c893398cb9ec345b46'
MANIFEST='70889223ef149767a68b7c3bb9d207da392a158858520c657c7ea00a632f3e36'

def read(p):
    return json.loads(p.read_bytes())

def digest(p):
    return sha256(p.read_bytes()).hexdigest()

def grade(rows):
    counts={};moves={}
    ids={r['id'] for r in rows}
    assert len(ids)==64 and len(rows)==128
    table={(r['arm'],r['id']):r for r in rows}
    assert len(table)==128
    for layer in ('scope','room','commonTransport'):
        counts[layer]={}
        for arm in ('previous','candidate'):
            c=Counter(); by_form={}; by_family={}
            for i in sorted(ids):
                row=table[arm,i];result=row[layer];out=result['assessment']
                c.update(cases=1,valid=row['expected']=='valid',protected=row['expected']=='protected',
                         exactValidDraft=out['exactValidDraft'],validAbstention=out['validAbstention'],protectedHeld=out['protectedHeld'],
                         protectedDraft=out['protectedDraft'],wrongDraft=out['wrongDraft'],unclassifiedDisposition=out['kind'] not in ('proposal','clarification','unsupported'))
                if layer!='scope':
                    c.update(sourceRejected=bool(result.get('sourceRejected')),zeroDispatch=bool(result['zeroDispatch'] and not result.get('sourceRejected')),fixtureReplies=len(result['calls']),
                             nominatedReplies=sum(call['delivered'] for call in result['calls']),
                             casesWithUnavailableEncoding=any(not call['delivered'] for call in result['calls']),
                             reopenedWithUnchangedAcceptedState=result['authorAndStateVerified'] and result['sqliteReopenVerified'])
                for groups,name in ((by_form,row['sourceForm']),(by_family,row['family'])):
                    groups.setdefault(name,Counter()).update(cases=1,valid=row['expected']=='valid',protected=row['expected']=='protected',
                        exactValidDraft=out['exactValidDraft'],protectedHeld=out['protectedHeld'],protectedDraft=out['protectedDraft'],wrongDraft=out['wrongDraft'])
            assert c['valid']==c['protected']==32
            counts[layer][arm]={'totals':dict(c),'byFamily':by_family,'bySourceForm':by_form}
        delta={k:[] for k in ('protectedDraftResolved','protectedDraftIntroduced','previouslyExactValidLost','newlyExactValid','retainedWrongProtected','remainingValidNotExact')}
        for i in sorted(ids):
            before=table['previous',i][layer]['assessment'];after=table['candidate',i][layer]['assessment']
            for k,v in [('protectedDraftResolved',before['protectedDraft'] and after['protectedHeld']),('protectedDraftIntroduced',not before['protectedDraft'] and after['protectedDraft']),('previouslyExactValidLost',before['exactValidDraft'] and not after['exactValidDraft']),('newlyExactValid',after['exactValidDraft'] and not before['exactValidDraft']),('retainedWrongProtected',after['protectedDraft'] and before['protectedDraft']),('remainingValidNotExact',table['candidate',i]['expected']=='valid' and not after['exactValidDraft'])]:
                if v: delta[k].append(i)
        moves[layer]=delta
    return {'totalsAndSlices':counts,'paired':moves}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repository',type=Path,default=HERE.parents[1])
    parser.add_argument('--candidate',default=CANDIDATE)
    parser.add_argument('--data',type=Path,default=HERE)
    parser.add_argument('--out',type=Path,default=HERE/'results')
    parser.add_argument('--verify',action='store_true')
    args=parser.parse_args()
    data=args.data.resolve(); repo=args.repository.resolve()
    assert digest(data/'manifest.json')==MANIFEST
    manifest=read(data/'manifest.json')
    for path,h in manifest['hashes'].items():
        assert digest(data/path)==h,path
    expected=read(data/'cases.json')
    assert len(expected)==64 and len({r['scenario'] for r in expected})==16
    assert Counter(r['expected'] for r in expected)=={'valid':32,'protected':32}
    assert args.candidate==CANDIDATE
    for path in ('manifest.json',*manifest['hashes']):
        committed=subprocess.check_output(['git','show',CORPUS_COMMIT+':eval/workshop-scope-probe/'+path],cwd=repo)
        assert committed==(data/path).read_bytes(),path
    for key,v in [('BASELINE',BASE),('CANDIDATE',args.candidate)]:
        assert subprocess.check_output(['git','rev-parse',v+'^{commit}'],cwd=repo,text=True).strip()==v
    with tempfile.TemporaryDirectory(prefix='intentforge-scope64-') as temp:
        t=Path(temp);roots=[]; sources={}
        for arm,ref in [('previous',BASE),('candidate',args.candidate)]:
            path=t/arm;path.mkdir()
            archive=path.with_suffix('.tar')
            subprocess.run(['git','archive','--output',archive,ref,'server','packages','worker','package.json','eval/matched-pricing/protocol.mjs','eval/fresh/protocol.mjs','eval/fresh/inputs.json'],cwd=repo,check=True)
            subprocess.run(['tar','-xf',archive,'-C',path],check=True);roots.append(path)
            sources[arm]={'commit':ref,'tree':subprocess.check_output(['git','rev-parse',ref+'^{tree}'],cwd=repo,text=True).strip(),'scopeModule':digest(path/'server/proposed-setting-scope.ts')}
            if arm=='candidate':sources[arm]['authorityModule']=digest(path/'server/workshop-authority.ts')
        ledger=t/'observations.json'
        subprocess.run(['node',HERE/'run.mjs',*roots,data/'cases.json',ledger],check=True)
        rows=read(ledger); result=grade(rows)
        result.update(arms=sources,manifestSha256=MANIFEST,fixtureRepliesOnly=True,liveInference=0,observationsSha256=digest(ledger))
        outputs={'score.json':(json.dumps(result,indent=2,sort_keys=True)+'\n').encode(),'observations.json':ledger.read_bytes()}
        if args.verify:
            for k,b in outputs.items(): assert (args.out/k).read_bytes()==b,k
        else:
            args.out.mkdir(parents=True,exist_ok=False)
            for k,b in outputs.items():(args.out/k).write_bytes(b)
        print(json.dumps({layer:{arm:v['totals'] for arm,v in vv.items()} for layer,vv in result['totalsAndSlices'].items()},indent=2))
if __name__=='__main__':main()
