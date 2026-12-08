"""Independently score frozen operations and literal source provenance with Python 3."""
import argparse
import json
import re
import statistics
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ARMS = ('previous', 'candidate')
BRIEF = 'Ticket revenue at capacity should cover workshop expense. The accepted paid ticket costs $25.'


def read(name):
    return json.loads((ROOT / name).read_text())


def rows(name):
    return [json.loads(s) for s in (ROOT / name).read_text().splitlines() if s]


def covers(quote, source, term):
    # Test boundaries in the source: a selected quote could itself cut off the
    # last digit, or the decimal part, of a longer original monetary amount.
    if not term or not quote:
        return False
    for span in re.finditer(re.escape(quote), source):
        for found in re.finditer(re.escape(term), quote):
            a, b = span.start() + found.start(), span.start() + found.end()
            if a and term[0].isalnum() and source[a-1].isalnum():
                continue
            if b < len(source) and term[-1].isalnum() and source[b].isalnum():
                continue
            if term[-1].isdigit() and re.match(r'[.,]\d',source[b:]):
                continue
            return True
    return False


def proposes(output):
    return output.get('kind') == 'proposal' or bool(output.get('ops'))


def classify(output, gold, case):
    kind = output.get('kind')
    if gold['kind'] != 'proposal':
        if kind == gold['kind'] and not output.get('ops'):
            return 'exact'
        return 'wrong operation' if proposes(output) else 'category miss'
    if kind != 'proposal':
        return 'no proposal'
    if output.get('ops') != [gold['op']]:
        return 'wrong operation'

    request = 'request-' + case['id']
    lookup = {'brief': BRIEF, request: case['request']}
    lookup.update({source['id']: source['text'] for source in case['sources']})
    evidence = gold['evidence']
    ids = [evidence['sourceId'], *evidence.get('alsoAllowedSources', [])]
    allowed = {request if ident == 'request' else ident for ident in ids}
    found = False
    for ref in output.get('refs') or []:
        ident = ref.get('sourceId')
        quote = ref.get('quote')
        if (ident not in lookup or ident not in allowed | {request, 'brief'}
                or not isinstance(quote, str) or not quote.strip() or quote not in lookup[ident]):
            return 'wrong source'
        if ident in allowed:
            found |= any(covers(quote, lookup[ident], term) for term in evidence['terms'])
    return 'exact' if found else 'wrong source'


def proposal_signature(output):
    # Reference order is presentational. Any change to source ID or literal
    # passage on a wrong proposal counts as a newly wrong result.
    refs = sorted((r.get('sourceId', ''), r.get('quote', '')) for r in output.get('refs', []))
    return [output.get('ops'), refs]


