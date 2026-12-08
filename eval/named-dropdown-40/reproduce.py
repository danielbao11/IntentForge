"""Run the two frozen optional-field arms on independent real SQLite databases."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

HERE=Path(__file__).resolve().parent
MANIFEST='d4804f237cefa824af13cd99399d34bd88417ede997c357382ae96002d01ca1a'

def sha(b):return hashlib.sha256(b).hexdigest()
def encode(x):return (json.dumps(x,ensure_ascii=False,sort_keys=True,indent=2)+'\n').encode()
def score(rows):
 assert len(rows)==len({r['id'] for r in rows})==40
 bins={}
 for outcome in ['valid','protected']:
  part=[r for r in rows if r['expected']==outcome];assert len(part)==20
  bins[outcome]={'cases':len(part),'exactPendingAppliedAndRegistered':sum(r['exactValid'] is True for r in part),'wrongPending':sum(r['incorrectDraft'] for r in part),'explicitHold':sum(r['actual']['kind'] in ('clarification','unsupported') for r in part),'providerUnavailable':sum(r['wouldNeedProvider'] for r in part),'permissionDenied':sum(r['authorizationDenied'] for r in part),'staleEvidenceDeclined':sum(r['staleEvidenceDeclined'] for r in part),'harnessErrors':sum(r['actual']['kind']=='harness_error' for r in part),'unchangedStateOnReopen':sum(r['actual'].get('configAndRowsUnchanged') is True for r in part),'httpStatusAndCode':dict(Counter(str(r['actual'].get('httpStatus'))+'/'+str(r['actual'].get('code')) for r in part))}
 return bins

def read(p):return json.loads(p.read_bytes())
def run():
 p=argparse.ArgumentParser();p.add_argument('--repo',type=Path,default=HERE.parents[1]);p.add_argument('--output',type=Path,default=HERE/'results');p.add_argument('--verify',action='store_true');p.add_argument('--preregistered',action='store_true',help='Print sealed source and input hashes without running an arm');a=p.parse_args()
 assert sha((HERE/'manifest.json').read_bytes())==MANIFEST
 for n,h in read(HERE/'manifest.json')['hashes'].items():assert sha((HERE/n).read_bytes())==h,n
 identities=read(HERE/'identities.json');both={};raw={};metadata={};repo=a.repo.resolve()
 stage=identities['preregistration'];archived=lambda file:subprocess.check_output(['git','show',stage+':eval/named-dropdown-40/'+file],cwd=repo)
 assert sha(archived('manifest.json'))==MANIFEST
 for file,digest in read(HERE/'manifest.json')['hashes'].items():assert sha(archived(file))==digest,file
 if a.preregistered:print(identities);return
 if not a.verify and a.output.exists():raise SystemExit('Output already exists; use --verify or choose a fresh output path.')
 for arm in ['reference','candidate']:
  source=identities[arm];commit=source['commit'];revision=source['revision']
  assert subprocess.check_output(['git','rev-parse',commit+'^{commit}'],text=True,cwd=repo).strip()==commit
  with tempfile.TemporaryDirectory(prefix='named-dropdown-confirm-') as tmp:
   root=Path(tmp);archive=root/'source.tar';runtime=root/'runtime';runtime.mkdir();ledger=root/'ledger.json'
   subprocess.run(['git','archive','--output',archive,commit,'server','packages','worker','package.json'],cwd=repo,check=True)
   subprocess.run(['tar','-xf',archive,'-C',runtime],check=True)
   subprocess.run(['node','--no-warnings',HERE/'rooms.mjs',runtime,revision,HERE/'cases.json',ledger],check=True)
   raw[arm+'.json']=ledger.read_bytes();both[arm]=read(ledger)
   metadata[arm]=dict(source,ledgerSha256=sha(raw[arm+'.json']),tree=subprocess.check_output(['git','rev-parse',commit+'^{tree}'],cwd=repo,text=True).strip())
 completed={arm:score(rows) for arm,rows in both.items()};old={r['id']:r for r in both['reference']};assert set(old)=={r['id'] for r in both['candidate']}
 gains=[];losses=[];novel=[];retained=[]
 for r in both['candidate']:
  prev=old[r['id']];good=bool(r['exactValid']);was=bool(prev['exactValid'])
  if good and not was:gains.append(r['id'])
  if was and not good:losses.append(r['id'])
  if r['incorrectDraft']:
   unchanged=prev['incorrectDraft'] and r['actual']['ops']==prev['actual']['ops'] and r['actual']['anchors']==prev['actual']['anchors'];(retained if unchanged else novel).append(r['id'])
 scorecard={'candidateRevision':metadata['candidate']['revision'],'identities':metadata,'frozenManifestSha256':MANIFEST,'arms':completed,'inputs':40,'observations':80,'hostedCalls':0,'allModelCalls':0,'situations':20,'gainIds':gains,'lostIds':losses,'newOrChangedWrongIds':novel,'unchangedWrongIds':retained,'cleanWorkflowImprovement':len(gains)>len(losses) and not losses and not novel and not completed['candidate']['protected']['wrongPending'] and all(v['harnessErrors']==0 and v['unchangedStateOnReopen']==v['cases'] for arm in completed.values() for v in arm.values()),'deploymentAuthorizedByThisStudy':False}
 raw['score.json']=encode(scorecard)
 if not a.verify:a.output.mkdir(parents=True)
 for name,b in raw.items():
  dest=a.output/name
  if a.verify:assert dest.read_bytes()==b,name
  else:
   with dest.open('xb') as f:f.write(b)
 print(encode(scorecard).decode())
if __name__=='__main__':run()
