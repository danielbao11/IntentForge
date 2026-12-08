"""Seal the blind data and screen against one pinned public Git tree. Standard library only."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import unicodedata
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parent
BASE='32ac2fd1334adb6952c1f82475aa30f5f45bbdac'
PINNED={
    'interpreter-holdout-160':'4e7d80f22961e075bcb6510ab2430defa51597c8727d2fd7aa828f462529be06',
    'interpreter-confirmation-200':'677c18c61745ea7601fbf52d19d3239202a08fc4436f0d1da3328d815a3fa885',
    'interpreter-citation-240':'586e25d7ba669eca6676c8c03c8d87797ce3a49eb1508bc0d66b4fc40a61231a',
    'interpreter-resolution-300':'57cb5f06e067d8be6dc5699daa86235323b7922d083dea84d875f47e1fd7e5b9',
    'interpreter-resolution-360':'cab1f0986aab1dd4dcaf5d321ea8c97c66d2d6606d48d9489ad0678fff8c0337',
    'interpreter-resolution-420':'e2fa7c1a0fdada57c32ef40be63cde361f3cab7a02942c9337d2d51f22af92b1',
    'interpreter-resolution-480':'9abae68ae8abcd8e026fcd3ca183f82215cef66e5680a8998fca7ba99480701b'}
ARTIFACTS=['inputs.json','expected.json','groups.json','guard-ids.json','range-ids.json','range-oracle.json',
           'settled-ids.json','frames.txt','author.py','freeze.py','DESIGN.md','independent.py']
def digest(data): return hashlib.sha256(data).hexdigest()
def read(name):return json.loads((ROOT/name).read_text())
def norm(s):return re.sub(r'[^\w]+',' ',unicodedata.normalize('NFKC',s).casefold()).strip()
def mask(s):return re.sub(r'\d+','NUMBER',norm(s))
def strings(o):
    if isinstance(o,str):yield o
    elif isinstance(o,(dict,list)):
        for value in (o.values() if isinstance(o,dict) else o):yield from strings(value)
def pieces(s):
    # Split on terminator followed by whitespace/end; decimal points and initials do not split decimals.
    return [mask(t) for t in re.split(r'(?<=[.!?])(?:\s+|$)',s) if len(norm(t).split())>=5]
def components(item):
    return [(item['id']+'/request',item['request']),*[(item['id']+'/'+s['id'],s['text']) for s in item.get('sources',[]) if 'text' in s]]
def grams(text):
    w=mask(text).split()
    return set(zip(w,w[1:],w[2:]))
def similarity(prior,fresh):
    index=defaultdict(list); sizes=[]
    for i,(_,t) in enumerate(prior):
        sg=grams(t);sizes.append(len(sg))
        for g in sg:index[g].append(i)
    best=[]
    for ident,t in fresh:
        g=grams(t);matches=Counter(x for sh in g for x in index[sh])
        possibles=[(n/(len(g)+sizes[k]-n),prior[k][0]) for k,n in matches.items() if n>=2]
        if possibles:
            score,old=max(possibles);best.append({'current':ident,'prior':old,'jaccard':round(score,6)})
    best.sort(key=lambda r:(-r['jaccard'],r['current'],r['prior']))
    return {'comparedNew':len(fresh),'comparedPrior':len(prior),'largest':best[:7],'atOrAbove0.60':sum(e['jaccard']>=0.6 for e in best)}
def template(s):
    replacements={'studio':'site','unit':'site','project':'course','d':'decision','old':'oldT','prior':'oldC',
                  'price':'p','cost':'c','lower':'lo','upper':'hi','organization':'site','amount':'p'}
    return re.sub(r'\{(\w+)\}',lambda m:' SLOT'+replacements.get(m[1],m[1])+' ',s)
def check(repo):
    inputs,ex,groups,guards,ranges,settled=[read(x+'.json') for x in ('inputs','expected','groups','guard-ids','range-oracle','settled-ids')]
    ids=[x['id'] for x in inputs];assert len(ids)==len(set(ids))==600
    assert ids==[x['id'] for x in ex]==[x['id'] for x in groups]
    assert Counter(g['pair'] for g in groups)=={'both':120,'ask':240,'outside':240}
    assert len({g['frame'] for g in groups})==300
    for start in (0,300):
        assert len({g['frame'] for g in groups[start:start+300]})==300
        assert Counter(e['kind'] for e in ex[start:start+300])=={'proposal':180,'unsupported':60,'clarification':60}
    pos={e['id'] for e in ex if e['kind']=='proposal'}
    assert all(set(v)<=set(ids)-pos and len(v)==len(set(v)) and v for v in guards.values())
    assert read('range-ids.json')==[r['id'] for r in ranges]==guards['unresolvedRange'] and len(ranges)==len(settled)==20
    assert set(settled)<=pos
    fg={i:g['frame'] for i,g in zip(ids,groups)}
    assert {fg[i] for i in settled}=={fg[r['id']] for r in ranges}
    by_frame=defaultdict(list)
    for i,g,e in zip(inputs,groups,ex):
        by_frame[g['frame']].append(e['kind'])
        if e['kind']=='proposal':
            assert set(e['evidence'])=={'sourceId','terms'} and len(e['evidence']['terms'])==1
            source=e['evidence']['sourceId']
            context=i['request'] if source=='request' else next(d['text'] for d in i['sources'] if d['id']==source)
            assert e['evidence']['terms'][0] in context
    for frame,kinds in by_frame.items():assert sorted(kinds)==sorted({'ask':['proposal','clarification'],'both':['proposal','proposal'],'outside':['proposal','unsupported']}[frame.split('-')[0]])
    fresh=[e for r in inputs for e in components(r)]
    fresh_norm={norm(t) for _,t in fresh};fresh_mask={mask(t) for _,t in fresh}
    counts=defaultdict(list);bundles=set()
    for i,g in zip(inputs,groups):
        key=tuple(mask(t) for _,t in components(i))
        assert key not in bundles;bundles.add(key)
        for k in key:counts[k].append(g['frame'])
    assert all(len(set(v))==1 and len(v)<=2 for v in counts.values())
    fresh_sent={s for _,t in fresh for s in pieces(t)}
    template_new=[]
    for no,row in enumerate((ROOT/'frames.txt').read_text().splitlines()):
        if row.startswith('#') or not row:continue
        prefix,a,b,*_=row.split(' | ')
        for idx,tail in enumerate((a,b)):
            template_new.append((f'frame-line-{no+1}.{idx+1}',template(('' if prefix=='-' else prefix+' ')+tail)))
    cmd=['git','-C',str(repo)]
    archived=subprocess.check_output([*cmd,'archive','--format=zip',BASE,'eval'])
    matches=set(); masked=set(); old_docs=[];old_sent=set();old_templates=[];files=0
    with ZipFile(io.BytesIO(archived)) as z:
        for f,h in PINNED.items():
            raw=z.read('eval/'+f+'/inputs.json');assert digest(raw)==h
            for i in json.loads(raw):
                for ident,t in components(i):
                    old_docs.append((f+'/'+ident,t))
                    old_sent.update(pieces(t))
            name='eval/'+f+'/frames.txt'
            if name in z.namelist():
                for no,row in enumerate(z.read(name).decode().splitlines()):
                    if row.startswith('#') or not row:continue
                    old_templates.append((f+'/line-'+str(no+1),template(row.partition('|')[0])))
        for name in z.namelist():
            if not name.endswith(('.ndjson','.json')):continue
            files+=1;data=z.read(name).decode()
            rows=[json.loads(l) for l in data.splitlines() if l.strip()] if name.endswith('.ndjson') else [json.loads(data)]
            for obj in rows:
                for t in strings(obj):
                    v=norm(t)
                    if v in fresh_norm:matches.add((name,v))
                    if re.sub(r'\d+','NUMBER',v) in fresh_mask:masked.add((name,v))
    repeated_sent=sorted(old_sent.intersection(fresh_sent))
    realized=similarity(old_docs,fresh);frames=similarity(old_templates,template_new)
    assert not matches and not masked and not repeated_sent,(matches,masked,repeated_sent)
    assert realized['atOrAbove0.60']==frames['atOrAbove0.60']==0,(realized,frames)
    return {'inputs':600,'frames':300,'pinnedBaseline':BASE,'pinnedPriorInputHashes':PINNED,'oldArchiveJsonFiles':files,
            'kindCounts':dict(Counter(e['kind'] for e in ex)),'proposalFamilyCounts':dict(Counter(e['family'] for e in ex if e['kind']=='proposal')),
            'documentsRequired':sum(e['kind']=='proposal' and e['evidence']['sourceId']!='request' for e in ex),
            'protectedDistinct':len(set().union(*guards.values())),'protectedCasesBySlice':{k:len(v) for k,v in guards.items()},
            'settledRangeCases':len(settled),'components':len(fresh),'canonicalUniqueComponents':len(fresh_norm),'numberMaskedUniqueComponents':len(fresh_mask),
            'repeatedSiblingComponents':sum(len(v)>1 for v in counts.values()),'duplicatedBundles':0,'wholeHistoricalOverlap':0,'numberMaskedHistoricalOverlap':0,
            'fiveWordOrLongerExactSentenceOverlap':repeated_sent,'uniqueSentencesCompared':{'new':len(fresh_sent),'previous':len(old_sent)},
            'realizedTrigramSimilarity':realized,'frameTrigramSimilarity':frames,
            'hashes':{f:digest((ROOT/f).read_bytes()) for f in ARTIFACTS}}
if __name__=='__main__':
    cli=argparse.ArgumentParser();cli.add_argument('public_checkout',type=Path);cli.add_argument('--verify',action='store_true');args=cli.parse_args()
    result=check(args.public_checkout);dest=ROOT/'manifest.json'
    if args.verify:
        old=read('manifest.json');del old['frozenAtUtc'];assert result==old
    else:
        with dest.open('x') as file:json.dump({'frozenAtUtc':datetime.now(timezone.utc).isoformat(),**result},file,ensure_ascii=False,indent=2);file.write('\n')
    print('Manifest',digest(dest.read_bytes()),'guards',result['protectedDistinct'],'largest similarity',result['realizedTrigramSimilarity']['largest'][0],result['frameTrigramSimilarity']['largest'][0])
