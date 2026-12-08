"""Render the recovery handoff and independently describe retained and repeated receipts."""
import json
from pathlib import Path
import argparse
parser=argparse.ArgumentParser();parser.add_argument('--verify',action='store_true');args=parser.parse_args()
root=Path(__file__).resolve().parent.parent
rep=root/'recovery'
def load(p):return json.loads(p.read_text())
def rows(p):return [json.loads(line) for line in p.read_text().splitlines() if line]
decision=load(rep/'decision.json')
s=load(root/'score.json')
original=decision['originalPrimary'];repeat=decision['repeat'];untouched=decision['unexposed412']
a,b=(s['total'][arm] for arm in ('previous','candidate'))
A,B=(untouched['byArm'][arm] for arm in ('previous','candidate'))
original_calls=rows(root/'interrupted-primary/physical-responses.ndjson')
repeat_calls=rows(root/'physical-responses.ndjson')
by_key={(r['caseId'],r['idx'],r['arm'],r['bodyHash']):r for r in repeat_calls}
comparison=[]
for old in original_calls:
    if old.get('raw') is None:continue
    key=(old['caseId'],old['idx'],old['arm'],old['bodyHash'])
    cur=by_key.get(key)
    comparison.append({'caseId':old['caseId'],'attempt':old['idx'],'arm':old['arm'],
                       'sameNativeInput':bool(cur and old['body']==cur['body']),
                       'sameCompletionText':bool(cur and old['raw']['choices'][0]['message']['content']==cur['raw']['choices'][0]['message']['content'])})
overlap=json.dumps(comparison,indent=2)+'\n'
if args.verify:assert (rep/'overlap.json').read_text()==overlap
else:(rep/'overlap.json').write_text(overlap)
resources=decision['combinedResourceAccounting']
scope=load(root/'supplemental29/results.json')
prior=load(root/'prior360.json')
safety=decision['recoveryConditions'];failed=[name for name,v in safety.items() if not v]
msg=['# Revision 20.1 release evaluation after a system interruption','',
  f"The original 420-request comparison stopped when the evaluation host slept. It completed {original['outcomes']}/{original['planned']} scheduled arm outcomes and remains ineligible. The separately preregistered full replication completed {repeat['completed']}/{repeat['planned']} outcomes. The combined recovery decision **{'passed' if decision['eligible'] else 'failed'}**. [Frozen recovery protocol](PROTOCOL.md) · [Machine-readable decision](decision.json)",'',
  '| Measure | Released 18.1 | Candidate 20.1 |','| --- | ---: | ---: |',
  f"| Full replication, exact actionable | {a['actionableExact']}/252 | {b['actionableExact']}/252 |",
  f"| Previously unentered subset, exact actionable | {A['actionableExact']}/246 | {B['actionableExact']}/246 |",
  f"| Previously unentered subset, exact controls | {A['controlsExact']}/166 | {B['controlsExact']}/166 |",
  f"| Full replication, wrong / emitted drafts | {a['wrongProposals']}/{a['proposed']} | {b['wrongProposals']}/{b['proposed']} |",
  f"| Previously unentered subset, wrong / emitted drafts | {A['wrong']}/{A['proposed']} | {B['wrong']}/{B['proposed']} |",'',
  f"On the 412 previously unentered requests the net gain in exact actionable edits was {untouched['netExactActionable']:+d}. The candidate lost {len(untouched['casewise']['lostExact'])} baseline-exact results and introduced {len(untouched['casewise']['newWrong'])} new or changed wrong proposals on that subset. The criterion required at least five more correct valid changes there and on the full replication. [Full 420 casewise report](../RESULTS.md) · [Subset case IDs](unexposed-ids.json)",'',
  ('Remaining failed conditions were '+', '.join(f'`{name}`' for name in failed)+'.' if failed else 'The full replication, prespecified subset and all three historical or controlled comparisons satisfied their conditions.'),'',
  f"Across both collections the resource ledger counts {resources['physicalReservations']} physical reservations and {resources['nativeRepliesReceived']} received native replies. The interrupted attempt remains unresolved; its token usage is unknown. Known usage totals were {resources['knownPromptTokens']:,} prompt tokens and {resources['knownCompletionTokens']:,} output tokens on the local machine. All model traffic used loopback. The seven original replies were never imported into the second collection. In a descriptive overlap check, {sum(r['sameNativeInput'] for r in comparison)}/{len(comparison)} had a new physical call on the same input, and {sum(r['sameCompletionText'] for r in comparison)}/{len(comparison)} returned the same completion text. [Retained observation hashes](../interrupted-primary/evidence.json) · [Overlap check](overlap.json) · [Temporary power assertions](power.json)",'',
  f"The separate 360-case historical replay found {prior['counts']['previous']['actionableExact']} exact actionable outcomes for 18.1, {prior['counts']['priorCandidate']['actionableExact']} for 20 and {prior['counts']['candidate']['actionableExact']} for 20.1. The 29-request room-API fixture had {scope['fixtureConditions']} conditions and produced {scope['counts']['previous']['wrong']}, {scope['counts']['priorCandidate']['wrong']} and {scope['counts']['candidate']['wrong']} incorrect drafts respectively. Historical and synthetic fixture outcomes do not add to the 420-model-sample denominator. [Archived comparison](../prior360.json) · [Controlled outcomes](../supplemental29/results.json)",'',
  'The corpus consists of 210 authored frames with two variants per frame. Results apply to these synthetic English workshop requests and the pinned quantized local model. The full replication overlaps the eight inputs previously entered, which is why the separate 412-input criterion was preregistered. These measurements establish neither hosted-model accuracy nor performance on natural user traffic. [Reproduction commands](../REPRODUCE.md)']
prices=load(root/'price-diagnosis.json')
c=prices['byArm']['candidate']
msg+=['', '## Observed failure mechanisms','',
      f"On {prices['validPricingCases']} valid price requests, the candidate produced {c.get('exact after native reply',0)+c.get('exact with no native reply',0)} exactly grounded proposals. On {c.get('miss, correct compact price, no citation slot',0)} misses the final native response held precisely the expected amount as its only compact edit and omitted the citation slot. A further {c.get('miss, correct compact price, additional slots',0)} held a matching single edit with other slots and {c.get('miss, correct compact price alongside other output',0)} held the expected price alongside other output. The presence of a correct number does not authorize a whole-workshop edit. [Post hoc case classification](../price-diagnosis.json)", '',
      'Two requests expressly excluded every other attendee from a private booking exception. The model-backed interpreter still proposed changing the global workshop fare to $31.40 and $41.70. Separately, one capacity request said the approved room limit was 55 and its prior bounds could be discarded. Another set 29 places and retired the old estimate. On both, the candidate asked again for a final capacity. These examples were recorded after freezing the source. [Requests, operations and source passages](../case-evidence.json)', '',
      'The separately implemented graders reproduced both the full and untouched-subset counts and casewise decisions from the raw typed outputs. [Independent 420 grade](../independent-420.json) · [Independent 412 grade](independent-412.json)']
content='\n'.join(msg)+'\n'
if args.verify:assert (rep/'RESULTS.md').read_text()==content
else:(rep/'RESULTS.md').write_text(content)
