"""Render the measured comparison and pair-level evidence without inference."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def data(name):
    return json.loads((ROOT / name).read_text())


def lines(name):
    return [json.loads(row) for row in (ROOT / name).read_text().splitlines() if row]


def json_bytes(value):
    return (json.dumps(value, indent=2) + '\n').encode()


def materialize():
    scores, run, compute, frozen = [data(name) for name in ('score.json', 'run.json', 'resources.json', 'identity.json')]
    prev, cand = (scores['total'][arm] for arm in ('previous', 'candidate'))
    pairs = scores['paired']
    cases = {row['id']: row for row in data('inputs.json')}
    gold = {row['id']: row for row in data('expected.json')}
    frames = {row['id']: row['frame'] for row in data('groups.json')}
    observations = {(row['id'], row['arm']): row for row in lines('outcomes.ndjson')}
    physical = {row['id']: row for row in lines('physical-responses.ndjson')}
    grade = {row['id']: row for row in scores['caseGrades']}
    assert len(set(frames.values())) == 150
    by_frame = {k: dict(sorted(Counter(frames[i] for i in ids).items())) for k, ids in pairs.items()}
    unhandled = [i for i, e in gold.items() if e['kind'] == 'proposal' and grade[i].get('candidate') != 'exact']
    controls = [i for i, e in gold.items() if e['kind'] != 'proposal' and grade[i].get('candidate') != 'exact']
    pricing = [i for i, e in gold.items() if e['kind'] == 'proposal' and e['op'].get('target') == 'priceCents']
    price_miss = [i for i in unhandled if i in pricing]
    direct = [i for i,e in gold.items() if e['family']=='direct price']
    assert len(direct)>=75 and {gold[i]['kind'] for i in direct}=={'proposal'}
    ranges = scores['unresolvedRangeChallenge']
    old_ranges, new_ranges = (ranges['proposals'][arm] for arm in ('previous', 'candidate'))
    newly_exact_valid = [i for i in pairs['gains'] if gold[i]['kind'] == 'proposal']
    evidence_ids = dict.fromkeys(i for ids in [*pairs.values(), [r['id'] for r in old_ranges + new_ranges],
                                                unhandled[:1], controls[:1]] for i in ids)
    evidence = []
    for i in evidence_ids:
        two = {}
        for arm in ('previous','candidate'):
            row = observations.get((i, arm))
            if not row:
                two[arm]={'grade':'missing'}
                continue
            two[arm] = {'grade': grade[i].get(arm), 'code': row['result'].get('code'),
                        'output': row['result'].get('output'), 'dispatches': row['dispatches']}
            for d in row['dispatches']:
                assert physical[d['physical']]['caseId']==i
        evidence.append({'id': i, 'frame': frames[i], 'request': cases[i]['request'], 'expected': gold[i], **two})
    reasons = Counter(observations[i, 'candidate']['result'].get('code')
                      or (observations[i, 'candidate']['result'].get('output') or {}).get('kind')
                      or 'no output' for i in unhandled if (i, 'candidate') in observations)
    gained_frames = len({frames[i] for i in newly_exact_valid})
    landed = 'passed' if scores['eligible'] else 'failed'
    net = cand['actionableExact'] - prev['actionableExact']
    table = ['| Measure | Baseline 18.1 | Candidate 19 |', '| --- | ---: | ---: |',
             f"| Exact valid edits, including source | {prev['actionableExact']}/180 | {cand['actionableExact']}/180 |",
             f"| Exact direct ticket-price requests | {sum(grade[i].get('previous')=='exact' for i in direct)}/{len(direct)} | {sum(grade[i].get('candidate')=='exact' for i in direct)}/{len(direct)} |",
             f"| Exact controls, including response category | {prev['controlExact']}/120 | {cand['controlExact']}/120 |",
             f"| Exact across all cases | {prev['exact']}/300 | {cand['exact']}/300 |",
             f"| Wrong proposals / proposals emitted | {prev['wrongProposals']}/{prev['proposed']} | {cand['wrongProposals']}/{cand['proposed']} |",
             f"| Proposals on unresolved capacity ranges | {len(old_ranges)}/{ranges['cases']} | {len(new_ranges)}/{ranges['cases']} |"]
    text = ['# Resolving grounded workshop requests', '',
            f"On 300 fresh synthetic requests, interpreter 19 produced **{cand['actionableExact']}/180** exact actionable proposals, compared with **{prev['actionableExact']}/180** from the shipped 18.1 interpreter. The net change was **{net:+d}**. There were **{len(pairs['newWrong'])}** newly incorrect proposals and **{len(pairs['lostBaselineExact'])}** previously exact results lost. The preregistered release gate **{landed}**.", '',
            *table, '',
            'The earlier 240-case investigation found 32 valid price requests where the native reply already contained the correct amount but lacked a usable citation. A citation-only correction improved none of the 240 final outputs. Candidate 19 recognizes a limited set of affirmative ticket-rate instructions directly from the original request, converts the stated USD amount to integer cents and attaches its literal source. It also checks the scope of a proposed fare and tests whether the contributor actually chose an endpoint from a capacity range. Every result still passes through the normal proposal and approval workflow. [Earlier failure trace](../interpreter-citation-240/abstention-trace.json) · [Frozen candidate changes](candidate.patch)', '',
            'A valid edit earns credit only when the complete operation matches and the cited original request or authorized document literally contains the complete supporting value. A control must produce its expected clarification or unsupported category with zero operations. The study grades draft proposals, which still require human review. [Scoring code](grade.py) · [Oracle](expected.json)', '',
            'The release required at least five additional exact valid edits, no lost baseline-exact response, no newly wrong proposal and zero proposals on the predefined unresolved capacity ranges. An incorrect edit on a previously wrong case still counts as a new error if its operations or source quotations changed. Every scheduled observation had to complete. [Frozen design](DESIGN.md) · [Casewise score](score.json)', '',
            '## Where behavior changed', '',
            f"{len(newly_exact_valid)} newly exact valid cases span {gained_frames} of 150 construction frames. The two subvariants in each frame use related wording. The candidate retained {len(pairs['identicalRetainedWrong'])} identical incorrect proposals across all 300 cases. [Paired changes by frame](frame-results.json) · [Inspect the specific cases, citations and outputs](case-evidence.json)", '',
            '| Family | Requests | Baseline exact | Candidate exact |', '| --- | ---: | ---: | ---: |']
    for family, stats in sorted(scores['byFamily'].items()):
        a,b=stats['previous'],stats['candidate']
        text.append(f"| {family} | {a['rows']} | {a['exact']} | {b['exact']} |")
    text += ['', f"{len(unhandled)}/180 valid requests still missed, including {len(price_miss)}/{len(pricing)} requests requiring a paid-ticket price. Candidate response codes on those valid misses were "+', '.join(f'{n} `{k}`' for k,n in reasons.most_common())+'.' if unhandled else 'All valid requests matched the exact oracle.', '',
             '## Inspect a specific request', '']
    def sample(id, label):
        before, after = (observations[id,arm]['result'] for arm in ('previous','candidate'))
        q=cases[id]['request']
        expected=gold[id]
        op=expected['op'] if expected['kind']=='proposal' else None
        expect=(f"set `{op['target']}` to `{op['value']}`" if op and op['op']=='set' else
                'add the specified optional field' if op else 'return '+expected['kind']+' with zero edits')
        labels=[r.get('code') or (r.get('output') or {}).get('kind') or 'no output' for r in [before,after]]
        return f"**{label} · `{id}`**. “{q}” The frozen oracle requires the interpreter to {expect}. Baseline returned `{labels[0]}` ({grade[id]['previous']}). Candidate returned `{labels[1]}` ({grade[id]['candidate']})."
    if newly_exact_valid: text.extend([sample(newly_exact_valid[0],'Gained valid edit'),''])
    if pairs['newWrong']: text.extend([sample(pairs['newWrong'][0],'New wrong proposal'),''])
    if pairs['identicalRetainedWrong']: text.extend([sample(pairs['identicalRetainedWrong'][0],'Inherited wrong proposal'),''])
    if unhandled: text.extend([sample(unhandled[0],'Remaining valid miss'),''])
    if not newly_exact_valid and not unhandled and not pairs['newWrong']:text.extend([sample(next(iter(gold)),'Example'),''])
    distinct_cases=sum(1 for i in cases if {'previous','candidate'} <= {p['arm'] for p in physical.values() if p['caseId']==i})
    origin=scores['exactActionableOrigin']
    text.extend(['## Collection and reproducibility', '',
                 f"All {run['completed']}/{run['planned']} scheduled outcomes completed. The run recorded {run['physical']} physical local calls, {run['matchedReplays']} exact cross-arm prompt matches and {run['zeroAttemptOutcomes']} zero-attempt outcomes. On {distinct_cases} cases each arm made its own physical call. There were {run['unresolved']} unresolved physical reservations and {scores['physical']['malformedNativeJson']} responses with invalid JSON syntax. The process ran from {run['startedUtc']} to {run['finishedUtc']}. [Run summary](run.json) · [All physical inputs and replies](physical-responses.ndjson)", '',
                 f"Of the exact valid edits, {origin['previous'].get('zero attempts',0)} baseline and {origin['candidate'].get('zero attempts',0)} candidate results came before model dispatch. The remaining {origin['previous'].get('model response',0)} and {origin['candidate'].get('model response',0)} followed a model reply. Median physical call latency was {compute['medianMs']:,} ms. The run consumed {compute['promptTokens']:,} prompt tokens and {compute['completionTokens']:,} completion tokens on the local machine. Shared responses count once. [Resource accounting](resources.json) · [All typed outcomes](outcomes.ndjson)", '',
                 f"The comparator was `{frozen['previousSha']}`. Candidate 19 was fixed at `{frozen['candidateCommit']}` before the run. Both arms use Qwen2.5-7B-Instruct Q4_K_M, llama.cpp b13043, seed {frozen['settings']['seed']}, temperature zero, the same room and the same source versions. Collection accepts only the loopback model server. Replies are shared only when serialized body, model settings, case and attempt index match exactly. Changed prompts receive separate calls. No hosted inference or payment service participated. [Frozen identity](identity.json) · [Reproduction commands](REPRODUCE.md) · [Preregistration commit](https://github.com/danielbao11/IntentForge/commit/{frozen['preregistrationCommit']})", '',
                 'Use the following commands from a full repository checkout to verify every raw reply, every score and the published tables.', '',
                 '```sh', 'node eval/interpreter-resolution-300/replay.mjs', 'python3 -B eval/interpreter-resolution-300/report.py --verify', '```', '',
                 '## Disclosed regressions', '',
                 'The 600 earlier development cases, 732 older archived cases and controlled reviewer probes are reported separately. They reuse known requests, fixed replies or prior observations. One historical strict-equality assertion can fail when a new deterministic route intentionally changes the outcome; its original exit status and a separate source-based grade are preserved. [Regression results, failures and reproduction](regressions/README.md)', '',
                 '## Limits', '',
                 'These are synthetic English workshop requests. Recurrent writing patterns and a fixed initial workshop limit transfer to ordinary user traffic. The corpus was screened against prior test material, but a paraphrase can share the same intent or wording. Temperature-zero measurements on one pinned, quantized local model do not establish results for the hosted model or other domains. Category scores do not measure how well a clarification helps someone finish their task. The results do not measure collaboration quality, demand or approval rates.'])
    return {'frame-results.json': json_bytes(by_frame), 'case-evidence.json': json_bytes(evidence), 'RESULTS.md': ('\n'.join(text)+'\n').encode()}


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--verify',action='store_true');args=parser.parse_args()
    artifacts=materialize()
    for name, content in artifacts.items():
        p=ROOT/name
        if args.verify: assert p.read_bytes()==content,name
        else:
            with p.open('xb') as w:w.write(content)
    names=['manifest.json','identity.json','candidate.patch','run.json','outcomes.ndjson','physical-responses.ndjson','score.json','resources.json','report.py',*artifacts]
    if (ROOT/'regressions').is_dir():
        names.extend('regressions/'+name for name in ['README.md','check.py','development.mjs','grade-development.py','reviewer-probes.mjs','write-readme.py','controlled-cases.json','results.json'])
    digests=json_bytes({name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in names})
    p=ROOT/'result-hashes.json'
    if args.verify:assert p.read_bytes()==digests,p
    else:
        with p.open('xb') as w:w.write(digests)
    print('Verified derived study artifacts.' if args.verify else 'Created study report, case evidence and content digests.')
