# Post-hoc workshop scope check

This is a retrospective repair of known failures. The original 300-request experiment used 300 distinct synthetic cases and produced 900 scheduled observations. Its candidate 23.2 returned 12 exact drafts for 180 valid requests and proposed five edits on protected controls. The release gate withheld that candidate.

| Retrospective comparison | Previously wrong protected controls now exact | Prior exact answers lost across 5,736 cases | Newly wrong or changed wrong proposals |
| --- | ---: | ---: | ---: |
| 23.3 versus 23.2 | 5 | 1 | 0 |
| 23.3.1 versus 23.2 | 5 | 0 | 0 |
| 23.3.1 versus 23.3 | 0 | 0 | 0 |

The first repair mistook “The doors still open at five” for an unresolved naming decision. It asked for clarification when the contributor had explicitly requested the public workshop name “Type at 6”. The second repair restored the cited rename. This was its sole exact gain over 23.3 across 5,736 cases. [All three outputs and the original request](second-vs-first.json) · [Original 23.3 result](original-23-3.json)

On the 300 previously disclosed cases, both repairs kept 12/180 valid edits exactly right. Both matched the required clarification or unsupported response on all five protected cases that 23.2 had mishandled. Across the 5,004 modern cases, 23.3.1 produced 491 exact drafts for 3,016 valid requests and zero proposals on the 1,012 designated protected controls. These are historical outcomes on synthetic inputs. [23.3 vs 23.2](first-vs-23-2.json) · [23.3.1 vs 23.2](second-vs-23-2.json)

From the research checkout, run `python3 -B eval/interpreter-followup-23-3/verify.py` with Node 24 and Git available. The verifier recreates all three pairwise comparisons from the frozen source commits, checks the original first comparison byte for byte, and replays the specific rename through all three runtimes. The separately authored 64-case scope challenge has its own evidence package. [Scope challenge](../workshop-scope-probe/)

The comparison replays 23.2, 23.3 and 23.3.1 against the immutable original model responses, inputs and expected operations. Every native reply must match the historical case, physical attempt number and complete serialized model body. The two archived graders must independently agree. For each of the five original wrong proposals, the results retain the expected action, both outputs, exact grades, decision codes and physical response references. A safe abstention and an exact answer are separate outcomes.

The denominator is 5,736 disclosed cases. The 5,004 modern cases include the original 300. Their comparator ledger must match every byte of the earlier 23.2 retrospective ledgers plus the original 300 complete outputs, codes and physical reply IDs. The 732 price and citation cases retain their own grading rules and original 23.2 aggregate checks. The comparison reads no undisclosed cases and needs no model credentials.

The application continues to use its separately released interpreter. A historical check on cases seen during development cannot establish generalization to new requests.
