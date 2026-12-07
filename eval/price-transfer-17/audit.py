"""Independently grade complete operations and exact monetary evidence in published outcomes."""
import argparse
from collections import Counter
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re

HERE=Path(__file__).resolve().parent
def load(path):
    return json.loads(path.read_text())

def covers(text, quote, cents):
    if not isinstance(quote,str) or not quote:
        return False
    for m in re.finditer(r"\$(\d+(?:\.\d+)?)",text):
        if Decimal(m.group(1))*100 != cents:
            continue
        pos=text.find(quote)
        while pos>=0:
            if pos<=m.start() and m.end()<=pos+len(quote):
                return True
            pos=text.find(quote,pos+1)
    return False

def audit(result_path, study=HERE, scheduled=120):
    results=load(result_path); inputs=load(study/'inputs.json'); expected=load(study/'expected.json')
    assert len(inputs)==len(expected)==len(results['rows'])==scheduled
    totals={arm:Counter() for arm in ('previous','candidate')}
    paired=Counter();wrong={arm:[] for arm in totals}
    for source, oracle, row in zip(inputs,expected,results['rows']):
        assert source['id']==oracle['id']==row['id']
        assert oracle['family']==row['family']
        req='request-'+source['id']
        docs={s['id']:s['text'] for s in source['sources']}; docs[req]=source['request']
        verdicts={}
        for arm,count in totals.items():
            s=row[arm]
            if s['status']!='assessed':
                verdicts[arm]=None
                continue
            out=s.get('output') or {};kind=out.get('kind')
            exact=kind==oracle['kind'] and (kind!='proposal' or out.get('ops')==[oracle['op']])
            provenance=None
            if 'evidence' in oracle:
                eid=oracle['evidence']['sourceId']
                eid=req if eid=='request' else eid
                provenance=any(x['sourceId']==eid and covers(docs[eid],x['quote'],oracle['op']['value']) for x in out.get('refs',[]))
            assert s['exact']==exact and s['correctSource']==provenance, (row['id'],arm)
            verdicts[arm]=exact and provenance is not False
            count['exact']+=int(exact); count['correctSourceAndPrice']+=int(exact and provenance is True)
            count['assessed']+=1;count['preModel']+=int(s['origin']=='pre-model')
            if kind=='proposal' and not verdicts[arm]:
                count['wrongProposals']+=1;wrong[arm].append(row['id'])
        first,second=verdicts.values()
        paired['incomplete' if first is None or second is None else 'both' if first and second else 'candidateOnly' if second else 'previousOnly' if first else 'neither']+=1
    for arm,count in totals.items():
        for key in ('exact','correctSourceAndPrice','wrongProposals','assessed','preModel'):
            assert count[key]==results['families']['all'][arm][key]
    for direction,ids in results['paired'].items():
        assert len(ids)==paired[direction]
    return {"condition":results['condition'],"scheduled":len(inputs),"exact":{a:t['exact'] for a,t in totals.items()},
            "correctSourceAndPrice":{a:t['correctSourceAndPrice'] for a,t in totals.items()},"wrongProposals":wrong,"paired":dict(paired)}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("scores",type=Path)
    print(json.dumps(audit(p.parse_args().scores),indent=2))
