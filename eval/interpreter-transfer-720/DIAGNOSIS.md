# Why valid requests still missed

The candidate missed 378 of the 432 valid edits. Each requested a supported change. An exact result required both the intended operation and a citation to the authorized source. All counts below describe the preserved local run. The two-arm release score is available separately. [Registered result](RESULTS.md)

| Final candidate response on a missed valid request | Cases |
| --- | ---: |
| invalid model output | 241 |
| clarification | 85 |
| money clarification | 21 |
| capacity decision pending | 13 |
| proposal | 8 |
| field identity mismatch | 4 |
| decision scope mismatch | 3 |
| unsupported | 3 |

Among the 122 missed ticket prices, the final recorded reply contained the following combinations. A matching amount can be a valid price for a different ticket, time or source. Every case links the result to its original request and physical reply identifier. [Case ledger](misses.json) · [Raw replies](physical-responses.ndjson)

| Observation on a missed ticket price | Cases |
| --- | ---: |
| No matching compact ticket price | 58 |
| Matching price without a citation | 25 |
| Matching price citing a different source | 17 |
| Matching price citing an authorized passage containing its literal | 16 |
| Matching price alongside other output | 4 |
| Matching price citing another passage in the authorized source | 2 |

The price matcher compares the target and exact amount, using the same rules as the earlier pricing studies. It distinguishes a missing passage pointer from a different source or a different passage. These observations describe the stored outputs. They cannot establish the model’s internal reasoning. A contributor may instead enter the known field and value and choose the intended passage in the structured editor. [Matched price diagnostic](price-diagnosis.json) · [Reproduce the full breakdown](inspect-misses.py) · [Separate human-selection audit](../structured-recovery-314)

## What a contributor could recover

With the correct field, value and quotation supplied explicitly, the reviewed editor saved 378/378 pending edits with the exact passage and source version. The previous generic editor also saved 378/378 supplied operations. It offered no equivalent passage selector. This follow-up reopened SQLite in each of 878 runs and checked the original $25 quote and experience answer. The price-specific picker offered the whole expected money phrase on 103/122 price requests. [Separate structured recovery audit and limitations](../structured-recovery-378)

The four lost valid responses involved accepted capacity decisions. By source arrangement, candidate exactness on supported requests was 17/144 when the update was in the request, 3/144 when it relied on a named document, and 34/144 when the case included competing context. The same underlying decision could succeed in one arrangement and fail in another. [Paired source-form observations](source-diagnosis.json)

Median physical model latency was 1,392.8 ms on this machine. Local recording or media inspection overlapped 116 of the 718 physical requests. This figure describes the observed run. [Timing intervals and counts](timing-overlap.json)

For the 16 correct numeric nominations with a matching passage, a separate replay replaced the internal key and integer-cent value with the expected verbatim USD phrase and the same passage identifier. It recovered **0/16** proposals. Fifteen responses still requested clarification and one classified the operation as unsupported. Changing the output format alone could not establish that the cited price applied to all future paid registrations. This replay supplied the correct literal from the oracle. It used no model calls and contributes no fresh cases. [Counterfactual inputs and outcome reasons](literal-counterfactual.json) · [Executable replay](literal-counterfactual.mjs)
