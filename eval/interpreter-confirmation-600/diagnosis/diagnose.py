"""Describe the frozen 600-case run without loading the application or a model."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
PINS = {
    'manifest.json': '615ab298f1968390d933593dca964576c9cfc19311910ea89f59b447b4f9f0e6',
    'outcomes.ndjson': '3e05ceb4c5316ded315d4569ff198778dce5b7056ffe0b20d006c1da32cecca1',
    'physical-responses.ndjson': 'f1647d5aedd3c7a8959509c4b418f3c08ce7504a33dca00ac6376da9a62b8bb6',
    'price-diagnosis.json': 'c9dfaa7349f954b25c631fa3e32e7c6db184fa139db86e11de9e6c8d9b4ae45e',
    'score.json': 'e73ebcbeb4ac1101a501b6377ac242b91676db8a777f0432c19207d138eee804',
    'independent-600.json': '2e3aa9bcf0350146cfa8c7a46a54d9170d83949d8d50cb8ad3f80b4c1b581c63',
    'identity.json': '5d6504fc1089ab352c138a9d4d97a04c964bbdb2b249cd6500bdc580ea9e22c2',
}
OLD_PRICE = {'miss, correct compact price, no citation slot', 'miss, correct compact price, additional slots',
             'miss, correct compact price alongside other output'}
def digest(data):
    return hashlib.sha256(data).hexdigest()

def unpack(path, expected_hash):
    b=path.read_bytes()
    assert digest(b)==expected_hash,path.name
    if path.suffix=='.ndjson':return [json.loads(l) for l in b.splitlines() if l.strip()]
    return json.loads(b)

def source(identifier, gold):
    sid=gold['evidence']['sourceId']
    return 'request-'+identifier if sid=='request' else sid

def price_detail(raw, call, item, gold, original, grade):
    """Keep the previous price diagnostic's tuple-match universe; split it into observable patterns."""
    i=item['id'];term=gold['evidence']['terms'][0];wanted=source(i,gold)
    if grade=='exact':
        return {'partition':'exact after native reply' if call else 'exact without native reply'}
    assert call, i
    reply=json.loads(raw);edits=reply.get('edits',[])
    if original in OLD_PRICE:
        # All 76 previously identified native numeric matches on these specific rows use priceCents.
        matches=[e for e in edits if isinstance(e,list) and len(e)>=2 and e[0]=='priceCents' and type(e[1]) is int and e[1]==gold['op']['value']]
        assert len(matches)==1,(i,original,edits)
        edit=matches[0]; mixed=len(edits)>1 or set(reply)!={'edits'}
        pp=json.loads(call['body']['messages'][1]['content'])['passages']
        ptr=edit[2] if len(edit)>2 else None
        assert ptr is None or isinstance(ptr,str) and ptr in pp, (i,ptr)
        cited=pp.get(ptr)
        if not cited: how='absent'
        elif cited[0]!=wanted:how='wrong source'
        elif not re.search(r'(?<!\w)'+re.escape(term)+r'(?!\w|[,.]\d)',cited[2]):how='wrong passage in authorized source'
        else:how='authorized source containing whole literal'
        return {'partition':('matching price plus other output' if mixed else 'single matching price')+' / '+how,
                'matchingTuple':edit,'citationStatus':how,'citedPassage':cited}
    assert original in ('miss, no correct compact price found','miss, native clarification and no correct compact price')
    if 'ask' in reply:return {'partition':'native asked for clarification'}
    if 'outside' in reply:return {'partition':'native declined as outside scope'}
    assert isinstance(edits,list) and edits,(i,reply)
    prices=[e[1] for e in edits if isinstance(e,list) and len(e)>=2 and e[0]=='priceCents']
    if not prices:return {'partition':'other targets only','targets':[e[0] for e in edits]}
    assert all(type(value) is int and value!=gold['op']['value'] for value in prices)
    return {'partition':'nominated an incorrect price','nominatedCents':prices,
            'repeatedStandingPrice':call is not None and all(x==json.loads(call['body']['messages'][1]['content'])['current']['priceCents'] for x in prices)}

