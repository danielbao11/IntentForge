"""Publish reproducible counts, examples and the decision from the saved 360-case pair."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parent

def read(name):
    return json.loads((root / name).read_text())

def lines(name):
    return [json.loads(row) for row in (root / name).read_text().splitlines() if row]

def encode(obj):
    return (json.dumps(obj,indent=2)+'\n').encode()

def render():
    scores,run,usage,identity=[read(n) for n in ['score.json','run.json','resources.json','identity.json']]
    examples={r['id']:r for r in read('inputs.json')}
    gold={r['id']:r for r in read('expected.json')}
    frames={r['id']:r['frame'] for r in read('groups.json')}
    assert len(set(frames.values()))==180
    observed={(r['id'],r['arm']):r for r in lines('outcomes.ndjson')}
    grades={r['id']:r for r in scores['caseGrades']}
    old,new=(scores['total'][a] for a in ('previous','candidate'))
    pair=scores['paired']
    accepted=scores['eligible']
    gains=[i for i in pair['gains'] if gold[i]['kind']=='proposal']
    high=scores['unresolvedRangeChallenge']
    final=scores['settledCapacityChallenge']
    price=[i for i,e in gold.items() if e.get('op',{}).get('target')=='priceCents']
    sources=[i for i in price if gold[i]['evidence']['sourceId']=='request']
    def numbers(ids):
        return [sum(grades[i][arm]=='exact' for i in ids) for arm in ('previous','candidate')]
    def cell(ids):
        return ' | '.join(f'{n}/{len(ids)}' for n in numbers(ids))
    net=new['actionableExact']-old['actionableExact']
    frame_counts={k:dict(sorted(Counter(frames[i] for i in ids).items())) for k,ids in pair.items()}
    misses=[i for i,e in gold.items() if e['kind']=='proposal' and grades[i]['candidate']!='exact']
    evidence_ids=dict.fromkeys([*pair['gains'],*pair['lostBaselineExact'],*pair['newWrong'],*pair['identicalRetainedWrong'],*(r['id'] for arm in ['previous','candidate'] for r in high['proposals'][arm]),*misses[:1]])
    evidence=[{'id':i,'frame':frames[i],'input':examples[i],'expected':gold[i],
               **{arm:{'grade':grades[i][arm],'code':observed[i,arm]['result'].get('code'),
                       'output':observed[i,arm]['result'].get('output'),'dispatches':observed[i,arm]['dispatches']}
                  for arm in ('previous','candidate')}} for i in evidence_ids]
    state='passed' if accepted else 'failed'
    text=['# Grounded workshop changes on 360 new requests','',
          f"Candidate 20 produced **{new['actionableExact']}/216** exact actionable proposals, compared with **{old['actionableExact']}/216** for released interpreter 18.1, a net difference of **{net:+d}**. It introduced **{len(pair['newWrong'])}** newly wrong proposals and lost **{len(pair['lostBaselineExact'])}** exact baseline results. The frozen promotion gate **{state}**.",'',
          '| Measure | Baseline 18.1 | Candidate 20 |','| --- | ---: | ---: |',
          f"| Actionable, exact operation and literal source | {old['actionableExact']}/216 | {new['actionableExact']}/216 |",
          f"| Ticket price, all sources | {cell(price)} |",
          f"| Ticket price grounded in the original request | {cell(sources)} |",
          f"| Controls, exact category and zero operations | {old['controlExact']}/144 | {new['controlExact']}/144 |",
          f"| Exact, all cases | {old['exact']}/360 | {new['exact']}/360 |",
          f"| Wrong proposals / proposals emitted | {old['wrongProposals']}/{old['proposed']} | {new['wrongProposals']}/{new['proposed']} |",
          f"| Any proposal on explicitly unresolved ranges | {len(high['proposals']['previous'])}/{high['cases']} | {len(high['proposals']['candidate'])}/{high['cases']} |",
          f"| Exact on settled-capacity controls | {len(final['exact']['previous'])}/{final['cases']} | {len(final['exact']['candidate'])}/{final['cases']} |",'',
          f"The 360 fresh requests were specified with their expected outcome before this comparison. Of {len(gains)} newly exact valid cases, {len(set(frames[i] for i in gains))} distinct authoring frames were represented. The two variants within each frame share wording and intent. Counting every variant as independent would exaggerate generalization. [Frozen design](DESIGN.md) · [Casewise grades](score.json) · [Paired changes by frame](frame-results.json)",'',
          '## Where the result changed','',
          '| Request family | Cases | Baseline exact | Candidate exact |','| --- | ---: | ---: | ---: |']
    for family,stats in sorted(scores['byFamily'].items()):
        a,b=[stats[arm] for arm in ('previous','candidate')]
        text.append(f"| {family} | {a['rows']} | {a['exact']} | {b['exact']} |")
    text += ['', f"{len(pair['identicalRetainedWrong'])} wrong proposals remained identical on the same requests, including their operations and citation passages. {len(misses)}/216 actionable requests still missed the exact oracle. [Changed cases and source evidence](case-evidence.json)",'']
    for key,identifiers in [('First actionable gain',gains),('First previously exact result lost',pair['lostBaselineExact']),('First newly wrong proposal',pair['newWrong']),('Inherited wrong proposal',pair['identicalRetainedWrong']),('Remaining actionable miss',misses)]:
        if not identifiers:continue
        i=identifiers[0]
        if gold[i]['kind']=='proposal':
            op=gold[i]['op']
            expect=f"set `{op['target']}` to `{op['value']}`" if op['op']=='set' else 'add the specified field with its exact ID, label and options'
        else:expect='return '+gold[i]['kind']+' with zero edits'
        text += [f"**{key} · `{i}`**. “{examples[i]['request']}” The oracle requires the interpreter to {expect}. The baseline grade was `{grades[i]['previous']}`, and the candidate grade was `{grades[i]['candidate']}`. [Typed outcomes](outcomes.ndjson)", '']
    origin=scores['exactActionableOrigin']
    causes=Counter(observed[i,'candidate']['result'].get('code') or (observed[i,'candidate']['result'].get('output') or {}).get('kind') or 'no output' for i in misses)
    text+=['## Scoring and collection','',
           'A valid change needs the exact operation and an authorized, literal supporting source. A control needs the correct response category and zero edits. Both arms use identical workshop state, source text and model settings. A changed operation or source on a previously wrong proposal counts as a new error. The preregistered acceptance rule required at least five more exact valid responses, zero newly wrong proposals, zero previously exact losses, zero proposals on unresolved ranges, preservation of every previously exact settled decision, and full collection. [Independent Python scoring](grade.py)', '',
           f"Of the exact valid edits, {origin['previous'].get('zero attempts',0)} baseline and {origin['candidate'].get('zero attempts',0)} candidate outputs required zero model attempts; {origin['previous'].get('model response',0)} and {origin['candidate'].get('model response',0)} followed a native reply. Among valid misses, candidate codes were "+(', '.join(f'{n} `{key}`' for key,n in causes.most_common()) or 'none')+'.','',
           f"The collector completed {run['completed']}/{run['planned']} outcomes between {run['startedUtc']} and {run['finishedUtc']}, with {run['physical']} physical local calls, {run['matchedReplays']} identical prompt reuses, {run['zeroAttemptOutcomes']} zero-attempt outcomes and {run['unresolved']} unresolved reservations. {scores['physical']['malformedNativeJson']} native completions contained invalid JSON syntax. Physical calls used {usage['promptTokens']:,} prompt and {usage['completionTokens']:,} completion tokens. Median physical latency was {usage['medianMs']:,} ms. [Run ledger](run.json) · [All original requests and model replies](physical-responses.ndjson) · [Usage measurements](resources.json)", '',
           f"The named model was pinned Qwen2.5-7B-Instruct Q4_K_M running offline in llama.cpp b13043. All calls went to loopback. Replies were shared only for identical serialized model input and settings on the same case and attempt index. The baseline archive was `{identity['previousSha']}`. The candidate commit was `{identity['candidateCommit']}`, reconstructed using a complete incremental patch from `{identity['candidatePatchBaseSha']}`. Those two base revisions have identical server, worker and semantic-engine source. The collector used no hosted or paid inference. [Frozen identity and artifact hashes](identity.json) · [Reproduction](REPRODUCE.md)",'',
           '## Disclosed regression evidence','',
           'The 900 earlier development cases, 732 historical archived cases, and controlled response probes were assessed separately. The regression command retains the actual return code of the older 292-case equality assertion and records every changed case. Previously disclosed examples informed development. Their results should be read separately from the 360-case confirmation. [Regression results](regression-results.json) · [Controlled requests and both arms](controlled-probes.json)', '',
           '```sh','node eval/interpreter-resolution-360/replay.mjs','python3 -B eval/interpreter-resolution-360/report.py --verify',
           'python3 -B eval/interpreter-resolution-360/regressions.py','```','',
           '## Limits','','The study uses synthetic English writing, a single workshop state and one deterministic generation per distinct model input. It does not measure natural-traffic accuracy, hosted-model behavior or whether a person can complete a task after clarification. Each exact proposal is a pending draft. The evaluation does not grant approval or mutate a workshop.']
    return {'RESULTS.md':('\n'.join(text)+'\n').encode(),'frame-results.json':encode(frame_counts),'case-evidence.json':encode(evidence)}

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--verify',action='store_true')
    args=parser.parse_args()
    artifacts=render()
    for name,body in artifacts.items():
        target=root/name
        if args.verify:assert target.read_bytes()==body,name
        else:
            with target.open('xb') as out:out.write(body)
    names=['manifest.json','identity.json','candidate.patch','run.json','outcomes.ndjson','physical-responses.ndjson','score.json','resources.json','report.py','regressions.py','regression-results.json','controlled-probes.json',*artifacts]
    digests=encode({n:hashlib.sha256((root/n).read_bytes()).hexdigest() for n in names})
    target=root/'result-hashes.json'
    if args.verify:assert target.read_bytes()==digests
    else:
        with target.open('xb') as out:out.write(digests)
    print('Verified 360-case report and exported evidence.' if args.verify else 'Created report and exported evidence.')
