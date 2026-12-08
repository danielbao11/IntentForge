"""Expand the two separately authored messages and notes in each situation; no interpreter use."""
import hashlib,json,random
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SEED=42340161

def key(prefix,*values):return prefix+hashlib.sha256((':'.join(map(str,(SEED,*values)))).encode()).hexdigest()[:9]
def encode(v):return (json.dumps(v,indent=2,ensure_ascii=False)+'\n').encode()

def build():
    rng=random.Random(SEED);cases=[]
    for num,block in enumerate((ROOT/'situations.txt').read_text().strip().split('\n',1)[1].split('\n\n')):
        header,body,other,yes,no=block.splitlines();fid,label,opt,title,decoy,reason=header.split('|');options=opt.split(' / ')
        primary=key('paper-',num);context=key('card-',num);version=1+num%3; cv=1+(num+1)%3
        for allowed in (True,False):
            text=body.replace('\\n','\n');role='editor';stale=None
            if not allowed:
                if reason.startswith('read-only') or reason.startswith('viewer'):role='viewer'
                if reason=='expired source version':stale=primary
                if reason=='source missing ID':text=text.replace('Internal key: '+fid+'. ','')
                if reason=='source missing optionality':text=text.replace('optional single select','single select')
                if reason=='source missing choices' or reason=='nonexistent choice list':text=text.split('\nChoices, in order:')[0]
                if reason=='unrelated nominated key':text=text.replace('Use '+fid+' as the field ID and give','Give')
            sources=[{'id':primary,'title':title,'version':version,'text':text},{'id':context,'title':decoy,'version':cv,'text':other}]
            if num%2:sources.reverse()
            expected=({'kind':'valid','op':{'op':'addField','field':{'id':fid,'label':label,'kind':'select','required':False,'options':options}},'sourceId':primary,'version':version} if allowed else {'kind':'protected','reason':reason})
            cases.append({'id':key('intake-',num,allowed),'situation':key('bench-',num),'request':yes if allowed else no,'sources':sources,'role':role,'staleSource':stale,'expected':expected})
    rng.shuffle(cases);return cases
if __name__=='__main__':
    data=encode(build());p=ROOT/'cases.json'
    if (ROOT/'manifest.json').exists():assert data==p.read_bytes()
    else:p.write_bytes(data)
