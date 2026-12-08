"""Grade matched prior inputs with the frozen literal-evidence oracle."""
import importlib.util
import json
import sys
from collections import Counter
from pathlib import Path

root = Path(sys.argv[2]).resolve() / 'eval'
module = importlib.util.spec_from_file_location('disclosed_oracle', root / 'interpreter-confirmation-200/grade.py')
oracle = importlib.util.module_from_spec(module)
module.loader.exec_module(oracle)
observations = json.loads(Path(sys.argv[1]).read_text())
results = {}

for study in ['interpreter-holdout-160', 'interpreter-confirmation-200', 'interpreter-citation-240']:
    folder = root / study
    inputs, expected = [
        {row['id']: row for row in json.loads((folder / name).read_text())}
        for name in ['inputs.json', 'expected.json']
    ]
    counts = {arm: Counter() for arm in ('previous', 'candidate')}
    causes = {key: [] for key in ('gains','lost','newWrong','retainedWrong','unmatchedCases',
                                   'comparableValidGains','comparableValidLosses')}
    records = [r for r in observations if r['study'] == study]
    assert [r['id'] for r in records] == list(inputs)
    for record in records:
        ident = record['id']
        gold = expected[ident]
        grades = {}
        outputs = {}
        for arm, count in counts.items():
            observed = record[arm]
            output = observed['output'] or {}
            outputs[arm] = output
            grades[arm] = oracle.classify(output, gold, inputs[ident])
            exact = grades[arm] == 'exact' and not observed['missing']
            count.update(rows=1, missing=observed['missing'], exact=exact, validExact=exact and gold['kind']=='proposal',
                         wrong=output.get('kind')=='proposal' and grades[arm]!='exact')
        if any(record[arm]['missing'] for arm in counts):
            causes['unmatchedCases'].append(ident)
            continue
        old, new = grades['previous'], grades['candidate']
        if new == 'exact' and old != 'exact':
            causes['gains'].append(ident)
            if gold['kind']=='proposal':
                causes['comparableValidGains'].append(ident)
        if old == 'exact' and new != 'exact':
            causes['lost'].append(ident)
            if gold['kind']=='proposal':
                causes['comparableValidLosses'].append(ident)
        if outputs['candidate'].get('kind') == 'proposal' and new != 'exact':
            already_wrong = outputs['previous'].get('kind') == 'proposal' and old != 'exact'
            same_wrong = oracle.proposal_signature(outputs['previous']) == oracle.proposal_signature(outputs['candidate'])
            key = 'retainedWrong' if already_wrong and same_wrong else 'newWrong'
            causes[key].append(ident)
    results[study] = {'counts': counts, **causes}
print(json.dumps(results, indent=2))
