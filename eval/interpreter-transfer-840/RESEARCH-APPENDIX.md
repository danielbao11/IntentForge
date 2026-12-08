# IntentForge interpreter research appendix

Research branch | Withheld 22.2 candidate | Synthetic workshop evaluation

## Grounded draft comparison

Of 504 supported requests, interpreter 18.1 drafted the intended edit with the correct source on 36. Revision 22.2 did so on 36. It gained 1 valid edit and lost 1 previously exact response. It introduced 0 new or changed wrong proposals and drafted edits on 4 of 336 requests that required a question or an unsupported response.

| Outcome | 18.1 | 22.2 |
| --- | --- | --- |
| Exact actionable draft / 504 | 36 | 36 |
| Exact ticket-price draft / 153 | 7 | 7 |
| Any exact outcome / 840 | 133 | 143 |
| Incorrect proposals / 840 | 9 | 5 |
| Proposals on protected controls / 336 | 8 | 4 |

The candidate was withheld. The production release remains v1.1.4 with interpreter 18.1. The unmet release conditions were at least three frames with valid gains, at least three underlying situations with valid gains, five more exact actionable edits, all previously exact outcomes retained, zero edits on protected controls.

The comparison contains 140 authored situations expressed in three source conditions. Each situation contributed six related requests, producing 420 paired frames and 840 cases. These observations are correlated. The valid gains span 1 paired frame and 1 authored situation.

[Decision and casewise evidence](https://github.com/danielbao11/IntentForge/blob/f09fb3a0c747cbcb76863aa73c3821783caa4a3e/eval/interpreter-transfer-840/RESULTS.md) · [Both independent counts](https://github.com/danielbao11/IntentForge/blob/f09fb3a0c747cbcb76863aa73c3821783caa4a3e/eval/interpreter-transfer-840/independent-840.json)

First newly recovered valid draft (workshop840-602). “Check the receipt-envelope account in Ember facilitator’s record before changing what a registration costs.” The baseline grade was no proposal and the 22.2 grade was exact.

First previously exact outcome lost (workshop840-456). “Refer to the chalkboard correction filed in Denim service record for the requested price change.” The baseline grade was exact and the 22.2 grade was no proposal.

[Read both proposed edits, sources and the independent answer](https://github.com/danielbao11/IntentForge/blob/f09fb3a0c747cbcb76863aa73c3821783caa4a3e/eval/interpreter-transfer-840/case-evidence.json)

## Failures, limits and reproduction

All 1,680 arm observations completed in 1,164.3 seconds. The collector recorded 837 physical local-model reservations, 824 identical-input reuses, and 19 outcomes requiring no model dispatch. Local model results do not establish hosted accuracy or user adoption.

The pinned local Qwen2.5-7B-Instruct run recorded 471,687 prompt tokens and 20,284 completion tokens. The median physical call took 1,301.6 milliseconds. Replaying those saved responses consumes no inference quota.

The $74.61 price case illustrates a remaining failure. The source erased yesterday’s chalkboard price, then set a standing replacement. The candidate treated the new price as time-limited. Another request applied to one returning visitor, but both interpreters treated its $35.65 price as the price for every buyer.

468/504 actionable requests still lacked the exact operation and an authorized literal source. The candidate retained 5 identical earlier wrong proposals. The engine checks each proposed operation against accepted workshop rules and current records. Actual authorization is a separate human action.

During development, revision 22.2 recovered all four previously lost capacities and removed 34 incorrect drafts on the already disclosed 720-request comparison. It returned 65/432 exact valid edits there, with no proposals on 183 protected controls. The 840 new examples are scored separately.

```sh
npm ci
npm run replay
node eval/interpreter-transfer-840/replay.mjs
python3 -B eval/interpreter-transfer-840/grade.py --verify
python3 -B eval/interpreter-transfer-840/report.py --verify
```

[Input and source locks](https://github.com/danielbao11/IntentForge/blob/f09fb3a0c747cbcb76863aa73c3821783caa4a3e/eval/interpreter-transfer-840/identity.json) · [Reproduction details](https://github.com/danielbao11/IntentForge/blob/f09fb3a0c747cbcb76863aa73c3821783caa4a3e/eval/interpreter-transfer-840/REPRODUCE.md) · [Prior blind 720 comparison](https://github.com/danielbao11/IntentForge/blob/f09fb3a0c747cbcb76863aa73c3821783caa4a3e/eval/interpreter-transfer-720/RESULTS.md) · [Disclosed 22.2 correction](https://github.com/danielbao11/IntentForge/blob/f09fb3a0c747cbcb76863aa73c3821783caa4a3e/eval/interpreter-remediation-22-2/README.md)