def diagnose(study):
    docs={k:unpack(study/k,h) for k,h in PINS.items()}
    m=docs['manifest.json']; pins=m['hashes']
    gold={r['id']:r for r in unpack(study/'expected.json',pins['expected.json']) if r['kind']=='proposal'}
    cases={r['id']:r for r in unpack(study/'inputs.json',pins['inputs.json'])}
    grades={r['id']:r for r in docs['score.json']['caseGrades']}
    candidate=[r for r in docs['outcomes.ndjson'] if r['arm']=='candidate']
    assert len(candidate)==len({r['id'] for r in candidate})==600
    rows={r['id']:r for r in candidate}
    physical={r['id']:r for r in docs['physical-responses.ndjson']};assert len(physical)==599
    for call in physical.values():
        text=json.dumps(call['body'],separators=(',',':'),ensure_ascii=False)
        assert digest(text.encode())==call['bodyHash']
    old={r['id']:r for r in docs['price-diagnosis.json']['rows'] if r['arm']=='candidate'}
    assert Counter(r['category'] for r in old.values())==docs['price-diagnosis.json']['byArm']['candidate']
    outcomes=Counter(); families=defaultdict(Counter); failures=Counter();prices=Counter();code_split=Counter();wrong_current=0
    native_by_family=defaultdict(Counter);n_missing_cite=0;n_right=0;recs=[]
    for i,g in sorted(gold.items()):
        item=cases[i];term=g['evidence']['terms'][0]
        allowed=item['request'] if g['evidence']['sourceId']=='request' else next(x['text'] for x in item['sources'] if x['id']==g['evidence']['sourceId'])
        assert term in allowed
        r=rows[i];res=r['result'];out=res.get('output') or {};grade=grades[i]['candidate']
        mode=out.get('kind') or 'no validated output'
        reason=res.get('reason') or out.get('question') or out.get('reason')
        refs=r['dispatches'];assert len(refs)<=1
        call=physical[refs[-1]['physical']] if refs else None
        if call:assert call['caseId']==i and call['bodyHash']==refs[-1]['inputHash']
        raw=call['raw']['choices'][0]['message']['content'] if call else None
        if raw is None:shape='no model dispatch'
        else:
            try: n=json.loads(raw)
            except ValueError:n=None
            shape=' / '.join(sorted(n.keys())) if isinstance(n,dict) and n else 'invalid envelope'
        rec={'id':i,'family':g['family'],'expectedOperation':g['op'],'authorizedSource':g['evidence']['sourceId'],'literal':term,
             'caseGrade':grade,'previousGrade':grades[i]['previous'],'productOutcome':mode,'interpreterCode':res.get('code'),
             'recordedReason':reason,'physicalId':call['id'] if call else None,'nativeEnvelope':shape,'rawNativeContent':raw}
        if grade!='exact' and mode=='proposal':rec['incorrectProposal']=out
        families[g['family']]['all']+=1
        if grade=='exact':families[g['family']]['exact']+=1
        else:
            outcomes[mode]+=1;families[g['family']][mode]+=1;native_by_family[g['family']][shape]+=1
            if mode=='no validated output':failures[reason]+=1
        if i in old:
            prev=old[i]
            assert prev['grade']==grade and prev['physicalRefs']==[d['physical'] for d in refs]
            rec['price']=price_detail(raw,call,item,g,prev['category'],grade)
            rec['price']['priorCategory']=prev['category']
            prices[rec['price']['partition']]+=1
            if 'matchingTuple' in rec['price']:
                n_right+=1
                if rec['price']['citationStatus']=='absent':n_missing_cite+=1
                if rec['price']['partition']=='single matching price / authorized source containing whole literal':
                    code_split[mode]+=1
            wrong_current+=int(rec['price'].get('repeatedStandingPrice',False))
        recs.append(rec)
    counts=docs['independent-600.json']['counts']['candidate']
    assert sum(outcomes.values())==counts['actionable']-counts['actionableExact']==321
    assert len(recs)==360 and sum(prices.values())==len(old)==135
    summary={'dataHashes':PINS,'totalRequests':600,'eligibleValid':360,'missedValid':321,'missedValidByFinalOutcome':outcomes,
             'validByFamily':families,'rawEnvelopeByMissedFamily':native_by_family,'validationFailuresAmongValid':failures,
             'validPrices':135,'missedValidPrices':sum(v for k,v in prices.items() if not k.startswith('exact ')),
             'pricePartition':prices,'correctNativePriceAmongMissed':n_right,'correctNativePriceWithoutCitationAmongMissed':n_missing_cite,
             'wrongAmountsEqualStandingPrice':wrong_current,'singleCorrectPriceWithAuthoritativeLiteralButStillMissed':code_split}
    return summary,recs

def write_or_verify(path, body, verify):
    data=(json.dumps(body,indent=2,ensure_ascii=False,sort_keys=True)+'\n').encode()
    if verify:assert path.read_bytes()==data,path
    else:path.write_bytes(data)

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--study',type=Path,default=HERE.parent)
    ap.add_argument('--verify',action='store_true');args=ap.parse_args();summary,raw=diagnose(args.study)
    write_or_verify(HERE/'summary.json',summary,args.verify);write_or_verify(HERE/'cases.json',raw,args.verify)
    print('Verified 360 actionable results, 321 misses and 135 pricing cases against original traces.' if args.verify else 'Wrote 360 source-locked rows and their summary.')
