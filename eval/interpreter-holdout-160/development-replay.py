"""Apply the frozen 160-case oracle to newer interpreter outputs on the same native responses."""
import json
import runpy
import sys
from pathlib import Path

root=Path(__file__).resolve().parent
classify=runpy.run_path(str(root/'grade.py'))['classify']
read=lambda p: {r['id']:r for r in json.loads((root/p).read_text())}
inputs=read('inputs.json'); expected=read('expected.json')
rows=json.load(sys.stdin)
assert len(rows)==len(inputs)==len(expected)==160
out={'cases':len(rows),'matched':0,'exactActionable':[0,0],'exactAll':[0,0],'wrong':[0,0],'gains':[],'losses':[],'newWrong':[],'unmatched':[]}
for r in rows:
    ident=r['id'];gold=expected[ident]
    if r['unmatched']:
        out['unmatched'].append(ident);continue
    out['matched']+=1
    arms=[r['previous'],r['current']]
    grades=[classify(item,gold,inputs[ident]) for item in arms]
    for i,(item,grade) in enumerate(zip(arms,grades)):
        out['exactAll'][i]+=grade=='exact'
        out['exactActionable'][i]+=gold['kind']=='proposal' and grade=='exact'
        out['wrong'][i]+=item.get('kind')=='proposal' and grade!='exact'
    if grades[0]=='exact' and grades[1]!='exact':out['losses'].append(ident)
    if grades[0]!='exact' and grades[1]=='exact':out['gains'].append(ident)
    if arms[1].get('kind')=='proposal' and grades[1]!='exact' and (grades[0]=='exact' or any(arms[0].get(k)!=arms[1].get(k) for k in ['ops','refs'])):out['newWrong'].append(ident)
print(json.dumps(out,indent=2))
sys.exit(bool(out['losses'] or out['newWrong'] or out['unmatched']))
