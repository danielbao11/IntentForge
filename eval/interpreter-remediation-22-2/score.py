"""Grade data regenerated from the sealed physical archive without a model."""
import json, importlib.util, sys
from collections import Counter
from pathlib import Path

data, outputs, destination = map(Path,sys.argv[1:])
def read(p): return json.loads(p.read_bytes())
def indexed(rows):return {r['id']:r for r in rows}
independent=data/'independent.py'
if not independent.exists():independent=data.parent/'interpreter-confirmation-600/independent.py'
spec=importlib.util.spec_from_file_location('independent',independent); module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
legacy_spec=importlib.util.spec_from_file_location('legacy',data.parent/'interpreter-resolution-300/grade.py')
legacy=importlib.util.module_from_spec(legacy_spec);legacy_spec.loader.exec_module(legacy)
gold= indexed(read(data/'expected.json'));inputs=indexed(read(data/'inputs.json'))
obs=[json.loads(line) for line in outputs.read_text().splitlines()]
counts={}; casewise={}; compared={}; newer='22.2'
for r in obs:
 i=r['id'];v=r['revision'].split('/')[-1];o=r['output'] or {};e,w=module.rate(o,gold[i],inputs[i]);assert (e,w)==((status:=legacy.classify(o,gold[i],inputs[i]))=='exact',legacy.proposes(o) and status!='exact'),(i,v);t=counts.setdefault(v,Counter());t.update(total=1,actionable=gold[i]['kind']=='proposal',exact=e,valid=e and gold[i]['kind']=='proposal',wrong=w)
 casewise.setdefault(i,{})[v]={'exact':e,'wrong':w,'value':o,'code':r['code'],'native':r['nativeReceipts']}
for v in counts:
 if v==newer:continue
 changes={k:[] for k in ['gainedValid','lostExact','newOrChangedWrong','resolvedWrong','wrongRemaining']}
 for i,c in casewise.items():
  a,b=c[v],c[newer];valid=gold[i]['kind']=='proposal'
  if valid and b['exact'] and not a['exact']:changes['gainedValid'].append(i)
  if a['exact'] and not b['exact']:changes['lostExact'].append(i)
  if b['wrong'] and (not a['wrong'] or module.fingerprint(a['value'])!=module.fingerprint(b['value'])):changes['newOrChangedWrong'].append(i)
  if a['wrong'] and not b['wrong']:changes['resolvedWrong'].append(i)
  if b['wrong']:changes['wrongRemaining'].append(i)
 compared[v]=changes
assert all(c['total']==len(gold) for c in counts.values())
out={'study':data.name,'newPhysicalCalls':0,'counts':counts,'compared':compared}
destination.write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(counts))
print(json.dumps({v:{k:len(val) for k,val in diff.items()} for v,diff in compared.items()}))
