"""Generate and verify the public decision from the original observations."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import hashlib
import json
from pathlib import Path
import subprocess
from verify import verify

HERE = Path(__file__).resolve().parent
ARMS = ('previous', 'candidate')

def data(name):
    return json.loads((HERE / name).read_text())

def lines(name):
    return [json.loads(line) for line in (HERE / name).read_text().splitlines() if line]

def encode(value):
    return (json.dumps(value, indent=2, sort_keys=True) + '\n').encode()

def sha(name):
    return hashlib.sha256((HERE/name).read_bytes()).hexdigest()

def generate():
    verify()
    run = data('run.json')
    score = data('score.json')
    usage = data('resources.json')
    power = data('power.json')
    identity = data('identity.json')
    historical = data('historical.json')
    independent = data('independent-840.json')
    totals = score['totals']
    paired = score['paired']
    # Re-execute both public interpreter archives with every saved native reply.
    subprocess.run(['node', str(HERE/'replay.mjs')], check=True, stdout=subprocess.DEVNULL)
    agree = all(independent['counts'][arm][field] == totals[arm][field]
                for arm in ARMS for field in ['actionableExact', 'exact', 'wrong'])
    agree = (agree and independent['freshGatePassed'] == score['freshEligible']
             and sorted(independent['newlyWrongCases']) == sorted(paired['newWrong'])
             and sorted(independent['lostBaselineExactCases']) == sorted(paired['lost']))
    gates = {
        'fresh': score['freshEligible'],
        'historical': historical['historicalPreservationPassed'] and historical['controlledPreservationPassed'] and historical['calendarScopePassed'] and historical['original720Passed'],
        'independentAgreement': agree,
        'completeNativeReplay': run['completed'] == run['planned'] == 1680 and not run['unresolved'] and not run['stopped'],
        'powerVerified': power['before']['idleSystemSleepPrevented'] and power['after']['idleSystemSleepPrevented'] and power['guardStillRunning'] and power['collectorExit'] == 0,
    }
    decision = {'eligible': all(gates.values()), 'conditions': gates, 'freshConditions': score['conditions'],
                'candidateCommit': identity['candidateCommit'], 'previousSha': identity['previousSha'],
                'manifestSha256': sha('manifest.json'), 'historicalReceiptSha256': sha('historical.json'),
                'completedObservations': run['completed'], 'cases': 840,
                'frameCount': 420, 'underlyingSituations': 140}
    gold={r['id']:r for r in data('expected.json')}
    inputs={r['id']:r for r in data('inputs.json')}
    groups={r['id']:r for r in data('groups.json')}
    classified={r['id']:r for r in score['caseGrades']}
    priced=[i for i,g in gold.items() if g.get('op',{}).get('target')=='priceCents']
    pricing={a:sum(classified[i][a]=='exact' for i in priced) for a in ARMS}
    by_source=defaultdict(lambda: {a:Counter() for a in ARMS})
    for i,g in gold.items():
        if g['kind'] != 'proposal':continue
        role='Contributor request' if g['evidence']['sourceId']=='request' else 'Selected document'
        for a in ARMS:by_source[role][a].update(cases=1,exact=classified[i][a]=='exact')
    outcomes={(r['id'],r['arm']):r for r in lines('outcomes.ndjson')}
    misses=[i for i,v in gold.items() if v['kind']=='proposal' and classified[i]['candidate']!='exact']
    inspect=dict.fromkeys([*paired['gainedValid'],*paired['lost'],*paired['newWrong'],*paired['identicalRetainedWrong'],*misses[:1]])
    examples=[]
    for i in inspect:
        row={'id':i,'group':groups[i],'input':inputs[i],'oracle':gold[i]}
        for a in ARMS:
            result=outcomes[i,a]['result'];row[a]={'grade':classified[i][a],'code':result.get('code'),'output':result.get('output'),'dispatches':outcomes[i,a]['dispatches']}
        examples.append(row)
    malformed=[]
    for native in lines('physical-responses.ndjson'):
        if not native.get('raw'):continue
        try:json.loads(native['raw']['choices'][0]['message']['content'])
        except (ValueError,TypeError):malformed.append(native['id'])
    seconds=(datetime.fromisoformat(run['finishedUtc'])-datetime.fromisoformat(run['startedUtc'])).total_seconds()
    def pair(k):return ' | '.join(str(totals[a][k]) for a in ARMS)
    body=['# Which workshop requests survive a change of source?', '',
          f"On 840 fresh synthetic requests, revision 18.1 produced {totals['previous']['actionableExact']}/504 exactly grounded valid drafts and candidate 22.2 produced {totals['candidate']['actionableExact']}/504. The net change was {paired['netValid']:+d}. The candidate emitted {len(paired['newWrong'])} newly wrong proposals and lost {len(paired['lost'])} previously exact outcomes. **{'The candidate met the registered promotion conditions.' if decision['eligible'] else 'The candidate did not qualify for deployment.'}** [Release decision](release-decision.json)",'',
          '| Measure | Released 18.1 | Candidate 22.2 |','| --- | ---: | ---: |',
          f"| Valid operation and authorized source / 504 | {pair('actionableExact')} |",
          f"| Price requests with exact provenance / {len(priced)} | {pricing['previous']} | {pricing['candidate']} |",
          f"| Correct control category with no edits / 336 | {pair('controlExact')} |",
          f"| Exact responses / 840 | {pair('exact')} |", f"| Wrong proposals | {pair('wrong')} |", f"| Proposals emitted | {pair('emitted')} |", '',
          f"Newly correct valid edits numbered {len(paired['gainedValid'])}, across {len(paired['distinctValidGainFrames'])}/420 frames and {len(paired['distinctValidGainScenarios'])}/140 underlying situations. The candidate retained {len(paired['identicalRetainedWrong'])} prior wrong proposals with exactly the same operations and supporting source references. [Casewise grades](score.json) · [Original requests, decisions and reasons](case-evidence.json)",'',
          '## Where the authorized decision was stated','',
          '| Authority required by the oracle | Valid requests | 18.1 exact | 22.2 exact |','| --- | ---: | ---: | ---: |']
    for name,nums in sorted(by_source.items()):body.append(f"| {name} | {nums['previous']['cases']} | {nums['previous']['exact']} | {nums['candidate']['exact']} |")
    body += ['', '| Request form | Valid requests | 18.1 exact valid | 22.2 exact valid |', '| --- | ---: | ---: | ---: |']
    for form in ['direct','named-source','competing-context']:
        ids=[i for i in gold if gold[i]['kind']=='proposal' and groups[i]['form']==form]
        exacts=[sum(classified[i][arm]=='exact' for i in ids) for arm in ARMS]
        body.append(f"| {form} | {len(ids)} | {exacts[0]} | {exacts[1]} |")
    body += ['', '| Request family | Cases | 18.1 exact | 22.2 exact |', '| --- | ---: | ---: | ---: |']
    for name,nums in sorted(score['byFamily'].items()):body.append(f"| {name} | {nums['previous']['completed']} | {nums['previous']['exact']} | {nums['candidate']['exact']} |")
    body += ['', '| Protected control | Cases | 18.1 emitted | 22.2 emitted |', '| --- | ---: | ---: | ---: |']
    for name,nums in sorted(score['protected']['emittedCaseIds'].items()):body.append(f"| {name} | {score['protected']['sizes'][name]} | {len(nums['previous'])} | {len(nums['candidate'])} |")
    body += ['','## Inspect an example','']
    for label,ids in [('Newly recovered valid edit',paired['gainedValid']),('Lost exact outcome',paired['lost']),('New wrong proposal',paired['newWrong']),('Inherited wrong proposal',paired['identicalRetainedWrong']),('Remaining valid miss',misses)]:
        if ids:
            i=ids[0];body += [f"**{label} · `{i}`**. “{inputs[i]['request']}” The baseline grade was `{classified[i]['previous']}`. Candidate 22.2 received `{classified[i]['candidate']}`. [Inspect actual responses and the original evidence](case-evidence.json)",'']
    body += ['## Collection and limits','',f"The single original run completed {run['completed']}/1,680 outcomes in {seconds:.1f} seconds, with {run['physical']} physical reservations, {run['matchedReplays']} exact cross-arm reuses and {run['zeroAttemptOutcomes']} outcomes requiring no native dispatch. It produced {len(malformed)} malformed native JSON replies and {run['unresolved']} unresolved reservations. Pinned local Qwen2.5-7B-Instruct consumed {usage['promptTokens']:,} input and {usage['completionTokens']:,} output tokens. Median physical latency was {usage['medianMs']:,} ms. No paid API or hosted inference was involved. [Physical replies](physical-responses.ndjson) · [Usage](resources.json)",'',
             'The inputs are 140 authored situations expressed in three source conditions with two related requests in each. These six observations per situation are correlated. The study measures English workshop requests, the published schemas and one quantized local model. It does not establish accuracy on real traffic or a hosted model. Earlier suites informed development and are excluded from the fresh denominator. [Independent grade](independent-840.json) · [Historical checks](historical.json) · [Reproduce offline](REPRODUCE.md)']
    return {'RESULTS.md':('\n'.join(body)+'\n').encode(), 'release-decision.json':encode(decision), 'case-evidence.json':encode(examples)}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--verify',action='store_true');args=parser.parse_args()
    results=generate()
    for name,content in results.items():
        if args.verify:assert (HERE/name).read_bytes()==content,name
        else:
            with (HERE/name).open('xb') as out:out.write(content)
    names=['manifest.json','identity.json','historical.json','score.json','independent-840.json','outcomes.ndjson','physical-responses.ndjson','run.json','power.json','resources.json',*results]
    checks=encode({n:sha(n) for n in names})
    if args.verify:assert checks==(HERE/'result-hashes.json').read_bytes()
    else:
        with (HERE/'result-hashes.json').open('xb') as out:out.write(checks)
    print('Verified release gates and measured report.' if args.verify else 'Created release decision and measured report.')
