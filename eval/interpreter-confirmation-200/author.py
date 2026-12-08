"""Assemble the authored oracle and blind, randomized inputs using the standard library."""
import json
import random
import re
from collections import Counter
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SEED = 202612081903
FAMILIES = {
    'direct individual ticket price': 'explicit ticket rate',
    'selected document ticket price': 'document ticket rate',
    'direct planned expense': 'explicit planned expense',
    'documented expense': 'document planned expense',
    'free places': 'free-place allocation',
    'total capacity': 'total capacity',
    'workshop title': 'workshop title',
    'optional dropdown field': 'optional dropdown field',
    'missing decision': 'missing decision',
    'beyond the bounded proposal operations': 'outside app scope',
}

def write(name, data):
    (ROOT / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')

def build():
    titles = dict(line.split('|', 1) for line in (ROOT/'source-titles.txt').read_text().splitlines())
    used = set()
    rows = []
    family = None
    for line in (ROOT / 'cases.txt').read_text().splitlines():
        if not line: continue
        if line.startswith('# '):
            family = FAMILIES[line[2:].split(' (')[0]]
            continue
        fields = [v.strip() for v in line.split('|')]
        target = fields[0]
        if target in ('clarification','unsupported'):
            _,reason,request,*docs = fields
            label = {'family': family, 'kind':target, 'rubric':{'missing' if target=='clarification' else 'reason':reason}}
        else:
            _,value,literal,request,*docs = fields
            if target=='select':
                key, title, choices = value.split(':')
                op = {'op':'addField','field':{'id':key,'label':title,'kind':'select','required':False,'options':choices.split(',')}}
            else:
                op = {'op':'set','target':target,'value':value if target=='title' else int(value)}
            if target.endswith('Cents'):
                # Check the independently written integer against the cited USD literal.
                assert int(Decimal(re.search(r'\d+(?:\.\d+)?',literal)[0])*100)==op['value']
            if target in ('capacity','freePlaces'):
                words = {'seven':7,'twelve':12,'four':4,'fifty-four':54,'eleven':11,'five':5,'two':2,'ten':10,'six':6,'forty-three':43,'sixty-four':64}
                assert op['value']==(int(literal) if literal.isdigit() else words[literal])
            label = {'family':family,'kind':'proposal','op':op,'evidence':{'sourceId':'request','terms':[literal]}}
        docs_for_model = []
        chosen = request
        for doc in docs:
            prefix, text = doc.split(':',1)
            ident, ver = prefix.lstrip('*').split('@')
            assert ident not in used, ident
            used.add(ident)
            docs_for_model.append({'id':ident,'title':titles[ident], 'version':int(ver),'text':text.strip()})
            if prefix.startswith('*'):
                assert label['evidence']['sourceId']=='request'
                label['evidence']['sourceId']=ident
                chosen = text
        if label['kind']=='proposal': assert label['evidence']['terms'][0] in chosen
        assert len(request)<=800 and len(docs_for_model)<=2
        rows.append(({'request':request,'sources':docs_for_model},label))
    assert used==set(titles)
    assert len(rows)==200 and len({x[0]['request'] for x in rows})==200
    assert Counter(r[1]['kind'] for r in rows)=={'proposal':120,'clarification':40,'unsupported':40}
    random.Random(SEED).shuffle(rows)
    for i,(inp,exp) in enumerate(rows,1):
        inp['id']=exp['id']=f'loom200-{i:03d}'
    write('inputs.json',[{'id':i['id'],'request':i['request'],'sources':i['sources']} for i,_ in rows]);write('expected.json',[{'id':e['id'],**e} for _,e in rows])
if __name__=='__main__': build()
