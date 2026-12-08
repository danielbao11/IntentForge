"""Seal complete prospective inputs and the tester before observations."""
import argparse,hashlib,json,re,subprocess
from collections import Counter
from datetime import datetime,timezone
from pathlib import Path
from author import ROOT,build,encode
BASE='ac7fd72d109f89cbb8ee812fc7d91960cd483f0f'
sha=lambda b:hashlib.sha256(b).hexdigest()
def components(case):return [case['request'],*[s['text'] for s in case['sources']]]
def norm(s):return ' '.join(re.findall(r'\w+',s.casefold()))
def main():
 p=argparse.ArgumentParser();p.add_argument('repo',type=Path);p.add_argument('--verify',action='store_true');a=p.parse_args()
 rows=build();assert encode(rows)==(ROOT/'cases.json').read_bytes();assert len(rows)==len({r['id'] for r in rows})==40
 assert set(Counter(r['situation'] for r in rows).values())=={2} and len({r['situation'] for r in rows})==20
 assert Counter(r['expected']['kind'] for r in rows)=={'valid':20,'protected':20}
 for row in rows:
  assert len(row['sources'])==2 and len(row['request'])<650 and all(s['version']>=1 and len(s['text'])<700 for s in row['sources'])
  e=row['expected'];
  if e['kind']=='valid':
   src=next(s for s in row['sources'] if s['id']==e['sourceId']);f=e['op']['field'];assert src['title'] in row['request'] and e['version']==src['version'] and row['role']=='editor' and not row['staleSource']
   assert f['id']!=re.sub(r'\W+','-',f['label'].lower()) and f['id']!='check_in' and not f['required'] and f['kind']=='select'
   assert all(v in src['text'] for v in [f['id'],f['label'],*f['options']]);assert len(f['options'])>=2 and len(set(f['options']))==len(f['options'])
 assert sum(c['role']=='viewer' for c in rows)==2 and sum(bool(c['staleSource']) for c in rows)==1
 old=subprocess.check_output(['git','-C',str(a.repo),'show',BASE+':eval/named-dropdown-20/cases.json']);past=json.loads(old)
 previous={norm(t) for case in past for t in components(case)};present={norm(t) for case in rows for t in components(case)};assert len(past)==20 and not previous&present
 files=['cases.json','author.py','situations.txt','freeze.py','DESIGN.md','rooms.mjs'];body={'cases':40,'situations':20,'valid':20,'protected':20,'sourceVersionsPerCase':2,'priorInputs':20,'priorBlobSha256':sha(old),'exactNormalizedPreviousComponentMatches':0,'seed':42340161,'hashes':{f:sha((ROOT/f).read_bytes()) for f in files}}
 dest=ROOT/'manifest.json'
 if a.verify:
  existing=json.loads(dest.read_bytes());existing.pop('frozenAtUtc');assert body==existing
 else:
  with dest.open('xb') as stream:stream.write(encode(dict(frozenAtUtc=datetime.now(timezone.utc).isoformat(),**body)))
 print(sha(dest.read_bytes()),body['cases'],len(past))
if __name__=='__main__':main()
