"""Descriptive post hoc analysis of final native replies on the 420 full-replication price cases."""
import argparse
import importlib.util
import json
from collections import Counter
from pathlib import Path
from grade import classify, read, rows

root = Path(__file__).resolve().parent
location = root.parent/'interpreter-citation-240/pricing-misses.py'
spec = importlib.util.spec_from_file_location('old_price_matcher', location)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def diagnose():
    inputs = {r['id']:r for r in read('inputs.json')}
    expected = {r['id']:r for r in read('expected.json') if r.get('op',{}).get('target')=='priceCents'}
    native = {r['id']:r for r in rows('physical-responses.ndjson')}
    counts = {arm:Counter() for arm in ('previous','candidate')}
    evidence = []
    for row in rows('outcomes.ndjson'):
        ident=row['id']
        if ident not in expected:continue
        arm=row['arm']; output=row['result'].get('output') or {};dispatch=row['dispatches'];gold=expected[ident]
        first = classify(output,gold,inputs[ident])
        detail = {'id':ident,'arm':arm,'grade':first,
                  'finalCode':row['result'].get('code') or output.get('kind'),
                  'authority':gold['evidence']['sourceId'],'physicalRefs':[d['physical'] for d in dispatch]}
        if first=='exact':category='exact after native reply' if dispatch else 'exact with no native reply'
        elif not dispatch:category='miss with no native reply'
        else:
            last=dispatch[-1]
            call=native[last['physical']]
            assert call['caseId']==ident and call['bodyHash']==last['inputHash']
            try:native_out=json.loads(call['raw']['choices'][0]['message']['content'])
            except (ValueError,TypeError):native_out=None
            edits=native_out.get('edits') if isinstance(native_out,dict) else None
            match=[e for e in edits if module.matches_price(e,gold['op']['value'])] if isinstance(edits,list) else []
            if match and len(edits)==1 and set(native_out)=={'edits'}:
                category='miss, correct compact price, no citation slot' if len(match[0])==2 else 'miss, correct compact price, additional slots'
            elif match:category='miss, correct compact price alongside other output'
            elif isinstance(native_out,dict) and ('ask' in native_out or native_out.get('choice')=='clarify' or native_out.get('kind')=='clarification'):category='miss, native clarification and no correct compact price'
            else:category='miss, no correct compact price found'
        counts[arm][category]+=1
        detail['category']=category
        evidence.append(detail)
    for arm in counts:assert sum(counts[arm].values())==len(expected)
    return {'condition':'Post hoc description of the final recorded native reply for each valid ticket-price case. A compact edit only matches when the field and exact amount both match the frozen oracle. The presence of the correct number alone is insufficient to establish source authority or scope. Other model envelopes are not normalized into price edits.',
            'validPricingCases':len(expected),'byArm':counts,'rows':evidence}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--verify',action='store_true');args=parser.parse_args()
    result=diagnose()
    if args.verify:
        assert result==read('price-diagnosis.json')
        print('Verified descriptive counts from the original stored replies.')
    else:print(json.dumps(result,indent=2))
