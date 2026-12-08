"""Render fifty hand-authored six-observation situations. No interpreter input beyond the corpus itself."""
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parent
REALIZATION = 572630009
ORDER = 182730051
FAMILIES = {'price':'priceCents','expense':'expenseCents','capacity':'capacity','free':'freePlaces','title':'title','field':'addField'}
FORMS = ('direct','named-source','competing-context')
CONTROL = {'outside':'unsupported','ask':'clarification'}

def opaque(prefix, *identity):
    value = ':'.join(map(str,(REALIZATION,prefix,*identity)))
    return prefix+hashlib.sha256(value.encode()).hexdigest()[:11]

def operation(family, value):
    if family=='field':
        key,label,*options=value.split('/')
        return {'op':'addField','field':{'id':key,'label':label,'kind':'select','required':False,'options':options}}
    return {'op':'set','target':FAMILIES[family],'value':value if family=='title' else int(value)}

def read_situations():
    text=(ROOT/'situations.txt').read_text().split('\n',1)[1].strip()
    for entry in text.split('\n\n'):
        lines=entry.splitlines(); assert len(lines)==4,lines[0]
        descriptor=lines[0].split('|'); assert len(descriptor)==5
        readings=[line.split('|') for line in lines[1:3]];assert all(len(r)==4 for r in readings)
        routing=lines[3].split('|');assert len(routing)==4
        yield descriptor,readings,routing

def render():
    rng=random.Random(REALIZATION); order=random.Random(ORDER)
    inputs={};oracle={};groups={};guards=defaultdict(list); arrange=Counter();blocks=[[],[]]
    # Rotate which side of a counterfactual each block receives within each pair type and source form.
    alternatives=Counter()
    for n,((family,pair,topic,title,foil_title),readings,routing) in enumerate(read_situations()):
        scenario=opaque('site-',n); named,dual,intro,foil_body=routing
        decide_in_doc=arrange[pair]%2==0;arrange[pair]+=1
        for j,form in enumerate(FORMS):
            frame=opaque('correspondence-',n,j)
            first=alternatives[pair,form]%2;alternatives[pair,form]+=1
            layout = (n+j)%3
            for v,(term,value,direct,prose) in enumerate(readings):
                case=opaque('mail-',n,j,v);blocks[0 if v==first else 1].append(case)
                decisive=opaque('ref-',case,'x');foil=opaque('ref-',case,'y')
                ref={'id':decisive,'title':title,'version':rng.randint(1,5),'text': [title+'\n'+prose.replace('~',term),prose.replace('~',term)+'\n— '+title,title+' / '+prose.replace('~',term)][layout]}
                companion={'id':foil,'title':foil_title,'version':rng.randint(1,5),'text':[foil_body+'\n— '+foil_title,foil_title+' / '+foil_body,foil_title+'\n'+foil_body][layout]}
                request=direct.replace('~',term);source='request';docs=[]
                if form=='named-source':
                    request=named.format(A=title,B=foil_title);source=decisive;docs=[ref]
                elif form=='competing-context':
                    if decide_in_doc:
                        request=dual.format(A=title,B=foil_title);source=decisive;docs=[ref,companion];rng.shuffle(docs)
                    else:
                        request=(intro+' '+request if n%2 else request+' '+intro);docs=[companion]
                valid=v==0 or pair=='both'
                kind='proposal' if valid else CONTROL[pair]
                inputs[case]={'id':case,'request':request,'sources':docs}
                oracle[case]={'id':case,'family':family,'kind':kind}
                if valid:
                    assert term and value
                    oracle[case].update(op=operation(family,value),evidence={'sourceId':source,'terms':[term]})
                else:
                    assert not term and not value;guards[kind].append(case)
                groups[case]={'id':case,'scenario':scenario,'frame':frame,'situation':topic,'form':form,'pair':pair,'variant':v+1,'authority':'request' if source=='request' else 'document','protected':not valid}
    for block in blocks:order.shuffle(block)
    ids=blocks[0]+blocks[1]
    return {'inputs.json':[inputs[i] for i in ids],'expected.json':[oracle[i] for i in ids], 'groups.json':[groups[i] for i in ids], 'guard-ids.json':{k:sorted(v) for k,v in sorted(guards.items())}}

if __name__=='__main__':
    for file,data in render().items():
        encoded=(json.dumps(data,indent=2,ensure_ascii=False)+'\n').encode();dest=ROOT/file
        if (ROOT/'manifest.json').exists(): assert dest.read_bytes()==encoded,file
        else: dest.write_bytes(encoded)
