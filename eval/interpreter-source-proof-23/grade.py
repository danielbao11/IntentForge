"""Score after observation. Oracles and analytical grouping never enter the interpreter."""
from collections import Counter
import importlib.util
import json
from pathlib import Path

ARMS=('production','prior','candidate')
def module(path,name):
    spec=importlib.util.spec_from_file_location(name,path)
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m

def read(path):
    return json.loads(path.read_bytes())
def index(records):
    return {r['id']:r for r in records}
def family(g):
    op=g.get('op',{})
    return ('dropdown' if op.get('op')=='addField' else op.get('target')) if g['kind']=='proposal' else g['kind']
def tallies():
    return Counter({k:0 for k in ('scheduled','assessed','unavailable','supported','valid','controls','correctControl','exact','emitted','wrong','zeroAttempts','reusedPhysicalReplies','validWithZeroAttempts','validWithNative')})
def assess(archive,ledger):
    gold=index(read(archive/'expected.json'))
    inputs=index(read(archive/'inputs.json'))
    independent=archive/'independent.py'
    if not independent.exists():
        independent=archive.parent/'interpreter-confirmation-600/independent.py'
    distinct=module(independent,'secondary')
    rub=module(archive.parent/'interpreter-resolution-300/grade.py','primary')
    guardfile=archive/'guard-ids.json'
    guard=read(guardfile) if guardfile.exists() else {}
    controls={i for i,g in gold.items() if g['kind']!='proposal'}
    protected=set().union(*(set(ids) for ids in guard.values()))&controls if guard else set()
    observations=[json.loads(line) for line in ledger.read_text().splitlines()]
    by={(r['id'],r['arm']):r for r in observations}
    assert len(by)==len(observations)==3*len(gold)
    summary={a:tallies() for a in ARMS}
    slices={}
    judgments={}
    modelStatus={a:Counter() for a in ARMS}
    missCodes={a:Counter() for a in ARMS}
    evidenceGrade={a:Counter() for a in ARMS}
    changes={a:{k:[] for k in ('gainedValid','lostExact','newOrChangedWrong','resolvedWrong','unchangedWrong','unavailable')} for a in ('prior','production')}
    details=[]
    protectedEmits={a:[] for a in ARMS}
    missing=[]
    for i,g in gold.items():
        valid=g['kind']=='proposal'
        target=family(g)
        judgments[i]={}
        line={'id':i,'family':target,'expectedKind':g['kind']}
        for a in ARMS:
            t=summary[a]
            r=by[i,a]
            line[a]={}
            role='control' if not valid else ('request' if g['evidence']['sourceId']=='request' else 'document')
            groupNames=('target/'+target,'authority/'+role,'family/'+g['family'])
            groups=[slices.setdefault(n,{arm:tallies() for arm in ARMS})[a] for n in groupNames]
            c=Counter(scheduled=1,supported=int(valid),controls=int(not valid))
            if not r['available']:
                c.update(unavailable=1)
                missing.append({'id':i,'arm':a,**r['absent']})
                judgments[i][a]=None
                line[a]={'grade':'unavailable'}
            else:
                out=r['output'] or {}
                status=rub.classify(out,g,inputs[i])
                exact=status=='exact'
                emit=rub.proposes(out)
                wrong=emit and not exact
                assert (exact,wrong)==distinct.rate(out,g,inputs[i]),(i,a,status)
                sig=distinct.fingerprint(out) if wrong else None
                calls=len(r['nativeReceipts'])
                c.update(assessed=1,exact=exact,valid=valid and exact,correctControl=not valid and exact,emitted=emit,wrong=wrong,zeroAttempts=calls==0,reusedPhysicalReplies=calls,validWithNative=valid and exact and calls>0,validWithZeroAttempts=valid and exact and calls==0)
                judgments[i][a]=(exact,wrong,sig)
                modelStatus[a][r['code'] or out.get('kind') or 'empty result']+=1
                line[a]={'grade':status,'code':r['code'] or out.get('kind'),'nativeCallsReplayed':calls}
                if valid and not exact:
                    missCodes[a][line[a]['code'] or 'empty result']+=1
                if valid:
                    evidenceGrade[a][status]+=1
                if emit and i in protected:
                    protectedEmits[a].append(i)
            t.update(c)
            for group in groups:
                group.update(c)
        for base in ('production','prior'):
            cb,cc=judgments[i][base],judgments[i]['candidate']
            dest=changes[base]
            if cb is None or cc is None:
                dest['unavailable'].append(i)
                continue
            if cc[0] and not cb[0] and valid:
                dest['gainedValid'].append(i)
            if cb[0] and not cc[0]:
                dest['lostExact'].append(i)
            if cc[1] and (not cb[1] or cb[2]!=cc[2]):
                dest['newOrChangedWrong'].append(i)
            if cb[1] and not cc[1]:
                dest['resolvedWrong'].append(i)
            if cb[1] and cc[1] and cb[2]==cc[2]:
                dest['unchangedWrong'].append(i)
        if line['candidate']!=line['prior']:
            details.append(line)
    earlier={s['study']:s for s in read(archive.parent/'interpreter-remediation-22-3/results.json')['studies']}[archive.name]
    for a,v in [('production','18.1'),('prior','22.3')]:
        assert summary[a]['unavailable']==0
        old=earlier['counts'][v]
        for field,prev in [('valid','valid'),('supported','actionable'),('wrong','wrong'),('scheduled','total'),('exact','exact')]:
            assert summary[a][field]==old[prev],(archive.name,a,field,summary[a],old)
    return {'study':archive.name,'totals':summary,'slices':slices,'changes':changes,'validEvidenceGrades':evidenceGrade,'finalCodes':modelStatus,'validMissFinalCodes':missCodes,'registeredProtectedControls':len(protected),'protectedEmits':protectedEmits,'unavailable':missing,'changedObservations':details}
