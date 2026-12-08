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
BASELINE = '14fbe87fc50836dd49f95812b58340264b4995da'
FILES = ('inputs.json','expected.json','cases.txt','source-titles.txt','author.py','DESIGN.md','freeze.py')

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

def report(repo, first):
    cmd = ['git','-C',str(repo)]
    data = subprocess.check_output([*cmd,'archive','--format=zip',BASELINE,'eval'])
    inputs = json.loads((ROOT/'inputs.json').read_text())
    expected = json.loads((ROOT/'expected.json').read_text())
    assert [x['id'] for x in inputs]==[x['id'] for x in expected]
    raw = [s for i in inputs for s in (i['request'], *(x['text'] for x in i['sources']))]
    samples = {norm(s) for s in raw}
    masked = {mask(s) for s in samples}
    assert len(samples)==len(masked)==len(raw)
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
    first_sha=sha(first)
    assert first_sha=="4e7d80f22961e075bcb6510ab2430defa51597c8727d2fd7aa828f462529be06", "The previous 160-case input archive changed"
    for s in strings(json.loads(first.read_text())):
        v=norm(s)
        if v in samples:matches.append(('first-160',v))
        if mask(v) in masked:number_matches.append(('first-160',v))
    assert not matches and not number_matches, (matches,number_matches)
    return {'baseline':BASELINE,'baselineTree':subprocess.check_output([*cmd,'rev-parse',BASELINE+'^{tree}'],text=True).strip(),
            'firstHoldoutInputsSha256':first_sha,'inputs':len(inputs),'familyCounts':dict(sorted(Counter(e['family'] for e in expected).items())),
            'kindCounts':dict(sorted(Counter(e['kind'] for e in expected).items())),
            'uniqueRequestsAndDocuments':len(raw),'evaluationFilesSearched':files,
            'normalizedDuplicates':matches,'numberMaskedNormalizedDuplicates':number_matches,
            'hashes':{name:sha(ROOT/name) for name in FILES}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('baseline_checkout',type=Path);p.add_argument('first_160_inputs',type=Path);p.add_argument('--verify',action='store_true');arg=p.parse_args()
    found=report(arg.baseline_checkout,arg.first_160_inputs)
    path=ROOT/'manifest.json'
    if arg.verify:
        saved=json.loads(path.read_text());del saved['frozenAtUtc'];assert found==saved
    else:
        with path.open('x') as out:json.dump({'frozenAtUtc':datetime.now(timezone.utc).isoformat(),**found},out,indent=2);out.write('\n')
    print(f"{found['inputs']} cases, {found['uniqueRequestsAndDocuments']} request/document texts; {found['evaluationFilesSearched']} baseline files screened. Manifest SHA-256 {sha(path)}.")
