# Why interpreter 19 was withheld

Both interpreters produced an exact proposal on 2 of 80 direct ticket-price requests. On 43 of the 78 direct-price misses, the final native reply contained a single compact price tuple with exactly the requested cents and no citation slot. Another 10 contained a matching price and additional output, four included other tuple slots, and 21 lacked a matching price in that compact form. No newly exact pricing case emerged from the bounded directive parser. A model recognizing an amount still leaves the system to identify who authorized it, what the price applies to and which source supports it. [Price classification by case and arm](failure-analysis.json)

Candidate 19 prevented the one wrong endpoint proposal on the 24 unresolved-range cases. It also blocked three previously correct, final capacity decisions. Cases 059 and 232 explicitly selected a named signed document and said that its preliminary range was obsolete. The documents gave final capacities of 37 and 45. Case 060 explicitly retired 44–54 and settled on 47. In all three cases the candidate returned `capacity_decision_pending`. The range detector recognized uncertainty vocabulary and failed to recognize the evidence that resolved the uncertainty. [Exact requests, documents and before-and-after outputs](failure-analysis.json)

Two incorrect optional-dropdown proposals also persisted identically in both arms. The independent scorer reproduced the 15 → 12 valid edits, all three lost cases, eight control gains and zero newly wrong proposals. The results disqualify candidate 19 under the published release criteria. [Independent score](independent-300.json) · [Experimental results](RESULTS.md)

Run these commands from this directory to reproduce the descriptive counts and independently recompute the release grade. All inputs, model replies and expected outcomes are already present.

```sh
python3 -B failure-analysis.py --verify
python3 -B independent-score.py . outcomes.ndjson --output /tmp/intentforge-independent-300.json
cmp independent-300.json /tmp/intentforge-independent-300.json
```
