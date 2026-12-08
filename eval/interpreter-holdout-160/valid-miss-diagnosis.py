"""Trace failed valid requests back to the archived native Qwen replies. Python 3 only."""
import argparse
from collections import Counter
from decimal import Decimal
import json
from pathlib import Path
import re

from grade import classify, read, rows

HERE = Path(__file__).resolve().parent
MISSING = 'correct target and value, missing passage field'
PRESENT = 'correct target and value, passage field present but outcome missed'
OTHER = 'no correct target and value recognized in compact edits'


def matches_value(op, target, native):
    aliases = {'priceCents': {'price', 'priceCents'}, 'expenseCents': {'expense', 'expenseCents'}}
    if target not in aliases.get(op['target'], {op['target']}):
        return False
    value = str(native)
    if op['target'].endswith('Cents') and re.fullmatch(r'\$\d+(?:\.\d{1,2})?', value):
        return Decimal(value[1:]) * 100 == op['value']
    return value == str(op['value'])


def diagnose():
    cases = {item['id']: item for item in read('inputs.json')}
    oracle = {item['id']: item for item in read('expected.json')}
    calls = {item['id']: item for item in rows('physical-responses.ndjson')}
    baseline = {item['id']: item for item in rows('outcomes.ndjson') if item['arm'] == 'previous'}
    assert set(cases) == set(oracle) == set(baseline)
    missed = []
    valid = 0
    for case_id, case in cases.items():
        expected = oracle[case_id]
        if expected['kind'] != 'proposal':
            continue
        valid += 1
        row = baseline[case_id]
        result = row['result']
        output = result.get('output') or {}
        if classify(output, expected, case) == 'exact':
            continue
        # Every baseline case in this frozen study saw one physical native response,
        # including cases whose other arm originated the observation.
        [dispatch] = row['dispatches']
        physical = calls[dispatch['physical']]
        assert physical['caseId'] == case_id and physical['bodyHash'] == dispatch['inputHash']
        content = physical['raw']['choices'][0]['message']['content']
        reply = json.loads(content)
        op = expected['op']
        matches = [edit for edit in reply.get('edits', [])
                   if op['op'] == 'set' and isinstance(edit, list) and len(edit) >= 2
                   and matches_value(op, edit[0], edit[1])]
        bucket = PRESENT if any(len(edit) >= 3 for edit in matches) else MISSING if matches else OTHER
        missed.append({'caseId': case_id, 'physicalResponseId': physical['id'], 'category': bucket,
                       'finalResult': output.get('kind') or result.get('code', 'unknown')})
    return {
        'study': 'weave160', 'arm': 'released v1.1.3 interpreter 17.2.1',
        'validRequests': valid, 'validMisses': len(missed),
        'missesByFinalResult': dict(sorted(Counter(c['finalResult'] for c in missed).items())),
        'missesByNativeEdit': dict(sorted(Counter(c['category'] for c in missed).items())),
        'method': 'On each actionable baseline miss, inspect the native reply actually passed to that arm. Look for an edits tuple whose target (or price/expense alias) and value equal the oracle set operation. For money, accept exact integer cents or an explicit USD dollar literal. A third tuple position is counted as present regardless of whether it is a valid passage identifier. Other envelopes and field additions are outside this syntactic match.',
        'limitations': 'A matching tuple can coexist with extra operations, or describe an unauthorized edit. Missing provenance can be one of several problems in the same reply. The counts do not establish that adding a citation would make such a proposal valid or safe to apply. The cited outcomes were local synthetic trials.',
        'cases': missed,
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='write the analysis JSON beside this script')
    args = parser.parse_args()
    path = HERE / 'valid-miss-diagnosis.json'
    result = diagnose()
    if args.write:
        path.write_text(json.dumps(result, indent=2) + '\n')
    else:
        assert result == json.loads(path.read_text()), 'Stored diagnosis disagrees with independently traced replies'
    print(f"{result['validMisses']}/{result['validRequests']} valid requests missed.")
    for bucket, count in result['missesByNativeEdit'].items():
        print(f'{count}: {bucket}')
