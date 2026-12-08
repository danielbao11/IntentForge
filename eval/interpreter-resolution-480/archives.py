"""Require no new casewise wrong proposal or lost exact on known 360 against either ancestor."""
import argparse
import importlib.util
import json
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

root=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('grounding_rules',root.parent/'interpreter-resolution-300/grade.py')
grade=importlib.util.module_from_spec(spec)
spec.loader.exec_module(grade)
parser=argparse.ArgumentParser()
parser.add_argument('--write',action='store_true')
args=parser.parse_args()

def compare(number):
    archive=root.parent/f'interpreter-resolution-{number}'
    with tempfile.TemporaryDirectory() as tmp:
        target=Path(tmp)/'outputs.json'
        subprocess.run(['node',str(root/'archived.mjs'),str(number),str(target)],check=True)
        observed=json.loads(target.read_text())
    assert len(observed)==number
    inputs,gold=[{r['id']:r for r in json.loads((archive/n).read_text())} for n in ['inputs.json','expected.json']]
    ancestors=['previous','prior20','prior201'] if number==360 else ['previous','prior201']
    totals={arm:Counter() for arm in [*ancestors,'candidate']}
    comparisons={k:{'lostExact':[],'newWrong':[],'sameWrong':[],'gainedActionable':[]} for k in ancestors}
    missing=[]
    for row in observed:
        ident=row['id']
        grades={}
        for arm in totals:
            result=row[arm]
            output=result['output'] or {}
            g=grade.classify(output,gold[ident],inputs[ident])
            grades[arm]=g
            ok=g=='exact' and not result['missing']
            proposed=grade.proposes(output)
            totals[arm].update(cases=1,attempts=len(result['refs']),missing=result['missing'],exact=ok,
                               actionableExact=ok and gold[ident]['kind']=='proposal',proposed=proposed,wrong=proposed and not ok)
        if any(row[a]['missing'] for a in totals):
            missing.append(ident)
            continue
        for before,state in comparisons.items():
            a,b=(row[arm]['output'] or {} for arm in (before,'candidate'))
            if grades[before]=='exact' and grades['candidate']!='exact':state['lostExact'].append(ident)
            if gold[ident]['kind']=='proposal' and grades[before]!='exact' and grades['candidate']=='exact':
                state['gainedActionable'].append(ident)
            if grade.proposes(b) and grades['candidate']!='exact':
                stable=grade.proposes(a) and grades[before]!='exact' and grade.proposal_signature(a)==grade.proposal_signature(b)
                state['sameWrong' if stable else 'newWrong'].append(ident)
    if number == 360:
        published = json.loads((root.parent/'interpreter-resolution-420/prior360.json').read_text())['counts']['candidate']
        assert dict(totals['prior201']) == published, 'Frozen 20.1 must match its original 360 retrospective'
    out={'condition':f'Previously disclosed {number}-case archive. All compared source trees re-executed. Models receive no new requests. Each native reply must match case, attempt ordinal, settings and the entire body. Grounding rubric is unchanged.',
         'counts':totals,'candidateComparedTo':comparisons,'unmatchedCases':missing,
         'eligible':not missing and all(not c['lostExact'] and not c['newWrong'] for c in comparisons.values())}
    buf=(json.dumps(out,indent=2)+'\n').encode()
    path=root/f'prior{number}.json'
    if args.write:
        with path.open('xb') as target:target.write(buf)
    else:assert path.read_bytes()==buf
    print(json.dumps({k:out[k] for k in ('counts','eligible','unmatchedCases')}))

for number in (360,420):compare(number)
