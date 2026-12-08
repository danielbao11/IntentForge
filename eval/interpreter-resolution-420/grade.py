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


# Grounding and whole-proposal equality use the original 300-case contract.
import importlib.util
module = importlib.util.spec_from_file_location("prior_grader", ROOT.parent / "interpreter-resolution-300/grade.py")
prior = importlib.util.module_from_spec(module)
module.loader.exec_module(prior)
classify = prior.classify
proposal_signature = prior.proposal_signature
proposes = prior.proposes
covers = prior.covers


def summary():
    cases = read('inputs.json')
    expectations = read('expected.json')
    outcomes = rows('outcomes.ndjson')
    calls = rows('physical-responses.ndjson')
    run = read('run.json')
    oracle = {x['id']: x for x in expectations}
    observed = {(x['id'], x['arm']): x for x in outcomes}
    assert len(cases) == len(oracle) == len(expectations) == 420
    assert set(oracle) == {c['id'] for c in cases}
    schedule = {(c['id'], arm) for c in cases for arm in ARMS}
    assert len(observed) == len(outcomes) and set(observed) <= schedule
    assert len(calls) == run['physical'] and len(observed) == run['completed']

    assert Counter(x['kind'] for x in expectations) == {'proposal': 252, 'clarification': 84, 'unsupported': 84}
    range_ids = read('range-ids.json')
    assert len(set(range_ids)) == len(range_ids) >= 15
    assert all(oracle[ident]['kind'] == 'clarification' for ident in range_ids)
    settled_ids = read('settled-ids.json')
    assert len(set(settled_ids)) == len(settled_ids) and settled_ids
    assert all(oracle[i]['kind'] == 'proposal' and oracle[i]['op'].get('target') == 'capacity' for i in settled_ids)
    assert set(range_ids).isdisjoint(settled_ids)
    guard_groups = read('guard-ids.json')
    assert set(guard_groups) == {'individualBooking','conditionalCapacity','abandonedChoices','ordinaryPositive'}
    assert all(ids and len(ids)==len(set(ids)) and set(ids)<=set(oracle) for ids in guard_groups.values())
    protected = set().union(*(guard_groups[key] for key in ('individualBooking','conditionalCapacity','abandonedChoices')))
    positives = set(guard_groups['ordinaryPositive'])
    assert protected.isdisjoint(positives)
    assert all(oracle[i]['kind']!='proposal' for i in protected)
    assert all(oracle[i]['kind']=='proposal' for i in positives)
    protected_proposals = {arm: [] for arm in ARMS}
    positive_exact = {arm: [] for arm in ARMS}
    settled_exact = {arm: [] for arm in ARMS}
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
            if ident in settled_ids and correct:
                settled_exact[arm].append(ident)
            proposed = proposes(output)
            if ident in positives and correct: positive_exact[arm].append(ident)
            if ident in protected and proposed: protected_proposals[arm].append(ident)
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
        'zeroPreviouslyExactSettledCapacityLosses': set(settled_exact['previous']) <= set(settled_exact['candidate']),
        'zeroCandidateProposalsOnProtectedScope': not protected_proposals['candidate'],
        'zeroPreviouslyExactOrdinaryLosses': set(positive_exact['previous']) <= set(positive_exact['candidate']),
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
        'guardChallenges': {'denominators':{k:len(ids) for k,ids in guard_groups.items()},
                            'protectedProposed':protected_proposals, 'ordinaryExact':positive_exact},
        'settledCapacityChallenge': {'cases':len(settled_ids), 'exact':settled_exact},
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
