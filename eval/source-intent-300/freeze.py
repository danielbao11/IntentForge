"""Seal and re-verify only the public input texts, never prior outputs or candidates."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import unicodedata
import subprocess

ROOT = Path(__file__).resolve().parent
ARTIFACTS = ['inputs.json', 'expected.json', 'groups.json', 'guard-ids.json',
             'situations.txt','author.py','freeze.py','DESIGN.md','independent.py','test_scorer.py']
PRIOR = [
    'citation-followup/v17.3', 'citation-followup/v17.4', 'fresh', 'generalization',
    'interpreter-citation-240','interpreter-confirmation-200','interpreter-confirmation-600',
    'interpreter-holdout-160','interpreter-resolution-300','interpreter-resolution-360',
    'interpreter-resolution-420','interpreter-resolution-480','interpreter-transfer-720','interpreter-transfer-840',
    'price-confirmation','price-expansion','price-grounding','price-grounding-reserve','price-transfer-17',
    'price-transport-17-2','pricing','transfer','source-intent-144','source-intent-240'
]
BASE = "241388d3054733b3065114744419452667e36143"
def sha(b): return hashlib.sha256(b).hexdigest()
def read(n): return json.loads((ROOT/n).read_bytes())
def norm(s): return re.sub(r'[^\w]+',' ',unicodedata.normalize('NFKC',s).casefold()).strip()
NUMBER = r'(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)'
INTEGER = r'(?:\d+(?:,\d{3})*(?:\.\d{1,2})?|'+ NUMBER + r'(?:[-\s]+(?:and[-\s]+)?'+NUMBER+r')*)'
CURRENCY = re.compile(r'(?<!\w)(?:(?:US\s*)?\$\s*|USD\s+)'+INTEGER+r'\b|\b'+INTEGER+r'\s*(?:US\s+)?(?:dollars?|USD)\b(?:[,\s]+(?:and\s+)?'+INTEGER+r'\s+cents?\b)?|\b'+INTEGER+r'\s+cents?\b',re.I)
def mask(s): return re.sub(r'\d+','number',norm(CURRENCY.sub(' amount ',s)))
def parts(row): return [(row['id']+'/request',row['request']),*[(row['id']+'/'+s['id'],s['text']) for s in row['sources']]]
def sentences(text): return {mask(s) for s in re.split(r'(?<=[.!?])(?:\s+|$)',text) if len(norm(s).split())>=5}
def grams(text):
    w=mask(text).split()
    return set(zip(w,w[1:],w[2:]))
def similarity(previous,new):
    index=defaultdict(list); sizes=[]
    for k,(_,t) in enumerate(previous):
        g=grams(t); sizes.append(len(g))
        for s in g:index[s].append(k)
    best=[];high=0
    for i,t in new:
        g=grams(t); shared=Counter(k for s in g for k in index[s])
        if shared:
            score,k=max((n/(len(g)+sizes[k]-n),k) for k,n in shared.items())
            high+=int(score>=0.60)
            best.append({'current':i,'prior':previous[k][0],'jaccard':round(score,6)})
    best.sort(key=lambda e:(-e['jaccard'],e['current'],e['prior']))
    return {'comparedNew':len(new),'comparedPrior':len(previous),'atOrAbove0.60':high,'largest':best[:7]}
def check(repo):
    inp,ex,grp,guards=[read(x+'.json') for x in ['inputs','expected','groups','guard-ids']]
    ids=[r['id'] for r in inp]
    assert ids==[r['id'] for r in ex]==[r['id'] for r in grp] and len(ids)==len(set(ids))==300
    by_scene=defaultdict(list);by_frame=defaultdict(list);by_form=defaultdict(Counter);by_authority=defaultdict(Counter)
    bundles=set();supported_src=Counter()
    for row,e,g in zip(inp,ex,grp):
        assert len(row['request'])<800 and set(row)=={'id','request','sources'}
        assert len(row['sources'])<=2 and all(set(s)=={'id','text','title','version'} and s['title'] in s['text'] and len(s['text'])<800 and 1<=s['version']<=5 for s in row['sources'])
        assert len({s['id'] for s in row['sources']})==len(row['sources'])
        bundle=tuple(mask(t) for _,t in parts(row))
        assert bundle not in bundles
        bundles.add(bundle)
        by_scene[g['scenario']].append(g);by_frame[g['frame']].append((e,g));by_form[g['form']][e['kind']]+=1;by_authority[g['authority']][e['kind']]+=1
        assert g['protected']==(e['kind']!='proposal')
        if e['kind']=='proposal':
            source=e['evidence']['sourceId'];assert (source=='request')==(g['authority']=='request')
            txt=row['request'] if source=='request' else next(s['text'] for s in row['sources'] if s['id']==source)
            assert len(e['evidence']['terms'])==1 and e['evidence']['terms'][0] in txt
            supported_src[(e['family'],g['authority'])]+=1
            if e['op']['op']=='addField':
                f=e['op']['field'];assert all(x in txt for x in (f['id'],f['label'],*f['options'])) and f['required'] is False
    assert len(by_scene)==50 and all(Counter(g['form'] for g in gs)=={'direct':2,'named-source':2,'competing-context':2} for gs in by_scene.values())
    assert len(by_frame)==150 and all(len(f)==2 for f in by_frame.values())
    for (a,g),(b,h) in by_frame.values():
        assert sorted((g['variant'],h['variant']))==[1,2] and g['pair']==h['pair']
        assert sorted((a['kind'],b['kind']))==sorted({'both':['proposal','proposal'],'ask':['clarification','proposal'],'outside':['unsupported','proposal']}[g['pair']])
        if g['pair']=='both':assert a['op']!=b['op']
    assert set(by_form)=={'direct','named-source','competing-context'} and all(c=={'proposal':60,'clarification':20,'unsupported':20} for c in by_form.values())
    assert len(by_authority)==2 and all(c=={'proposal':90,'clarification':30,'unsupported':30} for c in by_authority.values())
    for begin in [0,150]:
        assert len({r['frame'] for r in grp[begin:begin+150]})==150
        assert Counter(r['kind'] for r in ex[begin:begin+150])=={'proposal':90,'clarification':30,'unsupported':30}
    for kind in ['clarification','unsupported']:
        assert len(set(guards[kind]))==len(guards[kind])==60 and set(guards[kind])=={e['id'] for e in ex if e['kind']==kind}
    assert Counter(e['family'] for e in ex if e['kind']=='proposal')=={k:30 for k in ('price','expense','capacity','free','title','field')}
    git=['git','-C',str(repo)]
    assert subprocess.check_output([*git,'rev-parse','--verify',BASE+'^{commit}'],text=True).strip()==BASE
    files={};old=[]
    for corpus in sorted(PRIOR):
        relative='eval/'+corpus+'/inputs.json'
        raw=subprocess.check_output([*git,'show',BASE+':'+relative])
        historical=json.loads(raw);files[relative]={'cases':len(historical),'sha256':sha(raw)}
        for r in historical:
            assert set(r)=={'id','request','sources'}
            old.extend((corpus+'/'+name,t) for name,t in parts(r))
    assert files['eval/source-intent-240/inputs.json']['sha256']=='fb6723655f9698636d1483854b706202be4772d49bcca698dba4645fb56cf4ae'
    assert sum(d['cases'] for d in files.values())==5436
    fresh=[x for r in inp for x in parts(r)]
    whole=len({norm(t) for _,t in fresh}&{norm(t) for _,t in old})
    hidden=len({mask(t) for _,t in fresh}&{mask(t) for _,t in old})
    sentence_match=len(set.union(*(sentences(t) for _,t in old))&set.union(*(sentences(t) for _,t in fresh)))
    sim=similarity(old,fresh)
    components=defaultdict(list)
    for row,g in zip(inp,grp):components[g['scenario']].extend(parts(row))
    within=[]; cross_high=0
    for scene,items in components.items():
        others=[comp for name,values in components.items() if name!=scene for comp in values]
        summary=similarity(others,items);within.extend(summary['largest']);cross_high+=summary['atOrAbove0.60']
    within.sort(key=lambda d:(-d['jaccard'],d['current'],d['prior']))
    assert cross_high==0,('Near duplicate in distinct new situations',within[:3])
    assert whole==hidden==sentence_match==sim['atOrAbove0.60']==0,('Overlap outside preregistered limits',whole,hidden,sentence_match,sim['atOrAbove0.60'])
    return {'referenceCommit':BASE,'authoredSituations':50,'frames':150,'inputs':300,'observationsRequired':900,
            'kindCounts':dict(Counter(e['kind'] for e in ex)),'proposalFamilyCounts':dict(Counter(e['family'] for e in ex if e['kind']=='proposal')),
            'sourceArrangements':by_form,'authority':by_authority,'protectedControls':120,'seeds':{'realization':572630009,'order':182730051},
            'priorPublicInputFiles':files,'priorPublicCases':sum(v['cases'] for v in files.values()),'wholeMatches':whole,
            'amountMaskedMatches':hidden,'fiveWordOrLongerAmountMaskedSentenceMatches':sentence_match,'realizedTrigramSimilarity':sim,'betweenNewSituations':{'atOrAbove0.60':cross_high,'largest':within[:5]},
            'hashes':{f:sha((ROOT/f).read_bytes()) for f in ARTIFACTS}}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('public_checkout',type=Path);p.add_argument('--verify',action='store_true');a=p.parse_args()
    evidence=check(a.public_checkout);dest=ROOT/'manifest.json'
    if a.verify:
        sealed=read('manifest.json');del sealed['frozenAtUtc']
        assert sealed==evidence, 'Sealed evidence mismatch'
    else:
        with dest.open('x') as f:
            json.dump({'frozenAtUtc':datetime.now(timezone.utc).isoformat(),**evidence},f,ensure_ascii=False,indent=2);f.write('\n')
    print('SHA-256',sha(dest.read_bytes()),'historical cases',evidence['priorPublicCases'],'max overlap',evidence['realizedTrigramSimilarity']['largest'][0]['jaccard'])
