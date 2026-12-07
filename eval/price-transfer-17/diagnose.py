"""Describe (without accepting) Qwen's first raw edit on actionable pricing examples."""
from collections import Counter
import json
from pathlib import Path
HERE=Path(__file__).resolve().parent

def diagnose():
    rows={r['id']:r for r in map(json.loads,(HERE/'results/local-receipts.ndjson').read_text().splitlines())}
    cases=[]
    for case in json.loads((HERE/'expected.json').read_text()):
        if case['kind']!='proposal' or case['id'] not in rows:continue
        raw=rows[case['id']]['physical']; response={}
        if raw:
            try:response=json.loads(raw[0]['rawText'])
            except (ValueError, KeyError):pass
        edits=response.get('edits',[]) if isinstance(response,dict) else []
        first=edits[0] if isinstance(edits,list) and edits and isinstance(edits[0],list) else []
        v=first[1] if len(first)>1 else None
        exact=type(v) is int and v==case['op']['value']
        cases.append({'id':case['id'],'family':case['family'],'firstTarget':first[0] if first else None,'edits':len(edits) if isinstance(edits,list) else 0,
                      'missingThirdElement':len(first)<3,'firstIntegerMatchesCents':exact,'matchingIntegerWithThirdElement':exact and len(first)>2,
                      'exactContractLiteral':any(isinstance(e,list) and len(e)>=2 and e[0]=='price' and e[1] in case['evidence']['terms'] for e in edits)})
    return {'scope':'first observed raw local response on actionable cases; third-element presence does not establish correct provenance','count':len(cases),
            'onlyPriceCents':sum(c['firstTarget']=='priceCents' and c['edits']==1 for c in cases),
            **{k:sum(c[k] for c in cases) for k in ('missingThirdElement','firstIntegerMatchesCents','matchingIntegerWithThirdElement','exactContractLiteral')},'rows':cases}
if __name__=='__main__': print(json.dumps(diagnose(),indent=2))
