# Can a quoted price survive changes to its supporting evidence?

**Revision 15 passed 156/156 generated transformations. The released v14 interpreter passed 154/156.** Both gains came from one sentence pattern tested with two different prices. The provider was a deterministic fixture throughout. This experiment measures what the application does with a proposed price and citation. [Frozen design](DESIGN.md) · [Case manifest](manifest.json)

| Predeclared criterion | Cases | v14 passed | v15 passed |
|---|---:|---:|---:|
| One exact price with an exact source quotation | 72 | 70 | 72 |
| Refuse an incorrect model indication or recover the correct price and source | 48 | 48 | 48 |
| Explicitly decline an unjustified price edit | 36 | 36 | 36 |
| All | 156 | 154 | 156 |

Each version assessed all 156 cases and produced one valid output per case. Both returned explicit non-proposals for all 84 negative controls, including 12 identical amounts attributed to the wrong document. Neither made an incorrect proposal. Neither recovered a price from a deliberately incorrect reply. A clean v14 checkout and the v14 control in the v15 build produced byte-identical results. An independent Python grader checked the full output, exact cents, quote containment, source, family totals and paired changes. [Full outputs](results/measured.json) · [Independent audit](results/audit.json)

## What changed

- **A price that v14 withheld.** For “Charge $39.80 when someone books a paid workshop seat,” v14 recognized the quoted amount and still asked whether it was the final price. V15 proposed 3,980 cents and quoted the request. Replacing $39.80 with $42.35 reproduced the same v14 failure and the same v15 improvement. IDs `pm08-direct` and `pm08-substitute-cents`. [Case-level outputs](results/measured.json)
- **A named source that changes the answer.** The Tern notice states $15.16. The Elm notice states $18.61. Both interpreters proposed 1,516 cents when the contributor named Tern, even after the documents exchanged positions. Naming Elm produced 1,861 cents with an Elm quotation. Both declined when the test provider cited Elm for a Tern request, including when both notices printed $15.16. See group 1. [Inputs, selectors and expected results](manifest.json)
- **What a passing refusal means.** For a gift voucher restricted to returning attendees, both decoders clarified whether to change the future ticket rate. That preserves the ticket configuration and earns the preregistered no-edit point. The rubric does not grade the quality of that question or the ability to configure vouchers. See `pm01-conditional-gift`. [Full answers](results/measured.json)

Each paired check requires the correct quoted amount and source on both sides. V14 passed 11/12 cent substitutions, 12/12 document reorderings, 12/12 changed referents and 12/12 changed distractors. V15 passed 12/12 in each group. These pairs reuse cases from the table and add no independent samples.

## Limits and reproduction

There are 12 distinct direct phrasings and 13 transformations per configuration. Templates, output shapes and English wording constrain coverage. Both versions received the same controlled initial input and response for every case. No paid or free model was queried, and no provider latency or usage was measured. Fresh performance on uncontrolled provider replies requires the separate live study. [Live-study status](../price-grounding/REPORT.md)

Manifest commit `220a2fb`. Candidate source `12f70a93f8b8e749a096b9c1595281a0839f5916`. Control source `545fc5d00589b2274df43fc611458ff472d80e8d`. Node 24.22.1, Python 3.14.7, seed 2026120729. The following commands reproduce the evidence locally from the repository root.

```sh
python3 eval/price-grounding-metamorphic/freeze.py --verify
node eval/price-grounding-metamorphic/run.mjs > /tmp/intentforge-price-transformations.json
python3 -B eval/price-grounding-metamorphic/audit.py /tmp/intentforge-price-transformations.json
cmp /tmp/intentforge-price-transformations.json eval/price-grounding-metamorphic/results/measured.json
```

Pass `--control-checkout "$clean_v14_checkout"` to the Node command to invoke the historical release as the control. The normal `npm run experiment` reproduction also checks the complete result against the published measurement.
