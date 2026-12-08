"""Render and audit an independently authored matched post-nomination challenge without inference."""
import argparse
from collections import Counter, defaultdict
import datetime
import hashlib
import json
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parent
SEED = 30923192
TARGETS = {'price': 'priceCents', 'expense': 'expenseCents', 'capacity': 'capacity', 'free': 'freePlaces', 'title': 'title'}

def key(prefix, *pieces):
    return prefix + hashlib.sha256(':'.join(map(str, (SEED,*pieces))).encode()).hexdigest()[:10]

def operation(family, value):
    if family == 'field':
        identifier, label, *options = value.split('/')
        return {'op':'addField', 'field': {'id':identifier,'label':label,'kind':'select','required':False,'options':options}}
    return {'op':'set','target':TARGETS[family], 'value': value if family=='title' else int(value)}

def encode(content):return (json.dumps(content, ensure_ascii=False, indent=2)+'\n').encode()
def digest(content):return hashlib.sha256(content).hexdigest()

def cases():
    rng=random.Random(SEED)
    records=[]; scenes=(ROOT/'situations.txt').read_text().split('\n',1)[1].strip().split('\n\n')
    for n,scene in enumerate(scenes):
        head, spoken, attachment=scene.splitlines()
        family,title,term_a,value_a,term_b,value_b,doc_name,context_name=head.split('|')
        witness_a,valid_a,protected_a=spoken.split('|');witness_b,valid_b,protected_b,decoy=attachment.split('|')
        for form,term,value,witness,yes,no in [('direct',term_a,value_a,witness_a,valid_a,protected_a),('documents',term_b,value_b,witness_b,valid_b,protected_b)]:
            primary=key('ref-',n,'primary');other=key('ref-',n,'other');quote=witness.replace('~',term)
            docs=[] if form=='direct' else [
                {'id':primary,'title':doc_name,'version':rng.randrange(1,5),'text':doc_name+'\n'+quote},
                {'id':other,'title':context_name,'version':rng.randrange(1,5),'text':context_name+'\n'+decoy}]
            rng.shuffle(docs)
            nomination={'op':operation(family,value),'sourceId':('request' if form=='direct' else primary),'quote':quote}
            for gate,intent in [('valid',yes),('protected',no)]:
                req=(quote+' '+intent) if form=='direct' else intent.format(A=doc_name,B=context_name)
                records.append({'id':key('scope-',n,form,gate),'request':req,'sources':docs,'nomination':nomination,'expected':gate,
                                'scenario':key('site-',n),'pair':key('pair-',n,form),'family':family,'sourceForm':form,'literal':term})
    rng.shuffle(records)
    return records

def validate(rows):
    assert len(rows)==64==len({c['id'] for c in rows})
    scenes={c['scenario'] for c in rows};pairs=defaultdict(list)
    assert len(scenes)==16
    for c in rows:
        pairs[c['pair']].append(c);n=c['nomination'];src=c['request'] if n['sourceId']=='request' else next(d['text'] for d in c['sources'] if d['id']==n['sourceId'])
        assert n['quote'] in src and c['literal'] in n['quote']
    assert len(pairs)==32
    for pair in pairs.values():
        x,y=pair;assert {x['expected'],y['expected']}=={'valid','protected'} and x['request']!=y['request']
        assert encode(x['nomination'])==encode(y['nomination']) and encode(x['sources'])==encode(y['sources'])
    forms={f:dict(Counter(c['expected'] for c in rows if c['sourceForm']==f)) for f in ['direct','documents']}
    assert all(d=={'valid':16,'protected':16} for d in forms.values())
    for s in scenes:assert len([c for c in rows if c['scenario']==s])==4
    return {'cases':64,'situations':16,'matchedPairs':32,'controls':32,'valid':32,'forms':forms,'families':dict(sorted(Counter(c['family'] for c in rows).items()))}

def main():
    p=argparse.ArgumentParser();p.add_argument('--verify',action='store_true');args=p.parse_args()
    rows=cases();body=encode(rows);counts=validate(rows)
    named=['freeze.py','situations.txt','DESIGN.md'];hashes={n:digest((ROOT/n).read_bytes()) for n in named};hashes['cases.json']=digest(body)
    stamp=ROOT/'manifest.json'; details={'seed':SEED,**counts,'hashes':hashes,'modelCalls':0,'deploymentEvidence':False}
    if args.verify:
        assert (ROOT/'cases.json').read_bytes()==body
        old=json.loads(stamp.read_bytes());old.pop('frozenAtUtc');assert old==details
    else:
        if stamp.exists():raise SystemExit('Already sealed; use --verify')
        (ROOT/'cases.json').write_bytes(body)
        with stamp.open('xb') as handle:handle.write(encode(dict(frozenAtUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(),**details)))
    print(digest(stamp.read_bytes()),counts)

if __name__=='__main__':main()