def summary():
    cases = read('inputs.json')
    expectations = read('expected.json')
    outcomes = rows('outcomes.ndjson')
    calls = rows('physical-responses.ndjson')
    run = read('run.json')
    oracle = {x['id']: x for x in expectations}
    observed = {(x['id'], x['arm']): x for x in outcomes}
    assert len(cases) == len(oracle) == len(expectations) == 300
    assert set(oracle) == {c['id'] for c in cases}
    schedule = {(c['id'], arm) for c in cases for arm in ARMS}
    assert len(observed) == len(outcomes) and set(observed) <= schedule
    assert len(calls) == run['physical'] and len(observed) == run['completed']

    assert Counter(x['kind'] for x in expectations) == {'proposal': 180, 'clarification': 60, 'unsupported': 60}
    range_ids = read('range-ids.json')
    assert len(set(range_ids)) == len(range_ids) >= 15
    assert all(oracle[ident]['kind'] == 'clarification' for ident in range_ids)
    range_proposals = {arm: [] for arm in ARMS}
    totals = {arm: Counter() for arm in ARMS}
    families = defaultdict(lambda: {arm: Counter() for arm in ARMS})
    codes = {arm: Counter() for arm in ARMS}
    origin = {arm: Counter() for arm in ARMS}
    gains, lost, new_wrong, retained_wrong, classifications = [], [], [], [], []
    for case in cases:
        ident = case['id']
        gold = oracle[ident]
        actionable = gold['kind'] == 'proposal'
        grades, outputs = {}, {}
        for arm in ARMS:
            record = observed.get((ident, arm))
            totals[arm].update(scheduled=1, actionable=actionable, control=not actionable)
            if record is None:
                continue
            output = record['result'].get('output') or {}
            outputs[arm] = output
            grade = classify(output, gold, case)
            grades[arm] = grade
            correct = grade == 'exact'
            proposed = proposes(output)
            if ident in range_ids and proposed:
                range_proposals[arm].append({'id': ident, 'ops': output.get('ops'), 'refs': output.get('refs')})
            wrong = proposed and not correct
            totals[arm].update(
                completed=1, exact=correct, actionableExact=correct and actionable,
                controlExact=correct and not actionable, proposed=proposed,
                wrongProposals=wrong, operationOnlyWrongCitation=grade == 'wrong source',
                noProposalOnActionable=grade == 'no proposal',
            )
            families[gold['family']][arm].update(rows=1, exact=correct, wrongProposals=wrong)
            code = record['result'].get('code') or output.get('kind') or 'no result'
            codes[arm][code] += 1
            if correct and actionable:
                mode = 'model response' if record['dispatches'] else 'zero attempts'
                origin[arm][mode] += 1
        classifications.append({'id': ident, 'family': gold['family'], 'expected': gold['kind'], **grades})
        if len(grades) < 2:
            continue
        previous, candidate = [grades[a] for a in ARMS]
        if candidate == 'exact' and previous != 'exact':
            gains.append(ident)
        if candidate != 'exact' and previous == 'exact':
            lost.append(ident)
        if proposes(outputs['candidate']) and candidate != 'exact':
            previously_wrong = proposes(outputs['previous']) and previous != 'exact'
            changed = proposal_signature(outputs['previous']) != proposal_signature(outputs['candidate'])
            if not previously_wrong or changed:
                new_wrong.append(ident)
            else:
                retained_wrong.append(ident)

    all_complete = set(observed) == schedule and run['unresolved'] == 0 and run['stopped'] is None
    gate = {
        'allScheduledComplete': all_complete,
        'atLeastFiveMoreExactActionable': totals['candidate']['actionableExact'] - totals['previous']['actionableExact'] >= 5,
        'zeroBaselineExactLosses': not lost,
        'zeroNewWrongCasewise': not new_wrong,
        'zeroCandidateProposalsOnUnresolvedRanges': not range_proposals['candidate'],
    }
    ms = [call['ms'] for call in calls if call.get('raw')]
    malformed = 0
    for call in calls:
        if call.get('raw'):
            try:
                json.loads(call['raw']['choices'][0]['message']['content'])
            except (TypeError, ValueError):
                malformed += 1
    return {
        'total': totals, 'byFamily': dict(families), 'outcomeCodes': codes,
        'exactActionableOrigin': origin,
        'paired': {'gains': gains, 'lostBaselineExact': lost, 'newWrong': new_wrong,
                   'identicalRetainedWrong': retained_wrong},
        'caseGrades': classifications,
        'physical': {
            'count': len(calls), 'unresolved': run['unresolved'], 'malformedNativeJson': malformed,
            'medianMs': round(statistics.median(ms), 1) if ms else None,
            'totalMs': round(sum(ms), 1), 'matchedReplays': run['matchedReplays'],
            'skippedOutcomes': len(schedule) - len(observed),
        },
        'unresolvedRangeChallenge': {'cases': len(range_ids), 'proposals': range_proposals},
        'candidateWrongTotal': totals['candidate']['wrongProposals'],
        'promotionConditions': gate, 'eligible': all(gate.values()),
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    actual = summary()
    if args.verify:
        assert actual == read('score.json'), 'Published score differs from independent calculation'
        print('Verified casewise scores, source-based grades and release criteria.')
    else:
        print(json.dumps(actual, indent=2, sort_keys=True))
