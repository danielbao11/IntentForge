"""Independently check an archived 135-choice receipt. No application or grading imports."""
from collections import Counter
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re
import sys

def sha(data):
    return hashlib.sha256(data).hexdigest()

def parse(literal):
    """Parse exactly a whole supported dollar expression, keeping cent values and boundaries."""
    m=re.fullmatch(r'(\d+) dollars and (\d{1,2}) cents',literal)
    if m:return int(m[1])*100+int(m[2])
    m=re.fullmatch(r'(\d+) US dollars',literal)
    if m:return int(m[1])*100
    for pattern in [r'\$(\d+(?:\.\d{2})?)',r'(\d+(?:\.\d{2})?) (?:USD|dollars)',r'USD (\d+(?:\.\d{2})?)']:
        m=re.fullmatch(pattern,literal)
        if m:return int(100*Decimal(m[1]))
    raise ValueError(literal)

def check(root,receipt):
    manifest=(root/'manifest.json').read_bytes()
    pkg=json.loads(receipt.read_bytes())
    assert pkg['manifestSha256']==sha(manifest)
    hashes=json.loads(manifest)['hashes']
    def read(filename):
        b=(root/filename).read_bytes();assert hashes[filename]==sha(b);return json.loads(b)
    gold={e['id']:e for e in read('expected.json') if e['kind']=='proposal' and e['op'].get('target')=='priceCents'}
    cases={e['id']:e for e in read('inputs.json') if e['id'] in gold}
    outcomes={};expected_ids=set(cases)
    assert set(gold)==expected_ids and len(gold)==135
    assert pkg['modelCalls']==0
    answer={'receiptSha256':sha(receipt.read_bytes()),'manifestSha256':sha(manifest),'distinctValidPriceIds':len(cases),'arms':{}}
    for arm,part in pkg['arms'].items():
        rows=part['rows']; ids=[r['id'] for r in rows]
        assert len(ids)==len(set(ids)) and set(ids)==expected_ids
        counts={c:Counter() for c in ('all','direct','document')}
        successes=set(); multiples=0; literal_checks=0
        for r in rows:
            i=r['id'];case=cases[i];g=gold[i]
            source=g['evidence']['sourceId'];split='direct' if source=='request' else 'document'
            literal=g['evidence']['terms'][0]; op=g['op']; assert op['op']=='set' and op['value']==r['expectedCents']==parse(literal)
            assert r['source']==source
            text=case['request'] if split=='direct' else next(d['text'] for d in case['sources'] if d['id']==source)
            assert re.search(r'(?<!\w)'+re.escape(literal)+r'(?!\w|[,.]\d)',text), (i,literal,text)
            offered=r['distinctOfferedAmounts'];assert len(offered)==len(set(offered))<=r['offeredCount']
            multiples+=len(offered)>1
            if r['status']=='pending exact price':
                assert r['selectedLiteral']==literal and parse(r['selectedLiteral'])==op['value'] and op['value'] in offered
                successes.add(i);literal_checks+=1;label='exactPending'
            elif r['status']=='missing choice':
                assert r['selectedLiteral'] is None
                label='missingChoice'
            else:
                assert r['status']=='submission rejected';label='rejected'
            for c in ('all',split):counts[c].update(['cases',label])
        for split,c in counts.items():
            assert all(c[k]==part[split][k] for k in ['cases','exactPending','missingChoice','rejected'])
        assert multiples==part['multipleAmounts']
        outcomes[arm]=successes
        answer['arms'][arm]={'recount':counts,'distinctAmountsGreaterThanOne':multiples,'completeAuthorizedPriceLiteralChecks':literal_checks}
    gained=outcomes['reviewed']-outcomes['shipped'];lost=outcomes['shipped']-outcomes['reviewed']
    assert gained==set(pkg['gained']) and lost==set(pkg['lost'])
    def bysource(ids):
        return dict(Counter('direct' if gold[i]['evidence']['sourceId']=='request' else 'document' for i in sorted(ids)))
    def style(i):
        s=gold[i]['evidence']['terms'][0]
        if ' and ' in s:return 'dollars and cents'
        if 'US dollars' in s:return 'US dollars'
        if s.startswith('$'):return 'dollar symbol'
        if s.startswith('USD'):return 'currency before number'
        return 'currency after number'
    answer.update(gains=len(gained),gainIds=sorted(gained),gainsBySource=bysource(gained),gainsByNotation=dict(Counter(style(i) for i in sorted(gained))),losses=len(lost),lossIds=sorted(lost),retained=len(outcomes['reviewed']&outcomes['shipped']),rowOrLiteralMismatches=0)
    return answer
if __name__=='__main__':
    output=check(Path(sys.argv[1]),Path(sys.argv[2]));print(json.dumps(output,indent=2))
