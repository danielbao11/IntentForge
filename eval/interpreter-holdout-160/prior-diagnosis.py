"""Inspect native 17.2 replies on the two prior local synthetic studies."""
import json
from collections import Counter
from pathlib import Path

BASE = Path(__file__).resolve().parents[1] / 'citation-followup'


def load_lines(path):
    return [json.loads(line) for line in path.read_text().splitlines()]


def diagnose():
    counts = Counter()
    examples = []
    for version in ['v17.3', 'v17.4']:
        folder = BASE / version
        oracle = {row['id']: row for row in json.loads((folder / 'expected.json').read_text())}
        receipts = {row['id']: row for row in load_lines(folder / 'physical-responses.ndjson')}
        for row in load_lines(folder / 'outcomes.ndjson'):
            expected = oracle[row['id']]
            if row['arm'] != 'previous' or expected['kind'] != 'proposal':
                continue
            op = expected['op']
            counts['actionable'] += 1
            result = row['result'].get('output') or {}
            # The prior oracle confirms both of the returned baseline proposals exactly.
            if result.get('kind') == 'proposal':
                assert result['ops'] == [op]
                counts['returned_proposal'] += 1
                continue
            counts['did_not_return_proposal'] += 1
            final_attempt = row['dispatches'][-1]
            receipt = receipts[final_attempt['physical']]
            assert receipt['caseId'] == row['id']
            raw = json.loads(receipt['raw']['choices'][0]['message']['content'])
            edits = raw.get('edits', [])
            # Match the operation explicitly named in the reply; digits by themselves
            # (e.g. copying an existing capacity) are insufficient. Zero-pad/decimal
            # differences are not normalized; this counts only literal integer cents.
            matches = [edit for edit in edits if isinstance(edit, list) and len(edit) >= 2
                       and edit[0] == op['target'] and str(edit[1]) == str(op['value'])]
            if not matches:
                code = 'no_expected_target_and_value_tuple'
            elif len(edits) != 1:
                code = 'expected_tuple_among_multiple_edits'
            elif len(matches[0]) == 2:
                code = 'single_expected_tuple_without_passage'
            else:
                code = 'single_expected_tuple_with_additional_fields'
            counts[code] += 1
            examples.append({'id': row['id'], 'study': version, 'classification': code,
                             'result': result.get('kind') or row['result'].get('code')})
    return {'version': 'workshop-interpreter/17.2', 'counts': dict(sorted(counts.items())),
            'misses': examples}


if __name__ == '__main__':
    print(json.dumps(diagnose(), indent=2))
