"""Describe the observable native response, attribution and runtime reason for each valid miss.

This is offline analysis. It reads only a finished study and never calls an interpreter.
"""
import argparse
from collections import Counter
from decimal import Decimal
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import unicodedata

ALIASES = {'expense': 'expenseCents', 'price': 'priceCents'}
MONEY = {'expenseCents', 'priceCents'}
UNSIGNED = r'(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?'
MONEY_LITERAL = re.compile(rf'(?:US\$|\$|USD)\s*({UNSIGNED})|({UNSIGNED})\s*(?:USD|(?:US )?dollars?)', re.I)


def read(path):
    return json.loads(path.read_bytes())


def rows(path):
    return [json.loads(line) for line in path.read_bytes().splitlines() if line]


def load_module(path):
    spec = importlib.util.spec_from_file_location('frozen_rubric', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def source_index(case, brief):
    return {'brief': brief, 'request-' + case['id']: case['request'],
            **{s['id']: s['text'] for s in case['sources']}}


def citations(raw_refs, obj, case, gold, rubric):
    ids = raw_refs if isinstance(raw_refs, list) else [raw_refs] if raw_refs else []
    passages = obj.get('passages', {})
    refs, unresolved = [], []
    for item in ids:
        if isinstance(item, str) and item in passages:
            ident, _, quote = passages[item]
            refs.append({'sourceId': ident, 'quote': quote})
        elif isinstance(item, dict) and isinstance(item.get('sourceId'), str) and isinstance(item.get('quote'), str):
            refs.append({'sourceId': item['sourceId'], 'quote': item['quote']})
        else:
            unresolved.append(item)
    authored = source_index(case, rubric.BRIEF)
    wanted = gold['evidence']['sourceId']
    wanted = 'request-' + case['id'] if wanted == 'request' else wanted
    quoted = [r for r in refs if r['sourceId'] == wanted and r['quote'] and r['quote'] in authored[wanted]]
    terms = [term for term in gold['evidence']['terms']
             if any(rubric.covers(r['quote'], authored[wanted], term) for r in quoted)]
    extra_bad_refs = [r for r in refs if r['sourceId'] not in {wanted, 'brief', 'request-' + case['id']}
                      or r['sourceId'] not in authored or not r['quote'] or r['quote'] not in authored[r['sourceId']]]
    return {'sourceId': wanted, 'cited': refs, 'unknownPassages': unresolved,
            'authoritativeSourceQuoted': bool(quoted), 'authorizedLiteralTerms': terms,
            'evidenceComplete': bool(terms) and not extra_bad_refs and not unresolved}


def field_id(label):
    flat = unicodedata.normalize('NFKD', label)
    return re.sub(r'[^a-z0-9]+', '-', ''.join(c for c in flat if not unicodedata.combining(c)).lower()).strip('-')


def normalized_value(tag, value, wanted):
    if wanted['op'] == 'addField':
        if not isinstance(value, list) or len(value) < 2 or not isinstance(value[0], str):
            return False
        label, *options = value
        if len(options) == 1 and isinstance(options[0], list):
            options = options[0]
        return {'id': field_id(label), 'label': label, 'options': options, 'required': False, 'kind': 'select'} == wanted['field']
    if wanted['target'] not in MONEY:
        if wanted['target'] == 'title':
            return value == wanted['value']
        if type(value) is int:
            return value == wanted['value']
        return isinstance(value, str) and bool(re.fullmatch(r'\d+', value)) and int(value) == wanted['value']
    if tag.endswith('Cents') and (type(value) is int or isinstance(value, str) and re.fullmatch(r'\d+', value)):
        return int(value) == wanted['value']
    if not isinstance(value, str):
        return False
    match = MONEY_LITERAL.fullmatch(value.strip())
    if match:
        return Decimal((match[1] or match[2]).replace(',', '')) * 100 == wanted['value']
    parts = re.fullmatch(r'(\d+) (?:US )?dollars? and (\d{1,2}) cents?', value.strip(), re.I)
    return bool(parts and int(parts[1]) * 100 + int(parts[2]) == wanted['value'])


def edit_parts(edit):
    if not isinstance(edit, list) or len(edit) < 2 or not isinstance(edit[0], str):
        return None
    tag, value, *rest = edit
    if tag in {'field', 'fields'} and isinstance(value, list) and value[:1] == ['dropdown']:
        if len(value) == 3 and not rest:
            return edit_parts(value)
        if len(value) == 2:
            tag, value = value
    return tag, value, (rest[0] if len(rest) == 1 else None)


def inspect_native(call, case, gold, rubric):
    raw = call.get('raw') or {}
    try:
        answer = json.loads(raw['choices'][0]['message']['content'])
    except (ValueError, IndexError, TypeError, KeyError):
        return {'classification': 'no parseable native JSON reply', 'physical': call['id']}
    prompt = json.loads(call['body']['messages'][-1]['content'])
    result = {'physical': call['id'], 'bodySha256': call['bodyHash'], 'native': answer, 'checks': []}
    if not isinstance(answer, dict):
        return {**result, 'classification': 'model did not return an edit object'}
    wanted = gold['op']
    target = 'dropdown' if wanted['op'] == 'addField' else wanted['target']
    if answer.get('kind') == 'proposal':
        for op in answer.get('ops') or []:
            matched = isinstance(op, dict) and (op.get('target') == target or op.get('op') == 'addField' and target == 'dropdown')
            result['checks'].append({'targetMatches': matched, 'valueMatches': op == wanted,
                                     **citations(answer.get('refs'), prompt, case, gold, rubric)})
        clean = len(answer.get('ops') or []) == 1
    else:
        edits = answer.get('edits')
        if not isinstance(edits, list):
            cat = 'model asked for clarification' if 'ask' in answer or answer.get('kind') == 'clarification' else 'model declined request' if 'outside' in answer or answer.get('kind') == 'unsupported' else 'no recognized edit in model reply'
            return {**result, 'classification': cat}
        clean = len(edits) == 1 and set(answer) == {'edits'}
        for edit in edits:
            parts = edit_parts(edit)
            if parts:
                tag, value, refs = parts
                matched = ALIASES.get(tag, tag) == target
                result['checks'].append({'targetMatches': matched, 'valueMatches': matched and normalized_value(tag, value, wanted),
                                         **citations(refs, prompt, case, gold, rubric)})
    same = [c for c in result['checks'] if c['targetMatches'] and c['valueMatches']]
    if any(c['evidenceComplete'] for c in same):
        category = 'matching target, value, authoritative source and literal' if clean else 'matching grounded edit mixed with extra output'
    elif same:
        if all(not c['cited'] and not c['unknownPassages'] for c in same):
            category = 'matching target and value; no evidence cited'
        elif not any(c['authoritativeSourceQuoted'] for c in same):
            category = 'matching target and value; authoritative source absent'
        elif not any(c['authorizedLiteralTerms'] for c in same):
            category = 'matching target and value; authoritative quote lacks the required literal'
        else:
            category = 'matching target and value; extra or unresolved evidence reference'
    elif any(c['targetMatches'] for c in result['checks']):
        category = 'target named; expected value missing, different or unresolved'
    else:
        category = 'no edit with the expected target'
    return {**result, 'classification': category}


def diagnostic(study, rubric_path, arm):
    rubric = load_module(rubric_path)
    cases = {r['id']: r for r in read(study / 'inputs.json')}
    gold = {r['id']: r for r in read(study / 'expected.json')}
    observations = rows(study / 'outcomes.ndjson')
    groups = {r['id']: r for r in read(study / 'groups.json')}
    calls = {r['id']: r for r in rows(study / 'physical-responses.ndjson')}
    arms = set(read(study / 'identity.json')['revisions'])
    schedule = {(ident, a) for ident in cases for a in arms}
    assert arm in arms
    assert set(cases) == set(gold) == set(groups)
    assert len(observations) == len(schedule) and {(r['id'], r['arm']) for r in observations} == schedule
    misses, valid = [], 0
    for row in observations:
        i = row['id']
        if row['arm'] != arm or gold[i]['kind'] != 'proposal':
            continue
        valid += 1
        case, g, response = cases[i], gold[i], row['result']
        output = response.get('output') or {}
        grade = rubric.classify(output, g, case)
        if grade == 'exact':
            continue
        native = []
        for dispatch in row['dispatches']:
            call = calls[dispatch['physical']]
            assert call['caseId'] == i and call['bodyHash'] == dispatch['inputHash']
            native.append(inspect_native(call, case, g, rubric))
        misses.append({'id': i, 'family': g.get('family'), 'group': groups[i], 'request': case['request'],
                       'expected': g['op'], 'expectedEvidence': g['evidence'], 'grade': grade, 'output': output,
                       'runtimeCode': response.get('code'), 'runtimeReason': response.get('reason') or output.get('question') or output.get('reason'),
                       'runtimeAttempts': [{k: a[k] for k in ('outcome', 'reason') if k in a} for a in response.get('attempts', [])],
                       'native': native, 'lastNativeClassification': native[-1]['classification'] if native else 'no model dispatch'})
    return {'ledgerSha256': hashlib.sha256((study / 'outcomes.ndjson').read_bytes()).hexdigest(),
            'arm': arm, 'valid': valid, 'exact': valid - len(misses), 'misses': len(misses),
            'lastNativeCounts': dict(sorted(Counter(r['lastNativeClassification'] for r in misses).items())),
            'cases': sorted(misses, key=lambda r: r['id'])}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('study', type=Path)
    parser.add_argument('--rubric', required=True, type=Path)
    parser.add_argument('--arm', default='candidate', choices=['previous', 'retained', 'candidate'])
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    result = diagnostic(args.study, args.rubric, args.arm)
    args.output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n')
    print({k:v for k,v in result.items() if k!='cases'})
