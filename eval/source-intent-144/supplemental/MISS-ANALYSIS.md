# Why revision 23 missed valid requests

Revision 23 produced the exact edit and citation on **7 of 96** supported requests. The 89 remaining cases below cover the entire missed set in the sealed 144-request experiment. Each case includes its expected operation, original request, final runtime disposition and reason, and the native responses with resolved citations. The JSON also preserves every attempt when a case had more than one.

| What the last native answer contained | Cases |
| --- | ---: |
| Correct target and value, authorized source quoted with the expected literal | 13 |
| Correct target and value, no evidence reference | 30 |
| Correct target and value, authorized source absent | 6 |
| Correct target and value, authorized source quoted without the required literal | 2 |
| Target present, value missing, different or unrecognized by the diagnostic | 15 |
| No edit recognized for the expected target | 11 |
| Clarification question | 12 |
| **All valid misses** | **89** |

For the 51 replies with a matching field and value, a reviewer can inspect the difference between recovering a number and authorizing a change. An answer citing the correct passage can still omit a condition or misunderstand what the contributor authorized. The 13 grounded native tuples span five expense, three price, three title and two capacity requests. The most common recorded runtime reasons across all 89 misses were an incomplete target/value/passage tuple (33), a demand for a complete copied text value (10), and uncertainty about which value or document to use (7).

- In `intake-543ca6d1e`, the contributor identified Transit key signoff as the controlling source for the workshop budget. The model returned the right expense in cents and the right passage. The runtime required the literal wording, and the stored reason records the copy check that failed.
- In `intake-07d337afa`, the contributor pointed to Repair queue ruling and mentioned separate repair appointments. The model returned 3,569 cents with the passage containing “35 dollars and 69 cents”. The runtime asked whether that amount applied to every new paid registration. A correct value alone could not answer that scope question.

The diagnostic only recognizes declared compact tuples, full operation objects and unambiguous unit conversions. It checks complete fields, their values and source terms using the frozen study rubric. A wrong, incomplete or unrecognized value is counted together. Each record includes the native output for inspection. The recorded runtime reason explains the public outcome. The taxonomy describes the final native content; it cannot establish the model's internal reasoning.

The original release decision and measured runtime remain frozen. To reproduce the supplemental analysis from the repository root, where this directory is `eval/source-intent-144/supplemental`, run:

```sh
python3 -B eval/source-intent-144/supplemental/check-diagnostic.py eval/interpreter-resolution-300/grade.py
python3 -B eval/source-intent-144/supplemental/valid-misses.py eval/source-intent-144 --rubric eval/interpreter-resolution-300/grade.py --output /tmp/intentforge-144-misses.json
cmp /tmp/intentforge-144-misses.json eval/source-intent-144/supplemental/valid-misses.json
```

[Inspect all 89 cases](valid-misses.json)
