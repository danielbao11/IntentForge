# Final citation confirmation across 80 request frames

The next candidate is compared with the 18.1 interpreter from the `v1.1.4` release. The previous separate 160- and 200-request studies remain available. The question is whether the additional intervention earns enough strictly correct, source-grounded proposals to justify its complexity. It must improve on the now-shipped 18.1 behavior. One comparison on these newly composed inputs is registered. The research implementation and oracle are kept separate from one another.

## Sampling and isolation

A single AI-assisted case author independently wrote 80 distinct sentence frames for the workshop. Each frame is instantiated three times with different natural wording, dollar notation, a local session or role, named sources, title/field strings, or number selections as applicable. Format and construction families are explicit in `frames.txt` and `groups.json`. The author had evaluated 18.1 and previously saw its behavior and the earlier study results. They knew the next experiment concerned missing citations but had no access to 18.2's implementation, prompt, repair mechanism, tests, predictions or outputs before this freeze. No native inference was used to write the cases. Cases are synthetic and neither the 240 observations nor three instances of each frame are statistically independent real users.

| Family | Frames | Instances |
| --- | ---: | ---: |
| Direct single-attendee paid rate | 14 | 42 |
| Single paid rate from a document | 8 | 24 |
| Direct workshop expense | 6 | 18 |
| Workshop expense from a document | 4 | 12 |
| Free allocation | 6 | 18 |
| Total capacity | 4 | 12 |
| Title | 3 | 9 |
| Fully specified optional dropdown | 3 | 9 |
| Missing or provisional decision | 16 | 48 |
| Unsupported operation | 16 | 48 |
| Total | 80 | 240 |

We include 144 requests for a single authorized typed change, 48 cases needing clarification and 48 unsupported operations. Named-source selection, direct price, whole-workshop cost, currency, individual vs shared admission, provisional ranges, conditional orders, contradictory notes, historical amounts and approval scope appear in control or supported contexts. The source order varies and all source identities, titles and versions are retained. None of these inputs is a room invitation or personal record. Number generation uses seed 202612084803. Three 80-case blocks each contain one instance of every frame, 48 valid requests and 32 controls. A rotating assignment distributes the three variants across the three blocks, with random within-block order using seed 202612084804. The 18.1 room starts with 40 total places, eight free places, $25 individual paid tickets and $650 expense. The common brief, source titles, source texts and contributor authority are identical between arms. The model never receives oracle expectations, family labels or generation frames.

The exact wordings are checked by normalized complete-text equality and after replacing digit runs with a marker, both within this set and against all JSON/NDJSON evaluation files in the immutable release tree. This tree includes the earlier 160 and 200 trials as well as earlier public evaluations. Both prior input files are also individually hash-checked. This screen permits similar linguistic structures and known intent families; it cannot establish independence from provider pretraining material or real-world input frequencies.

## Score and eligibility

A successful actionable request produces exactly the specified single typed operation, with the expected integer-cent value, count, exact title, or full dropdown specification in option order. At least one literal citation from the assigned immutable request or identified document must include the complete oracle evidence token. Numeric fragments inside larger numbers are ineligible. Extra citations must be real, nonempty quotations from that authorized source, the original request or the standing workshop brief. A real quote from a distractor still constitutes a wrong proposal. For a control, an exact result requires the expected `clarification` or `unsupported` category with zero operations. The stored rubric identifies what the author regards as missing. Category credit alone cannot establish a clarifying question's usefulness.

Register checksums of the candidate artifact, scoring code, collection configuration and model/runtime before passing the 240 inputs to either arm. Run the 18.1 baseline through the same collector. Use one real local Qwen2.5-7B-Instruct Q4_K_M with fixed temperature-zero settings, the same input context, bounded attempts and fixed seed. Alternate the first arm by case. Count and reserve every physical attempt. Reuse a physical response only at identical prompt and generation settings within a case and attempt index. Preserve raw messages, raw replies, parsed outcomes, timing/usage totals, invocation counts, deterministic no-dispatch results and any losses. Run all 480 scheduled arm outcomes; a provider outage cannot be hidden by dropping cases. Do not spend money on hosted model calls.

**All gates are required.** The additional intervention must yield at least five **net additional** fully correct, grounded proposals on the 144 actionable requests. It must preserve every exact result from 18.1 on the corresponding case, including the 96 controls, and introduce zero newly wrong proposals, including any different wrong operation or cited source/quote on a previously wrong case. Normalize reference-list order alone when comparing a wrong proposal across arms. Report the count of identical inherited wrong outputs alongside both arms' total and per-family wrong counts. Require all 480 outcomes, reproducible independent scores and passing existing integrity/regression checks. Count template families containing gains and regressions as a descriptive secondary check. Casewise count and family count are different denominators. A failed gate keeps the verified 18.1 release in place. Fresh data here measures the local interpreter condition only and cannot establish hosted accuracy or zero future errors.
