# What failed in the original interpreter

The original study scored two responses to each of 28 synthetic requests. Its 15/56 measures the frozen `workshop-interpreter/2` under two different information conditions. The production implementation immediately before the follow-up used revision 8. A fresh comparison against that version is necessary to measure what the latest change contributed. [Original results](LANGUAGE-RESULTS-2026-12-06.md)

| Outcome on the original task | Trials |
| --- | ---: |
| Matched the requested outcome | 15 |
| Validator rejected the response | 25 |
| Unsupported action returned a proposal | 5 |
| Unsupported action returned a clarification | 4 |
| Requested proposal returned a clarification | 3 |
| Ambiguous request returned a proposal | 2 |
| Proposal contained additional changes | 1 |
| Proposal changed the right setting to the wrong value | 1 |
| **Total** | **56** |

Each trial appears in one row. The 25 validator failures consisted of 18 unexpected-field errors, four text-length errors and three dropdown-option errors. Every trial received a provider response. Rejected raw bodies were discarded under the original collection protocol, so the error classes are the most specific diagnosis supported for those 25 trials. [Original receipts and independent scoring](../results/language-audit-2026-12-06.json)

**The model had to author the entire data structure.** Revision 2 asked it to write the explanation, exact operation, arguments and source references in one pass. A malformed member could invalidate an otherwise plausible reading. Loosening validation would admit some of the unrelated changes that already passed it.

**Real quotations could support the wrong action.** On the title-only request for “Paper Systems,” the model also copied the brief's free-seat and form changes. In another trial, the request said eleven free seats and the proposed number was 19. Exact substring validation proved the text existed. It could not establish that the user requested every proposed edit or that the number matched its meaning. [Raw examples](../results/hosted-language-2026-12-06-extension.ndjson)

**The model substituted supported edits for outside requests.** “Collect credit-card payments” became a yes/no dropdown in the request-only condition. With the brief present it became three unrelated setting changes. Five unsupported actions yielded proposals and four prompted questions. Only one of the twelve unsupported trials matched its expected outcome. Review and explicit acceptance remained separate from interpretation. [Final collection](../results/hosted-language-2026-12-06-completion.ndjson)

**Some misses were reasonable abstentions.** In the request-only condition, “use the access allocation in the brief” and “set the cost to the revised estimate in the brief” omitted the source needed to resolve them. A clarification was reasonable, although the published full-task metric scored it as a miss. The fresh comparison supplies the same information to both production revisions and scores their outputs against the same expectations.
