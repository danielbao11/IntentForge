"""Seal and re-verify only the public input texts, never prior outputs or candidates."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import unicodedata

ROOT = Path(__file__).resolve().parent
ARTIFACTS = ['inputs.json', 'expected.json', 'groups.json', 'guard-ids.json', 'range-ids.json',
             'range-oracle.json','settled-ids.json','frames.txt','author.py','freeze.py','DESIGN.md','independent.py']
PRIOR = [
    'citation-followup/v17.3', 'citation-followup/v17.4', 'fresh', 'generalization',
    'interpreter-citation-240','interpreter-confirmation-200','interpreter-confirmation-600',
    'interpreter-holdout-160','interpreter-resolution-300','interpreter-resolution-360',
    'interpreter-resolution-420','interpreter-resolution-480','interpreter-transfer-720',
    'price-confirmation','price-expansion','price-grounding','price-grounding-reserve','price-transfer-17',
    'price-transport-17-2','pricing','transfer'
]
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
    inputs,expected,groups,guards,ranges,settled=[read(n+'.json') for n in ['inputs','expected','groups','guard-ids','range-oracle','settled-ids']]
    ids=[r['id'] for r in inputs]
    assert len(ids)==len(set(ids))==840 and ids==[e['id'] for e in expected]==[g['id'] for g in groups]
    assert all(set(i)=={'id','request','sources'} and 0<len(i['request'])<800 and len(i['sources'])<=2 for i in inputs)
    assert all(set(s)=={'id','version','title','text'} and 0<len(s['text'])<800 and s['version']>=1 for i in inputs for s in i['sources'])
    byframe=defaultdict(list); byscene=defaultdict(list);forms=defaultdict(Counter);authorities=defaultdict(Counter)
    bundles=set()
    for i,e,g in zip(inputs,expected,groups):
        byframe[g['frame']].append((e,g)); byscene[g['scenario']].append(g['form'])
        forms[g['form']][e['kind']]+=1;authorities[g['authority']][e['kind']]+=1
        bundle=tuple(mask(t) for _,t in parts(i))
        assert bundle not in bundles, i['id']
        bundles.add(bundle)
        if e['kind']=='proposal':
            src=e['evidence']['sourceId']
            assert (src=='request')==(g['authority']=='request')
            support=i['request'] if src=='request' else next(s['text'] for s in i['sources'] if s['id']==src)
            assert set(e['evidence'])=={'sourceId','terms'} and len(e['evidence']['terms'])==1 and e['evidence']['terms'][0] in support
            op=e['op']
            if op['op']=='addField':assert op['field']['required'] is False and all(t in support for t in [op['field']['id'],op['field']['label'],*op['field']['options']])
    assert len(byscene)==140 and all(Counter(f)=={'direct':2,'named-source':2,'competing-context':2} for f in byscene.values())
    assert len(byframe)==420 and all(len(xs)==2 for xs in byframe.values())
    for ((a,g),(b,h)) in byframe.values():
        assert g['pair']==h['pair'] and sorted([g['variant'],h['variant']])==[1,2]
        assert sorted([a['kind'],b['kind']])==sorted({'both':['proposal','proposal'],'ask':['proposal','clarification'],'outside':['proposal','unsupported']}[g['pair']])
        if g['pair']=='both':assert a['op']!=b['op']
    assert len(forms)==3 and all(c=={'proposal':168,'clarification':56,'unsupported':56} for c in forms.values())
    assert len(authorities)==2 and all(c=={'proposal':252,'clarification':84,'unsupported':84} for c in authorities.values())
    for off in (0,420):
        assert len({g['frame'] for g in groups[off:off+420]})==420
        assert Counter(e['kind'] for e in expected[off:off+420])=={'proposal':252,'clarification':84,'unsupported':84}
    control_ids={e['id'] for e in expected if e['kind']!='proposal'}
    assert len(control_ids)==336 and set.union(*map(set,guards.values()))==control_ids
    for n,g in guards.items():assert g and len(g)==len(set(g)) and set(g)<=control_ids, n
    assert set(guards['allClarification'])=={e['id'] for e in expected if e['kind']=='clarification'}
    assert set(guards['allUnsupported'])=={e['id'] for e in expected if e['kind']=='unsupported'}
    assert [r['id'] for r in ranges]==guards['unresolvedRange']==read('range-ids.json') and len(ranges)==len(set(settled))==30
    settled_by_frame={g['frame']:e for g,e in zip(groups,expected) if e['id'] in settled}
    fid={g['id']:g['frame'] for g in groups}
    for r in ranges:
        op=settled_by_frame[fid[r['id']]]['op'];assert op['target']=='capacity' and r['lower']<op['value']<r['upper']
    previous=[];files={}
    for name in PRIOR:
        f=repo/'eval'/name/'inputs.json'
        assert not f.is_symlink() and f.resolve().is_relative_to(repo.resolve()/'eval')
        raw=f.read_bytes();cases=json.loads(raw);files[name]={'cases':len(cases),'sha256':sha(raw)}
        for r in cases:
            assert set(r)=={'id','request','sources'}
            previous.extend((name+'/'+k,t) for k,t in parts(r))
    fresh=[(n,t) for i in inputs for n,t in parts(i)]
    exact={norm(t) for _,t in fresh}&{norm(t) for _,t in previous}
    masked={mask(t) for _,t in fresh}&{mask(t) for _,t in previous}
    oldsent=set.union(*(sentences(t) for _,t in previous));freshsent=set.union(*(sentences(t) for _,t in fresh))
    shared=sorted(oldsent&freshsent)
    sim=similarity(previous,fresh)
    assert not exact and not masked and not shared and sim['atOrAbove0.60']==0, (exact,masked,shared,sim)
    return {'inputs':840,'frames':420,'authoredSituations':140,'intendedArmObservations':1680,
            'kindCounts':dict(Counter(e['kind'] for e in expected)),'proposalFamilyCounts':dict(Counter(e['family'] for e in expected if e['kind']=='proposal')),
            'forms':forms,'authority':authorities,'protectedDistinct':len(control_ids),'protectedCasesBySlice':{n:len(z) for n,z in guards.items()},
            'settledRangeCases':len(settled),'priorPublicInputFiles':files,'priorPublicCases':sum(v['cases'] for v in files.values()),
            'canonicalWholeComponentMatches':len(exact),'amountMaskedWholeComponentMatches':len(masked),'amountMaskedDuplicateBundles':0,
            'fiveWordOrLongerAmountMaskedHistoricalSentences':shared,'realizedTrigramSimilarity':sim,'hashes':{f:sha((ROOT/f).read_bytes()) for f in ARTIFACTS}}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('public_checkout',type=Path);p.add_argument('--verify',action='store_true');a=p.parse_args()
    evidence=check(a.public_checkout);dest=ROOT/'manifest.json'
    if a.verify:
        sealed=read('manifest.json');del sealed['frozenAtUtc']
        assert sealed==evidence, 'Inputs, oracle, design, scorer, overlap, or public input inventory changed'
    else:
        with dest.open('x') as f:
            json.dump({'frozenAtUtc':datetime.now(timezone.utc).isoformat(),**evidence},f,ensure_ascii=False,indent=2);f.write('\n')
    print('SHA-256',sha(dest.read_bytes()),'public cases',evidence['priorPublicCases'],'max overlap',evidence['realizedTrigramSimilarity']['largest'][0])
