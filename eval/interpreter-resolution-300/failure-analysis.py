"""Describe already-collected misses. No model invocation or change to the frozen grader."""
from collections import Counter, defaultdict
import argparse
import importlib.util
import json
from pathlib import Path
from grade import classify, read, rows

root = Path(__file__).resolve().parent
module = importlib.util.spec_from_file_location("price_tuple", root.parent / "interpreter-citation-240/pricing-misses.py")
price_tuple = importlib.util.module_from_spec(module)
module.loader.exec_module(price_tuple)

def analyze():
    cases, gold = [{r['id']: r for r in read(n)} for n in ('inputs.json', 'expected.json')]
    physical = {r['id']: r for r in rows('physical-responses.ndjson')}
    observations = {(r['id'],r['arm']): r for r in rows('outcomes.ndjson')}
    score = read('score.json')
    price_grades = defaultdict(Counter)
    traces = []
    for ident, expected in gold.items():
        if expected.get('op',{}).get('target') != 'priceCents':
            continue
        for arm in ('previous','candidate'):
            row = observations[ident,arm]
            final = row['result'].get('output') or {}
            key = classify(final, expected, cases[ident])
            category = 'exact' if key=='exact' else 'no native reply'
            native = None
            if key!='exact' and row['dispatches']:
                dispatch = row['dispatches'][-1]
                receipt = physical[dispatch['physical']]
                assert receipt['caseId']==ident and receipt['bodyHash']==dispatch['inputHash']
                native = json.loads(receipt['raw']['choices'][0]['message']['content'])
                edits = native.get('edits') if isinstance(native,dict) else None
                matches = [e for e in edits if price_tuple.matches_price(e,expected['op']['value'])] if isinstance(edits,list) else []
                if not matches: category='no matching price in compact edits'
                elif len(edits)!=1 or set(native)!={'edits'}: category='matching compact price alongside other output'
                elif len(matches[0])==2: category='single matching compact price without citation'
                else: category='single matching compact price with additional slots'
            price_grades[arm+' / '+expected['family']][category]+=1
            if arm=='candidate' and key!='exact':
                traces.append({'id':ident,'family':expected['family'],'category':category,
                               'finalCode':row['result'].get('code') or final.get('kind'),
                               'physicalRefs':[d['physical'] for d in row['dispatches']]})
    regressions = []
    for ident in score['paired']['lostBaselineExact']:
        before,after=(observations[ident,arm]['result'] for arm in ('previous','candidate'))
        regressions.append({'id':ident,'request':cases[ident]['request'],'sourceDocuments':cases[ident]['sources'],
                            'expected':gold[ident].get('op'),'previous':before['output'],'candidate':after['output'],
                            'candidateCode':after.get('code')})
    return {'method':'Post hoc. Counts only the final native compact edits tuple on a valid pricing miss. A matching amount alone does not establish permission, scope, or a usable source. Other envelopes are not counted as compact edits.',
            'pricesByArmAndFamily':price_grades,'candidatePricingMisses':traces,'lostPreviouslyExact':regressions}

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--verify',action='store_true')
    args=parser.parse_args()
    report=analyze()
    if args.verify:
        assert report==read('failure-analysis.json')
        print('Verified post hoc pricing and capacity traces.')
    else:
        print(json.dumps(report,indent=2))
