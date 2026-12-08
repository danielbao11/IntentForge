# Corrective interpreter replay

Revision 21 missed the preregistered promotion criterion on 480 synthetic requests. Revision 21.1 addresses defects identified after those results became available. The original results and decision are in [the 480-case study](../interpreter-resolution-480/RESULTS.md). These retrospective figures measure how the changes handle known cases. Their accuracy on unseen requests remains unmeasured.

| Interpreter | Exact valid requests | Wrong proposals | All exact outcomes |
| --- | ---: | ---: | ---: |
| Shipped 18.1 | 20/288 | 16/480 | 75/480 |
| Original study candidate 21 | 23/288 | 10/480 | 89/480 |
| Post-study correction 21.1 | 27/288 | 0/480 | 106/480 |

The corrections restore two signed capacity decisions, preserve two supplied dropdown keys, decline three unsettled capacities and block five operations directed at a private booking, an external title or historical registration data. Within this set, 261 valid requests still failed to produce an exact draft. Clarification and refusal are counted separately by the original rubric.

## Reproduce from the research checkout

Run from the repository root with Node 24 and Python 3.10 or later. The operation reads only checked-in inputs and native responses.

```sh
python3 -B eval/interpreter-remediation-21-1/check.py
```

The replay verifies the original study artifact digests, exercises three explicit interpreter revisions and fails if either historical arm differs from the recorded output, response code or physical response IDs. Every recorded response must match the original case, attempt ordinal, model, settings and serialized request body. The independent 480-case scorer checks each result against the approved operation and its literal original source passage. Results from this run must equal both bundled files byte for byte. Use `--output EMPTY_DIRECTORY` to save a separate copy. No credentials, model, network, or Cloudflare account are required.

[Casewise outcomes](casewise.ndjson) contain the actual 21.1 output with citations, outcomes for both older arms and physical receipt IDs for each revision. [Summary](summary.json) identifies all gained, lost and wrong cases. [Earlier regression checks](previous-checks.json) cover 1,680 previously disclosed requests, 732 earlier archived requests, controlled comparisons and local software checks. The strict 292-case comparison retained all 292 historical outputs against revision 21 and 278 against shipped 18.1. The 14 differences already existed in revision 21.
