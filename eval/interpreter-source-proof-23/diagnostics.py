"""Post-hoc description of the last recorded model reply on missed valid cases."""
from collections import Counter
from decimal import Decimal
import json
import re
from grade import ARMS, index, module, read

ALIASES={'price':'priceCents','expense':'expenseCents','priceCents':'priceCents','expenseCents':'expenseCents','capacity':'capacity','freePlaces':'freePlaces','title':'title','dropdown':'dropdown'}
USD=re.compile(r'(?:\$\s*|USD\s*)(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:USD|dollars?)',re.I)

def category(g,case,answer,bodyed,grader):
    if not isinstance(answer,dict):
        return 'unrecognized native envelope'
    if answer.get('kind')=='proposal':
        return 'full proposal: '+grader.classify(answer,g,case)
    if 'ask' in answer or answer.get('kind')=='clarification' or answer.get('choice')=='clarify':
        return 'native clarification'
    if 'outside' in answer or answer.get('kind')=='unsupported':
        return 'native unsupported'
    edits=answer.get('edits')
    if not isinstance(edits,list):
        return 'other native envelope'
    if len(edits)!=1:
        return 'compact response has several edits or no edits'
    edit=edits[0]
    wanted=g['op']
    if not isinstance(edit,list) or len(edit)<2:
        return 'unrecognized compact edit'
    if edit[0]=='fields' and isinstance(edit[1],list):
        edit=edit[1]
        if len(edit)<2:
            return 'unrecognized compact edit'
    head=edit[0]
    if not isinstance(head,str) or ALIASES.get(head)!=wanted.get('target','dropdown'):
        return 'compact edit names another or unknown field'
    val=edit[1]
    if wanted['op']=='addField':
        field=wanted['field']
        if val in ([field['label'],field['options']],[field['label'],*field['options']]):
            return 'compact dropdown matches label and all ordered options; explicit key absent'
        return 'compact dropdown does not match complete label and ordered options'
    exact=val==wanted['value']
    if wanted['target'] in ('priceCents','expenseCents'):
        if head.endswith('Cents') and str(val)==str(wanted['value']):
            exact=True
        elif isinstance(val,str):
            cash=USD.fullmatch(val.strip())
            exact=cash is not None and Decimal(cash[1] or cash[2])*100==wanted['value']
        else:
            exact=False
    if not exact:
        return 'compact field matches but value is different or not mechanically resolved'
    if len(edit)==2:
        return 'compact field and exact value; no passage ID'
    if len(edit)!=3:
        return 'compact field and exact value; nonstandard evidence shape'
    cited=edit[2] if isinstance(edit[2],list) else [edit[2]]
    passages=bodyed.get('passages',{})
    if not cited or not all(isinstance(k,str) and k in passages for k in cited):
        return 'compact field and exact value; unresolved citation'
    refs=[{'sourceId':passages[k][0],'quote':passages[k][2]} for k in cited]
    hypothetical={'kind':'proposal','ops':[wanted],'refs':refs}
    return 'compact field and exact value; '+('expected source and literal cited' if grader.classify(hypothetical,g,case)=='exact' else 'citation fails frozen source or literal check')

def diagnose(archive, observations):
    gold=index(read(archive/'expected.json'))
    inputs=index(read(archive/'inputs.json'))
    native={r['id']:r for r in map(json.loads,(archive/'physical-responses.ndjson').read_text().splitlines())}
    rub=module(archive.parent/'interpreter-resolution-300/grade.py','native_rules')
    grouped={a:Counter() for a in ARMS}
    byTarget={}
    examples={}
    for r in observations:
        i,a=r['id'],r['arm']
        g=gold[i]
        if g['kind']!='proposal' or not r['available'] or rub.classify(r['output'] or {},g,inputs[i])=='exact':
            continue
        refs=r['nativeReceipts']
        caseid=None
        if not refs:
            reason='no native attempt'
        else:
            caseid=refs[-1]
            n=native[caseid]
            assert n['caseId']==i
            try:
                parsed=json.loads(n['raw']['choices'][0]['message']['content'])
            except (ValueError,TypeError):
                reason='invalid JSON'
            else:
                body=json.loads(n['body']['messages'][-1]['content'])
                reason=category(g,inputs[i],parsed,body,rub)
        grouped[a][reason]+=1
        target=g['op'].get('target','dropdown')
        byTarget.setdefault(target,{arm:Counter() for arm in ARMS})[a][reason]+=1
        examples.setdefault((a,target,reason),{'id':i,'arm':a,'target':target,'reason':reason,'physical':caseid,'code':r['code']})
    return {'counts':grouped,'byTarget':byTarget,'examples':list(examples.values())}
