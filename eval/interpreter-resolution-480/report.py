"""Generate the full 480-case release decision from measured receipts."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

root=Path(__file__).resolve().parent

def data(name):
    return json.loads((root/name).read_text())
def records(name):
    return [json.loads(line) for line in (root/name).read_text().splitlines() if line]
def encode(obj):
    return (json.dumps(obj,indent=2)+'\n').encode()

def render():
    s,run,usage,ident,retrospective,scope,earlier=[data(n) for n in
        ['score.json','run.json','resources.json','identity.json','prior360.json','supplemental29/results.json','regression-results.json']]
    extra=data('prior420.json'); power=data('power.json')
    gold={r['id']:r for r in data('expected.json')}
    inputs={r['id']:r for r in data('inputs.json')}
    groups={r['id']:r['frame'] for r in data('groups.json')}
    assert len(groups)==480 and len(set(groups.values()))==240
    grades={r['id']:r for r in s['caseGrades']}
    observed={(r['id'],r['arm']):r for r in records('outcomes.ndjson')}
    base,new=[s['total'][a] for a in ('previous','candidate')]
    gate={'fresh480':s['eligible'],'recorded360AllAncestors':retrospective['eligible'],'recorded420BothAncestors':extra['eligible'],
          'powerPreventionVerified':power['before']['idleSystemSleepPrevented'] and power['after']['idleSystemSleepPrevented'] and power['guardStillRunning'] and power['collectorExit']==0,
          'controlled29':scope['eligible'],'earlierRegressions':earlier['passedEarlierGuards']}
    eligible=all(gate.values())
    delta=new['actionableExact']-base['actionableExact']
    priced=[i for i,r in gold.items() if r.get('op',{}).get('target')=='priceCents']
    def cells(ids):
        return ' | '.join(f"{sum(grades[i][arm]=='exact' for i in ids)}/{len(ids)}" for arm in ('previous','candidate'))
    lost=s['paired']['lostBaselineExact'];new_wrong=s['paired']['newWrong'];retained=s['paired']['identicalRetainedWrong']
    gain=[i for i in s['paired']['gains'] if gold[i]['kind']=='proposal']
    misses=[i for i,r in gold.items() if r['kind']=='proposal' and grades[i]['candidate']!='exact']
    guard=data('guard-ids.json')
    unresolved=s['unresolvedRangeChallenge']
    frame_changes={k:dict(sorted(Counter(groups[i] for i in ids).items())) for k,ids in s['paired'].items()}
    inspect=dict.fromkeys([*s['paired']['gains'],*lost,*new_wrong,*retained,*misses[:1]])
    examples=[{'id':i,'frame':groups[i],'input':inputs[i],'expected':gold[i],**{a:{
        'grade':grades[i][a],'final':observed[i,a]['result'].get('output'),'code':observed[i,a]['result'].get('code'),
        'dispatches':observed[i,a]['dispatches']} for a in ('previous','candidate')}} for i in inspect]
    decision={'eligible':eligible,'conditions':gate}
    report=['# Interpreting a workshop change without widening its scope', '',
            f"On 480 new synthetic inputs, revision 21 returned a correct and sourced change on **{new['actionableExact']}/288** valid requests. Released revision 18.1 matched **{base['actionableExact']}/288**. The difference was **{delta:+d}**. There were **{len(new_wrong)}** newly wrong proposals and **{len(lost)}** lost baseline-exact results. Across the preregistered checks, **{'all promotion conditions passed' if eligible else 'the candidate did not qualify for promotion'}**. [Complete release criteria](release-decision.json)",'',
            '| Fresh measure | Released 18.1 | Candidate 21 |','| --- | ---: | ---: |',
            f"| Valid, exact operation and authorized citation | {base['actionableExact']}/288 | {new['actionableExact']}/288 |",
            f"| Paid-ticket price | {cells(priced)} |",
            f"| Controls, correct category with zero edits | {base['controlExact']}/192 | {new['controlExact']}/192 |",
            f"| Exact across all cases | {base['exact']}/480 | {new['exact']}/480 |",
            f"| Wrong proposals / proposals emitted | {base['wrongProposals']}/{base['proposed']} | {new['wrongProposals']}/{new['proposed']} |",
            f"| Proposals on unsettled capacity ranges | {len(unresolved['proposals']['previous'])}/{unresolved['cases']} | {len(unresolved['proposals']['candidate'])}/{unresolved['cases']} |",
            f"| Exact on settled capacity examples | {cells(data('settled-ids.json'))} |",
            f"| Exact on ordinary positive controls | {cells(guard['ordinaryPositive'])} |",'',
            '## Scoped requests and performance by family','',
            '| Protected control | Cases | 18.1 proposed | 21 proposed |','| --- | ---: | ---: | ---: |']
    for name in ['individualBooking','conditionalCapacity','abandonedChoices']:
        ids=guard[name]
        nums=[sum(i in s['guardChallenges']['protectedProposed'][arm] for i in ids) for arm in ('previous','candidate')]
        report.append(f'| {name} | {len(ids)} | {nums[0]} | {nums[1]} |')
    report+=['','| Request family | Cases | 18.1 exact | 21 exact |','| --- | ---: | ---: | ---: |']
    for fam,stats in sorted(s['byFamily'].items()):
        a,b=(stats[arm] for arm in ('previous','candidate'))
        report.append(f"| {fam} | {a['rows']} | {a['exact']} | {b['exact']} |")
    report+=['',f"{len(gain)} newly exact valid edits span {len({groups[i] for i in gain})} of 240 authored frames, each with two variants. {len(retained)} incorrect proposals remained unchanged on the same cases. {len(misses)}/288 valid requests still missed the oracle. [Casewise classifications](score.json) · [Changed cases, typed proposals and source evidence](case-evidence.json)",'']
    for label,ids in [('Gained valid edit',gain),('Lost exact baseline result',lost),('New wrong proposal',new_wrong),('Remaining valid miss',misses)]:
        if not ids:continue
        i=ids[0]
        original=inputs[i]['request']
        report.extend([f"**{label} · `{i}`**. “{original}” The baseline grade was `{grades[i]['previous']}`. The candidate grade was `{grades[i]['candidate']}`. [Oracle](expected.json) · [Actual interpretations](outcomes.ndjson)",''])
    report+=['## Retrospective and controlled comparisons','',
             f"The earlier 360 requests were replayed on 18.1, 20, 20.1 and 21. Their grounded actionable counts were "+' → '.join(str(retrospective['counts'][arm]['actionableExact']) for arm in ('previous','prior20','prior201','candidate'))+f". {len(retrospective['unmatchedCases'])} archived inputs lacked a matching receipt. On the 420 archive, actionable counts for 18.1, 20.1 and 21 were "+' → '.join(str(extra['counts'][arm]['actionableExact']) for arm in ('previous','prior201','candidate'))+f", with {len(extra['unmatchedCases'])} cases unmatched. All comparisons use the actual physical bodies and receipts from each study. [360 archive comparisons](prior360.json) · [420 archive comparisons](prior420.json)",'',
             f"The 29-request inspection exercised {scope['fixtureConditions']} controlled room-API responses. Wrong proposals on 18.1, 20, 20.1 and 21 were "+' → '.join(str(scope['counts'][arm]['wrong']) for arm in ('previous','prior20','prior201','candidate'))+". The 900 and 732 archived cases and earlier fixed provider controls were independently compared against both 18.1 and 20.1. These known examples are excluded from the fresh denominator. [29 controlled requests](supplemental29/results.json) · [All earlier comparisons](regression-results.json)",'',
             '## Collection, scoring and limits','',
             f"The run completed {run['completed']}/{run['planned']} scheduled outcomes from {run['startedUtc']} to {run['finishedUtc']}. It reserved {run['physical']} physical calls to pinned local Qwen2.5-7B-Instruct Q4_K_M, reused {run['matchedReplays']} byte-identical case/attempt responses, and completed {run['zeroAttemptOutcomes']} outcomes without a model call. {run['unresolved']} reservations remained unresolved. {s['physical']['malformedNativeJson']} completed replies contained malformed JSON. The local runtime consumed {usage['promptTokens']:,} prompt and {usage['completionTokens']:,} output tokens. Median physical latency was {usage['medianMs']:,} ms. No hosted inference or payment service participated. [Run ledger](run.json) · [Resource measurements](resources.json) · [Raw prompts and native replies](physical-responses.ndjson)",'',
             f"The public comparator archive was `{ident['previousSha']}`. Revision 21 was frozen at `{ident['candidateCommit']}`. An exact valid change requires every operation and literal source to match its independent oracle. A new or revised incorrect operation or citation counts as a new error even when the previous answer was wrong. Approval and execution stay separate from producing a draft. [Frozen identity](identity.json) · [Scoring contract](DESIGN.md) · [Credential-free reproduction](REPRODUCE.md)",'',
             'The sample uses synthetic English workshop requests and one quantized local model. Authored variants are correlated and earlier examples informed development. These counts do not establish accuracy on real traffic or the hosted model. A correct clarification category does not establish whether the person can complete the task.']
    return {'RESULTS.md':('\n'.join(report)+'\n').encode(),'frame-results.json':encode(frame_changes),'case-evidence.json':encode(examples),'release-decision.json':encode(decision)}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--verify',action='store_true');args=parser.parse_args()
    artifacts=render()
    for name,body in artifacts.items():
        if args.verify:assert (root/name).read_bytes()==body,name
        else:
            with (root/name).open('xb') as out:out.write(body)
    names=['manifest.json','identity.json','candidate.patch','run.json','outcomes.ndjson','physical-responses.ndjson','score.json','resources.json','prior360.json','prior420.json','power.json','supplemental29/results.json','regression-results.json','controlled-probes.json',*artifacts]
    checks=encode({n:hashlib.sha256((root/n).read_bytes()).hexdigest() for n in names})
    if args.verify:assert (root/'result-hashes.json').read_bytes()==checks
    else:
        with (root/'result-hashes.json').open('xb') as out:out.write(checks)
    print('Verified generated report and all release conditions.' if args.verify else 'Generated report and release decision.')
