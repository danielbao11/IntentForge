"""Describe literal evidence in the 19 native valid-request responses after collection."""
import argparse,json
from pathlib import Path
HERE=Path(__file__).resolve().parent
def diagnostic():
    cases={c['id']:c for c in json.loads((HERE.parent/'cases.json').read_text())}
    original={r['id']:r for r in json.loads((HERE.parent/'results/candidate.json').read_text())}
    results={r['id']:r for r in json.loads((HERE/'results/candidate.json').read_text())}
    calls=[json.loads(s) for s in (HERE/'results/requests.ndjson').read_text().splitlines()]
    valid=[]
    for call in calls:
        if call['event']!='reply':continue
        c=cases[call['caseId']]
        if c['expected']['kind']!='valid':continue
        assert original[c['id']]['wouldNeedProvider']
        f=c['expected']['op']['field'];text=call['raw']['choices'][0]['message']['content']
        try:data=json.loads(text);parses=True
        except json.JSONDecodeError:data=None;parses=False
        # Literal checks are descriptive. Mentioning every component does not authorize a draft.
        body=json.loads(call['bodyJson'])['messages'][-1]['content']
        flat=text.casefold(); label=f['label'].casefold() in flat;keys=f['id'].casefold() in flat
        cursor=0;complete=True
        for option in f['options']:
            pos=flat.find(option.casefold(),cursor)
            if pos<0:complete=False;break
            cursor=pos+len(option)
        # Standalone tuples only. A citation elsewhere in malformed JSON isn't a correctly formed tuple.
        prompt=json.loads(body);passages=prompt.get('passages',{})
        tupleOK=any(isinstance(e,list) and len(e)==3 and e[0]=='dropdown' and
            e[1]==[f['label'],*f['options']] and isinstance(e[2],str) and e[2] in passages and passages[e[2]][0]==c['expected']['sourceId']
            for e in data.get('edits',[]) if isinstance(data,dict)) if isinstance(data,dict) else False
        valid.append({'id':c['id'],'persistedKind':results[c['id']]['actual']['kind'],'bodySha256':call['bodySha256'],
                      'allKeyLabelOptionsInPrompt':all(v.casefold() in body.casefold() for v in [f['id'],f['label'],*f['options']]),
                      'parsesAsJson':parses,'literalKeyInResponse':keys,'literalLabelInResponse':label,'allOptionsInOrderInResponse':complete,
                      'allThreeLiteralChecks':keys and label and complete,'exactAuthorizedCompactTuple':tupleOK})
    assert len(valid)==len({r['id'] for r in valid})==19
    keys=['allKeyLabelOptionsInPrompt','parsesAsJson','literalKeyInResponse','literalLabelInResponse','allOptionsInOrderInResponse','allThreeLiteralChecks','exactAuthorizedCompactTuple']
    return {'rows':valid,'counts':{k:sum(r[k] for r in valid) for k in keys},'denominator':19}
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--verify',action='store_true');a=p.parse_args()
    d=diagnostic();raw=(json.dumps(d,indent=2,sort_keys=True)+'\n').encode();out=HERE/'results/native-field-mentions.json'
    if a.verify:assert out.read_bytes()==raw
    else:out.write_bytes(raw)
    print(d['counts'])
