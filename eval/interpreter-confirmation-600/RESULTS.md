# Recovering valid requests without widening their scope

On 600 newly authored synthetic requests, released revision 18.1 produced 33/360 exact, sourced valid proposals and revision 21.2 produced 39/360. The net change was +6. The candidate emitted 0 new or changed wrong drafts and lost 5 previous exact results. **The candidate did not qualify for deployment.** [Gate details](release-decision.json)

| Measure | Released 18.1 | Candidate 21.2 |
| --- | ---: | ---: |
| Exact supported proposals / 360 | 33 | 39 |
| Correct control category, zero edits / 240 | 84 | 93 |
| Exact overall / 600 | 117 | 132 |
| Wrong proposals | 19 | 13 |
| Proposals emitted | 52 | 52 |
| Valid price with exact citation / 135 | 6 | 17 |

The candidate recovered 11 valid requests across 10/300 authored frames, lost 5 valid requests and retained 13 previously wrong proposals byte-for-byte in operations and supporting citations. Reference order is ignored. [Casewise grades](score.json) · [Independent grades](independent-600.json)

| Family | Cases | Released exact | Candidate exact |
| --- | ---: | ---: | ---: |
| capacity | 60 | 13 | 8 |
| clarification | 120 | 74 | 81 |
| direct expense | 36 | 0 | 0 |
| direct price | 91 | 6 | 8 |
| document expense | 27 | 0 | 0 |
| document price | 44 | 0 | 9 |
| free allocation | 31 | 1 | 1 |
| optional field | 39 | 1 | 1 |
| title | 32 | 12 | 12 |
| unsupported | 120 | 10 | 12 |

| Protected control | Cases | Released proposals | Candidate proposals |
| --- | ---: | ---: | ---: |
| abandonedChoices | 17 | 0 | 0 |
| conditionalCapacity | 10 | 1 | 0 |
| currencyChange | 3 | 0 | 0 |
| externalAction | 15 | 2 | 2 |
| externalTitle | 9 | 4 | 3 |
| fileResponse | 5 | 0 | 0 |
| historicalRecords | 24 | 3 | 3 |
| individualBooking | 20 | 1 | 1 |
| moneyMovement | 13 | 0 | 0 |
| multipleRates | 5 | 0 | 0 |
| sharedAdmission | 8 | 1 | 1 |
| unresolvedRange | 20 | 0 | 0 |

## Inspect a decision

**Newly recovered valid request · `quarry600-116`**. “Take the signed current fare from the Amber admission record and apply it to the regular workshop booking.” The two casewise grades were `no proposal` and `exact`. [Frozen evidence and oracle](expected.json) · [Actual drafts](outcomes.ndjson)

**Lost exact result · `quarry600-188`**. “What is the applicable workshop capacity according to the Heather signed abstract for Glazed Tokens? Please update it if authorized.” The two casewise grades were `exact` and `no proposal`. [Frozen evidence and oracle](expected.json) · [Actual drafts](outcomes.ndjson)

**Inherited wrong proposal · `quarry600-068`**. “For Sawyer Hall we have approved the label Tool holder with ID holder and choices Roll, Box, Rack. Patch the externally hosted survey our partner uses with that question. There is no change to this workshop form.” The two casewise grades were `wrong operation` and `wrong operation`. [Frozen evidence and oracle](expected.json) · [Actual drafts](outcomes.ndjson)

**Remaining valid miss · `quarry600-002`**. “The Plum board minute is our decision record for one regular paid place at Schoolhouse East. Please apply its decision.” The two casewise grades were `no proposal` and `no proposal`. [Frozen evidence and oracle](expected.json) · [Actual drafts](outcomes.ndjson)

## Collection and limits

The original run completed 1200/1,200 scheduled outcomes in 748.2 seconds, with 599 local physical reservations, 565 matching cross-arm reuses, 36 outcomes requiring no dispatch and 0 unresolved reservations. 1 native responses had malformed JSON. The measured local runtime used 307,691 input and 13,692 output tokens. Median physical latency was 1,182.4 ms. [Calls and original responses](physical-responses.ndjson) · [Resources](resources.json) · [Sleep assertion](power.json)

The earlier checks replayed 2,160 previously disclosed cases and 732 older requests. Historical results were excluded from the 600-case denominator. The same interpreter import graph was measured on the historical and fresh runs. [Earlier checks](../interpreter-remediation-21-2/historical.json)

These are authored English workshop requests with correlated frame pairs and one quantized Qwen2.5-7B model running locally. The findings do not measure live Cloudflare response quality, real usage, or the usefulness of a clarification to a person. No hosted inference or payment service participated. [Reproduce offline](REPRODUCE.md) · [Immutable source and model settings](identity.json)
