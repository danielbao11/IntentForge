# Price grounding, revision 15

**Historical replay improved from 237/308 exact outcomes to 308/308. The independent live study has 0 completed requests out of 120 scheduled.** The replay measures how a new decoder handles recorded model replies. Fresh provider accuracy remains unknown. The candidate source is `12f70a93f8b8e749a096b9c1595281a0839f5916`. [Collection status](results/collection-status.json)

## Historical evidence

Both interpreters received recorded replies matched to their original input digests. An exact positive requires the requested operation and value. The comparison also checks the original study's citation criterion. On these 308 previously disclosed cases, v15 gained 71 exact outcomes, lost zero previously correct answers and had zero losses of previously correct, sourced answers. Both versions produced zero incorrect proposals. These materials were available during development. [Case-level replay](results/regression.json)

| Earlier study | Requests | Exact v14 | Exact v15 |
|---|---:|---:|---:|
| Fresh | 16 | 16 | 16 |
| Transfer | 12 | 12 | 12 |
| Generalization | 40 | 29 | 40 |
| Pricing | 60 | 60 | 60 |
| Pricing confirmation | 72 | 66 | 72 |
| Price expansion | 108 | 54 | 108 |

For example, the archived handout case `pc40` asks to use its posted ticket price and identifies the other document as a supplies invoice. V15 proposes 2,266 cents and quotes the handout. The $154 invoice contributes no operation. Both v14 and v15 pass this particular regression. The earlier expansion trial and raw responses remain available with their original results. [Original expansion report](../price-expansion/REPORT.md) · [Recorded outputs and references](results/regression.json)

## Independent live study

The preregistered sample includes 40 directly stated prices, 40 document-backed prices, 20 ambiguous requests and 20 unsupported requests. All 120 first-input messages matched the clean v14 release and the candidate byte for byte. **No physical model attempts were made.** The signed-in account check required to confirm Workers Free was unavailable at the recorded checkpoint. Live accuracy, latency, token usage and matched outcomes are unmeasured. Message equality verifies input comparability. The 48-case reserve is also unrun. [Preflight evidence](results/preflight.json) · [Frozen design](DESIGN.md) · [Reserve conditions](../price-grounding-reserve/DESIGN.md)

A separate local experiment completed 156 synthetic transformations using controlled replies. It directly tests deterministic handling of price substitutions and incorrect citations. Its cases and denominators are independent of this study. [Metamorphic results and limitations](../price-grounding-metamorphic/REPORT.md)

## Reproduction

From the repository root with Node 24 and dependencies installed, the first command checks the archived response replay against published outputs. The second prints case-level results. Neither command contacts a model.

```sh
npm run experiment
node eval/price-grounding/regression.mjs
```

To reproduce the first-input equality check, pass a clean checkout at `545fc5d00589b2274df43fc611458ff472d80e8d` to the following command. Omit the receipt argument until observations exist. A future live run requires a verified free account, current meter, a pre-dispatch reservation per attempt and a fresh account check before each batch. [Operator procedure](COLLECTION.md)

```sh
node eval/price-grounding/control.mjs "$clean_v14_checkout"
```
