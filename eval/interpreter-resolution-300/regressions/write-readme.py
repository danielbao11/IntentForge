"""Render the disclosed checks from measured outcomes."""
import json
from pathlib import Path
p=Path(__file__).resolve().parent
v=json.loads((p/'results.json').read_text())
old=v['archived660']; extra=v['archived72']; dev=v['disclosedDevelopment600']
fixed=v['controlled47By3']; equality=v['historicalScope292']; historical=v['historicalScope26']
def values(key):return [sum(row[key][i] for row in old.values()) for i in (0,1)]
old_valid=values('validExact')
old_wrong=values('wrong')
s=['# Disclosed regression checks', '',
   'Each comparison rebuilds both interpreter source trees from the published Git archive and candidate patch. These assessments use previously disclosed native responses or controlled provider fixtures. They generate zero fresh model calls. The separate 300-case study measures the frozen candidate on unseen wording. [Fresh results](../RESULTS.md)', '',
   'From a full checkout using Node 24 and Python 3, run the following command.',
   '', '```sh', 'python3 -B eval/interpreter-resolution-300/regressions/check.py', '```', '',
   '## Archived responses', '',
   f"Ten earlier collections supplied {sum(r['scheduled'] for r in old.values())} cases. The archived-input comparison assessed {sum(r['assessed'] for r in old.values())}, counting {sum(r['actionable'] for r in old.values())} actionable cases. Exact actionable results were {old_valid[0]} → {old_valid[1]}. Wrong proposals were {old_wrong[0]} → {old_wrong[1]}. Previously exact cases lost numbered {sum(len(r['losses']) for r in old.values())}; newly wrong proposals numbered {sum(len(r['newWrong']) for r in old.values())}. The original suite-specific scoring functions were retained. [Per-collection counts](results.json)", '',
   f"The separate {extra['cases']}-case archived citation comparison found {extra['totals']['released']['correctActionable']} → {extra['totals']['candidate']['correctActionable']} exact actionable edits, {extra['totals']['released']['exact']} → {extra['totals']['candidate']['exact']} exact results overall, {len(extra['lost'])} losses and {len(extra['newWrong'])} new wrong proposals. These 732 cases reuse the relevant previously observed responses. Hosted model accuracy requires a separate evaluation.", '',
   '## Previously disclosed development cases', '',
   '| Cases | Valid edits, 18.1 → 19 | Exact, all cases | Newly wrong | Previously exact lost | Unmatched inputs |',
   '| --- | ---: | ---: | ---: | ---: | ---: |']
for name,row in dev.items():
 a,b=(row['counts'][arm] for arm in ('previous','candidate'))
 s.append(f"| {name} | {a['validExact']} → {b['validExact']} | {a['exact']} → {b['exact']} | {len(row['newWrong'])} | {len(row['lost'])} | {len(row['unmatchedCases'])} |")
s += ['', 'A stored native reply is available to an arm only for the original case, attempt index and exact serialized request body. Each previously incorrect proposal must preserve its full operations and citation signature to be treated as inherited. These 600 cases informed implementation decisions and remain development evidence. [Detailed case IDs](results.json)',
      '', '## Controlled review', '',
      f"The controlled suite uses {fixed['distinctRequestTexts']} distinct request texts. Seven range requests were probed at both endpoints, giving {fixed['inputs']} request/target scenarios. Each was presented with three controlled replies, for {fixed['pairs']} paired comparisons. Exact valid cases were {fixed['exactValid'][0]} → {fixed['exactValid'][1]} across {fixed['validFixturePairs']} positive fixture pairs. Wrong proposals were {fixed['wrong'][0]} → {fixed['wrong'][1]}, with {len(fixed['newWrong'])} new wrong operations and {len(fixed['losses'])} previously exact valid cases lost. This control targets operation correctness and literal request attribution. The frequency of these provider replies was unmeasured. [All controlled requests, replies and results](controlled-cases.json)", '',
      f"The 26-case older scope suite had {historical['expectedOperation'][0]} → {historical['expectedOperation'][1]} correct expected operations on {historical['actionable']} positives and {historical['ticketProposalsOnControls'][0]} → {historical['ticketProposalsOnControls'][1]} incorrect ticket-price proposals on {historical['controls']} other inputs. The unrelated expense control is assessed separately in the results.", '',
      '## Historical assertion failure', '',
      f"The unchanged 292-case equality oracle returned exit status {equality['originalProcessExitCode']}. It preserved exactly {equality['preserved']}/{equality['compared']} entire response objects. Its {len(equality['changed'])} differences involved {len({r['test']['request'] for r in equality['changed']})} distinct requests. The historical expectation required identical outputs even for the malformed provider tuple contrasts. In the additional grade, {sum(row['groundedZeroCall4329'] for row in equality['additionalGroundingGradeOnChangedRows'])}/{len(equality['changed'])} changed outputs contained a single 4,329-cent ticket-price proposal, a literal quote of the contributor’s request, and zero dispatches. Both criteria and the failing original result remain inspectable. [Original equality failures and additional grounding grades](results.json)", '',
      'These suites overlap semantically. Their denominators are reported separately because pooling controlled probes, historical requests and development examples would overstate generalization.']
(p/'README.md').write_text('\n'.join(s)+'\n')
