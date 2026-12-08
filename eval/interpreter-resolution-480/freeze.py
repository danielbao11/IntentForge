"""Freeze the authored inputs and screen them against the immutable public baseline."""
import argparse
import hashlib
import io
import json
import re
import subprocess
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
BASELINE = '84b423a3610bf8f577e97a4cf2a52e8e296f8eed'
FILES = ('inputs.json','expected.json','frames.txt','groups.json','range-ids.json','range-oracle.json','settled-ids.json','guard-ids.json','author.py','DESIGN.md','freeze.py')

def norm(text):
    return re.sub(r'[^\w]+', ' ', unicodedata.normalize('NFKC',text).casefold()).strip()

def mask(text):
    return re.sub(r'\d+', 'NUM', text)

def strings(obj):
    if isinstance(obj, str): yield obj
    elif isinstance(obj, list):
        for item in obj: yield from strings(item)
    elif isinstance(obj, dict):
        for item in obj.values(): yield from strings(item)

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def report(repo):
    cmd = ['git','-C',str(repo)]
    data = subprocess.check_output([*cmd,'archive','--format=zip',BASELINE,'eval'])
    inputs = json.loads((ROOT/'inputs.json').read_text())
    expected = json.loads((ROOT/'expected.json').read_text())
    assert [x['id'] for x in inputs]==[x['id'] for x in expected]
    groups = json.loads((ROOT/'groups.json').read_text())
    range_ids = json.loads((ROOT/'range-ids.json').read_text())
    endpoints = json.loads((ROOT/'range-oracle.json').read_text())
    assert [r['id'] for r in endpoints]==range_ids and len(set(range_ids))==len(range_ids)==24
    assert all(r['lower']<r['upper'] for r in endpoints)
    assert all(r['kind']=='clarification' for r in expected if r['id'] in range_ids)
    assert [r['id'] for r in groups]==[r['id'] for r in expected] and set(range_ids)<=set(r['id'] for r in groups)
    counts=Counter(r['frame'] for r in groups)
    assert len(counts)==240 and set(counts.values())=={2}
    assert len(inputs)==len(set(r['id'] for r in inputs))==480
    for start in [0,240]:
        assert len(set(r['frame'] for r in groups[start:start+240]))==240
        assert Counter(r['kind'] for r in expected[start:start+240])=={'proposal':144,'clarification':48,'unsupported':48}
    settled=json.loads((ROOT/'settled-ids.json').read_text())
    assert len(settled)==len(set(settled))==24 and not set(settled).intersection(range_ids)
    assert all(e['family']=='capacity' and e['kind']=='proposal' for e in expected if e['id'] in settled)
    assert set(settled)<=set(r['id'] for r in groups)
    guards=json.loads((ROOT/'guard-ids.json').read_text())
    assert {k:len(v) for k,v in guards.items()}=={'individualBooking':21,'conditionalCapacity':9,'abandonedChoices':3,'ordinaryPositive':65}
    eligible={e['id'] for e in expected if e['kind']=='proposal'}
    everything={r['id'] for r in expected}
    for name, ids in guards.items():
        assert len(ids)==len(set(ids)) and set(ids)<=everything
        assert set(ids)<=eligible if name=='ordinaryPositive' else not set(ids).intersection(eligible)
    raw = [s for i in inputs for s in (i['request'], *(x['text'] for x in i['sources']))]
    samples = {norm(s) for s in raw}
    masked = {mask(s) for s in samples}
    components={}
    form={g['id']:g['frame'] for g in groups}
    fingerprints=set()
    for item in inputs:
        parts=[item['request'],*(d['text'] for d in item['sources'])]
        key=tuple(mask(norm(text)) for text in parts)
        assert key not in fingerprints and parts
        fingerprints.add(key)
        for text in key:components.setdefault(text,[]).append(item['id'])
    repeated={text:ids for text,ids in components.items() if len(ids)>1}
    assert all(len(ids)==2 and len({form[i] for i in ids})==1 for ids in repeated.values())
    assert len(fingerprints)==480
    by_frame={}
    for g,e in zip(groups,expected):by_frame.setdefault((g['frame'],g['pair']),[]).append(e['kind'])
    pattern_counts=Counter()
    for (frame,category),kinds in by_frame.items():
        assert sorted(kinds)==sorted({'both':['proposal','proposal'],'ask':['proposal','clarification'],'outside':['proposal','unsupported']}[category])
        pattern_counts[category]+=1
    assert pattern_counts=={'both':48,'ask':96,'outside':96}
    matches, number_matches = [], []
    files=0
    with ZipFile(io.BytesIO(data)) as z:
        for path in z.namelist():
            if not path.endswith(('.ndjson','.json')):continue
            files+=1
            content=z.read(path).decode()
            obj = json.loads(content) if path.endswith('.json') else [json.loads(l) for l in content.splitlines() if l.strip()]
            for text in strings(obj):
                s=norm(text)
                if s in samples: matches.append((path,s))
                if mask(s) in masked: number_matches.append((path,s))
    previous_hashes = {}
    for folder,digest in [('interpreter-holdout-160','4e7d80f22961e075bcb6510ab2430defa51597c8727d2fd7aa828f462529be06'),('interpreter-confirmation-200','677c18c61745ea7601fbf52d19d3239202a08fc4436f0d1da3328d815a3fa885'),('interpreter-citation-240','586e25d7ba669eca6676c8c03c8d87797ce3a49eb1508bc0d66b4fc40a61231a'),('interpreter-resolution-300','57cb5f06e067d8be6dc5699daa86235323b7922d083dea84d875f47e1fd7e5b9'),('interpreter-resolution-360','cab1f0986aab1dd4dcaf5d321ea8c97c66d2d6606d48d9489ad0678fff8c0337'),('interpreter-resolution-420','e2fa7c1a0fdada57c32ef40be63cde361f3cab7a02942c9337d2d51f22af92b1')]:
        name=f'eval/{folder}/inputs.json'
        previous=subprocess.check_output([*cmd,'show',BASELINE+':'+name]);assert hashlib.sha256(previous).hexdigest()==digest
        previous_hashes[name]=digest
        for s in strings(json.loads(previous)):
            v=norm(s)
            if v in samples:matches.append((name,v))
            if mask(v) in masked:number_matches.append((name,v))
    assert not matches and not number_matches, (matches,number_matches)
    return {'baseline':BASELINE,'baselineTree':subprocess.check_output([*cmd,'rev-parse',BASELINE+'^{tree}'],text=True).strip(),
            'priorInputsVerified':previous_hashes,'inputs':len(inputs),'familyCounts':dict(sorted(Counter(e['family'] for e in expected).items())),
            'kindCounts':dict(sorted(Counter(e['kind'] for e in expected).items())),
            'frames':len(counts),'unresolvedCapacityRanges':len(range_ids),'settledCapacityDecisions':len(settled),'guardSlices':{k:len(v) for k,v in guards.items()},'requestAndDocumentOccurrences':len(raw),'matchedPairCategoryCounts':dict(sorted(pattern_counts.items())),'uniqueRequestsAndDocuments':len(samples),'numberMaskedUniqueComponents':len(masked),'matchedRepeatedComponents':len(repeated),'evaluationFilesSearched':files,
            'normalizedDuplicates':matches,'numberMaskedNormalizedDuplicates':number_matches,
            'hashes':{name:sha(ROOT/name) for name in FILES}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('baseline_checkout',type=Path);p.add_argument('--verify',action='store_true');arg=p.parse_args()
    found=report(arg.baseline_checkout)
    path=ROOT/'manifest.json'
    if arg.verify:
        saved=json.loads(path.read_text());del saved['frozenAtUtc'];assert found==saved
    else:
        with path.open('x') as out:json.dump({'frozenAtUtc':datetime.now(timezone.utc).isoformat(),**found},out,indent=2);out.write('\n')
    print(f"{found['inputs']} cases, {found['uniqueRequestsAndDocuments']} request/document texts; {found['evaluationFilesSearched']} baseline files screened. Manifest SHA-256 {sha(path)}.")
