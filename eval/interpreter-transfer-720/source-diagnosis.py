"""Describe the source-transfer behavior of both arms using only sealed observations."""
from collections import Counter, defaultdict
from itertools import combinations
import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ARMS = ('previous', 'candidate')
FORMS = ('direct', 'named-source', 'competing-context')

def load(name):
    return json.loads((HERE / name).read_text())

def keyed(name):
    return {r['id']:r for r in load(name)}

def counts():
    state = load('run.json')
    assert state['completed'] == state['planned'] == 1440 and not state['stopped']
    gold = keyed('expected.json')
    groups = keyed('groups.json')
    grades = {r['id']:r for r in load('score.json')['caseGrades']}
    outputs = {(r['id'], r['arm']):r for r in map(json.loads,(HERE/'outcomes.ndjson').read_text().splitlines())}
    # Sibling variants in each authored situation have the same valid/control role across source forms.
    siblings=defaultdict(dict)
    for i, g in groups.items():
        key=(g['scenario'],g['variant'])
        assert g['form'] not in siblings[key]
        siblings[key][g['form']]=i
    assert len(siblings)==240 and all(set(s)==set(FORMS) for s in siblings.values())
    assert all(len({gold[i]['kind'] for i in s.values()})==1 for s in siblings.values())
    eligible=[s for s in siblings.values() if gold[s['direct']]['kind']=='proposal']
    assert len(eligible)==144
    result={}
    for arm in ARMS:
        patterns=Counter()
        paired={}
        misses=defaultdict(Counter)
        for sib in eligible:
            correct=[form for form in FORMS if grades[sib[form]][arm]=='exact']
            patterns[', '.join(correct) or 'none']+=1
        for left,right in combinations(FORMS,2):
            totals=Counter()
            for sib in eligible:
                x,y=[grades[sib[form]][arm]=='exact' for form in [left,right]]
                totals['both exact' if x and y else 'left only' if x else 'right only' if y else 'neither exact']+=1
            paired[f'{left} / {right}']=totals
        for i, expected in gold.items():
            if expected['kind']!='proposal' or grades[i][arm]=='exact':continue
            row=outputs[i,arm]
            output=row['result'].get('output') or {}
            code=row['result'].get('code') or output.get('kind') or 'no typed outcome'
            source='request' if expected['evidence']['sourceId']=='request' else 'document'
            misses[source][code]+=1
        result[arm]={'siblingPatterns':patterns,'pairedForms':paired,'validMissFinalCodeByRequiredSource':misses}
    return {'method':'Post hoc descriptive comparison. For every supported situation variant the suite contains three authored requests, one per source arrangement. These are related synthetic formulations. Their text, numeric values or surrounding documents can also change, so differences between siblings do not isolate a causal effect of the source alone. Final codes describe what the software returned; they do not diagnose a single internal cause.',
        'supportedThreeFormGroups':len(eligible),'supportedObservationsPerArm':3*len(eligible),'byArm':result}

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--verify',action='store_true')
    args=parser.parse_args()
    result=counts()
    if args.verify:
        assert load('source-diagnosis.json')==result
        print('Verified complete sibling-form and valid miss counts from the sealed responses.')
    else:
        print(json.dumps(result,indent=2,sort_keys=True))
