"""Generate the full 420-case release decision from measured receipts."""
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
    gold={r['id']:r for r in data('expected.json')}
    inputs={r['id']:r for r in data('inputs.json')}
    groups={r['id']:r['frame'] for r in data('groups.json')}
    assert len(groups)==420 and len(set(groups.values()))==210
    grades={r['id']:r for r in s['caseGrades']}
    observed={(r['id'],r['arm']):r for r in records('outcomes.ndjson')}
    base,new=[s['total'][a] for a in ('previous','candidate')]
    gate={'fresh420':s['eligible'],'recorded360AgainstBoth':retrospective['eligible'],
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
            f"On 420 new synthetic inputs, revision 20.1 returned a correct and sourced change on **{new['actionableExact']}/252** valid requests. Released revision 18.1 matched **{base['actionableExact']}/252**. The difference was **{delta:+d}**. There were **{len(new_wrong)}** newly wrong proposals and **{len(lost)}** lost baseline-exact results. Across the four preregistered checks, **{'all promotion conditions passed' if eligible else 'the candidate did not qualify for promotion'}**. [Complete release criteria](release-decision.json)",'',
            '| Fresh measure | Released 18.1 | Candidate 20.1 |','| --- | ---: | ---: |',
            f"| Valid, exact operation and authorized citation | {base['actionableExact']}/252 | {new['actionableExact']}/252 |",
            f"| Paid-ticket price | {cells(priced)} |",
            f"| Controls, correct category with zero edits | {base['controlExact']}/168 | {new['controlExact']}/168 |",
            f"| Exact across all cases | {base['exact']}/420 | {new['exact']}/420 |",
            f"| Wrong proposals / proposals emitted | {base['wrongProposals']}/{base['proposed']} | {new['wrongProposals']}/{new['proposed']} |",
            f"| Proposals on unsettled capacity ranges | {len(unresolved['proposals']['previous'])}/{unresolved['cases']} | {len(unresolved['proposals']['candidate'])}/{unresolved['cases']} |",
            f"| Exact on settled capacity examples | {cells(data('settled-ids.json'))} |",
            f"| Exact on ordinary positive controls | {cells(guard['ordinaryPositive'])} |",'',
            '## Scoped requests and performance by family','',
            '| Protected control | Cases | 18.1 proposed | 20.1 proposed |','| --- | ---: | ---: | ---: |']
    for name in ['individualBooking','conditionalCapacity','abandonedChoices']:
        ids=guard[name]
        nums=[sum(i in s['guardChallenges']['protectedProposed'][arm] for i in ids) for arm in ('previous','candidate')]
        report.append(f'| {name} | {len(ids)} | {nums[0]} | {nums[1]} |')
    report+=['','| Request family | Cases | 18.1 exact | 20.1 exact |','| --- | ---: | ---: | ---: |']
    for fam,stats in sorted(s['byFamily'].items()):
        a,b=(stats[arm] for arm in ('previous','candidate'))
        report.append(f"| {fam} | {a['rows']} | {a['exact']} | {b['exact']} |")
    report+=['',f"{len(gain)} newly exact valid edits span {len({groups[i] for i in gain})} of 210 authored frames, each with two variants. {len(retained)} incorrect proposals remained unchanged on the same cases. {len(misses)}/252 valid requests still missed the oracle. [Casewise classifications](score.json) · [Changed cases, typed proposals and source evidence](case-evidence.json)",'']
    for label,ids in [('Gained valid edit',gain),('Lost exact baseline result',lost),('New wrong proposal',new_wrong),('Remaining valid miss',misses)]:
        if not ids:continue
        i=ids[0]
        original=inputs[i]['request']
        report.extend([f"**{label} · `{i}`**. “{original}” The baseline grade was `{grades[i]['previous']}`. The candidate grade was `{grades[i]['candidate']}`. [Oracle](expected.json) · [Actual interpretations](outcomes.ndjson)",''])
    report+=['## Retrospective and controlled comparisons','',
             f"The 360 historical inputs were separately replayed against the shipped interpreter and the previously frozen revision 20. {len(retrospective['unmatchedCases'])} inputs lacked a byte-identical archived response. The exact actionable counts were {retrospective['counts']['previous']['actionableExact']}, {retrospective['counts']['priorCandidate']['actionableExact']} and {retrospective['counts']['candidate']['actionableExact']} for revisions 18.1, 20 and 20.1 respectively. Against 18.1, 20.1 lost {len(retrospective['candidateComparedTo']['previous']['lostExact'])} exact responses and introduced {len(retrospective['candidateComparedTo']['previous']['newWrong'])} newly wrong proposals. Against 20 those numbers were {len(retrospective['candidateComparedTo']['priorCandidate']['lostExact'])} and {len(retrospective['candidateComparedTo']['priorCandidate']['newWrong'])}. [Full retrospective comparison](prior360.json)",'',
             f"The separate 29-request inspection exercised {scope['fixtureConditions']} controlled room-API response conditions. Wrong proposal counts were {scope['counts']['previous']['wrong']}, {scope['counts']['priorCandidate']['wrong']} and {scope['counts']['candidate']['wrong']} for revisions 18.1, 20 and 20.1. Every created room retained its original accepted capacity and fare. No model generated those controlled responses. The older 900 development requests, 732 historical requests and other controls were assessed separately. [All controlled request traces](supplemental29/results.json) · [Older regression checks](regression-results.json)",'',
             '## Collection, scoring and limits','',
             f"The run completed {run['completed']}/{run['planned']} scheduled outcomes from {run['startedUtc']} to {run['finishedUtc']}. It reserved {run['physical']} physical calls to pinned local Qwen2.5-7B-Instruct Q4_K_M, reused {run['matchedReplays']} byte-identical case/attempt responses, and completed {run['zeroAttemptOutcomes']} outcomes without a model call. {run['unresolved']} reservations remained unresolved. {s['physical']['malformedNativeJson']} completed replies contained malformed JSON. The local runtime consumed {usage['promptTokens']:,} prompt and {usage['completionTokens']:,} output tokens. Median physical latency was {usage['medianMs']:,} ms. No hosted inference or payment service participated. [Run ledger](run.json) · [Resource measurements](resources.json) · [Raw prompts and native replies](physical-responses.ndjson)",'',
             f"The public comparator archive was `{ident['previousSha']}`. Revision 20.1 was frozen at `{ident['candidateCommit']}`. An exact valid change requires every operation and literal source to match its independent oracle. A new or revised incorrect operation or citation counts as a new error even when the previous answer was wrong. Approval and execution stay separate from producing a draft. [Frozen identity](identity.json) · [Scoring contract](DESIGN.md) · [Credential-free reproduction](REPRODUCE.md)",'',
             'The sample uses synthetic English workshop requests and one quantized local model. Authored variants are correlated and earlier examples informed development. These counts do not establish accuracy on real traffic or the hosted model. A correct clarification category does not establish whether the person can complete the task.']
    return {'RESULTS.md':('\n'.join(report)+'\n').encode(),'frame-results.json':encode(frame_changes),'case-evidence.json':encode(examples),'release-decision.json':encode(decision)}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--verify',action='store_true');args=parser.parse_args()
    artifacts=render()
    for name,body in artifacts.items():
        if args.verify:assert (root/name).read_bytes()==body,name
        else:
            with (root/name).open('xb') as out:out.write(body)
    names=['manifest.json','identity.json','candidate.patch','run.json','outcomes.ndjson','physical-responses.ndjson','score.json','resources.json','prior360.json','supplemental29/results.json','regression-results.json','controlled-probes.json',*artifacts]
    checks=encode({n:hashlib.sha256((root/n).read_bytes()).hexdigest() for n in names})
    if args.verify:assert (root/'result-hashes.json').read_bytes()==checks
    else:
        with (root/'result-hashes.json').open('xb') as out:out.write(checks)
    print('Verified generated report and four independent release conditions.' if args.verify else 'Generated report and release decision.')
