# Why the reviewed interpreter missed 321 actionable requests

The local 21.2 candidate made the exact, source-backed edit on 39 of 360 actionable workshop requests. Among the other 321, validation returned no usable response on 240, the application asked for clarification on 73, it classified five as unsupported, and it produced an incorrect pending proposal on three. These are the observable outcomes for the sealed 600-request comparison. The other 240 requests in that comparison were controls. [Study results](../RESULTS.md) · [Counts](summary.json) · [360 case traces, sorted by ID](cases.json)

| Actionable requests | Eligible | Exact | Failed validation | Asked | Unsupported | Incorrect proposal |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ticket price from request | 91 | 8 | 52 | 27 | 4 | 0 |
| Ticket price from named document | 44 | 9 | 18 | 16 | 1 | 0 |
| Entire workshop expense | 63 | 0 | 53 | 10 | 0 | 0 |
| Capacity | 60 | 8 | 41 | 11 | 0 | 0 |
| Free-place allocation | 31 | 1 | 30 | 0 | 0 | 0 |
| Optional dropdown | 39 | 1 | 29 | 7 | 0 | 2 |
| Workshop title | 32 | 12 | 17 | 2 | 0 | 1 |

## What happened to the 135 valid prices

There were 17 exact results, including ten that required no model reply. Of the remaining 118, **76 model replies contained the correct price target and cent amount**. On **54** of those cases the matching price tuple omitted its citation slot. In 50 of the 54 it was the only edit. In the other four, additional edits would still need to be adjudicated even if a citation could be recovered. For example, the model selected 2,824 cents for case 003 and provided no passage. In case 358, an uncited correct price appeared beside a second price edit.

| Final native reply on missed prices | Cases |
| --- | ---: |
| One correct price with no citation slot | 50 |
| One correct price pointing to the wrong source | 10 |
| One correct price pointing to the right source but a passage without the literal | 3 |
| One correct price pointing to an authorized passage containing the full literal | 8 |
| Correct price plus another edit, with missing citation (4) or wrong source (1) | 5 |
| Explicit incorrect amount on the price target | 34 |
| Other targets only | 3 |
| Native clarification | 4 |
| Native refusal as out of scope | 1 |
| **Total missed prices** | **118** |

Of the 34 incorrect price nominations, 25 repeated the existing $25 rate. Case 002's signed workshop minute supplies $41.06; the reply instead selected the stored $25 and referenced the shared brief. Case 130 returned the correct number against the amount already quoted to registrants, a different setting. In case 266 the model asked for an exact price despite the named source explicitly approving $59.96. Case 079 returned an outside-scope response to an ordinary, authorized ticket rate. All 118 missed price cases have a native reply in this run.

A present reference still needs inspection. In case 011 the model selected the correct $45.33 but pointed to the shared brief's $25 sentence. In case 115 its reference pointed into the requested source while missing the authorized price literal. In eight cases, the selected amount and its cited source passage both matched the oracle at the lexical level. Three of those failed the requirement to copy a complete textual value, including case 100, where the model returned 2,830 cents while the source said “28 dollars and 30 cents.” The other five produced a scope or intent clarification, including case 355 even though the cited instruction explicitly set the standard $39.97 booking price. A correct numeric nomination alone establishes neither the intended ticket unit nor whether a team has authorized a general price revision.

## What happened beyond prices

Across all 240 invalid responses to valid requests, the validator reported the requirement for a target, copied value and passage ID 172 times. The next most common reasons were the requirement to copy complete text (32), a response containing extra or missing top-level fields (12), missing dropdown label/choice evidence (9), an invalid passage choice (8), absence of the proposed value in the selected passage (6), and a malformed optional dropdown (1). These messages identify the first observed rejection. More than one defect can exist in the same reply.

- In case 005 the native capacity tuple correctly selected 43 but supplied no passage. In case 047 it selected the standing expense of $650 instead of the approved $662.49 and also omitted the passage.
- In case 188 the signed source said the inspection had passed and the final maximum was 48. The model selected capacity 48 and cited the authorized sentence. The candidate's decision-scope check still asked what capacity had been approved. In case 392, even the instruction to use 48 with a signed permit elicited a clarification before any model dispatch. The baseline got both cases right.
- In case 169 the proposed dropdown kept the expected label and three ordered options but changed the requested stored field ID from `sheet` to `sheet-size`. In case 363 the proposal appended the venue to the approved workshop title. Both are recorded as incorrect proposals, even though the text partly matched.

## Check the diagnosis offline

From this directory in the public study tree, run the following command with Python 3.10 or later.

```sh
python3 diagnose.py --verify
```

For a separate copy, pass `--study /path/to/eval/interpreter-confirmation-600`. The program verifies the study identity, oracle, prior price analysis, independent grade, primary scores, both ledgers and each physical prompt-body hash. It pairs each reviewed outcome with its original raw reply or an explicit zero-dispatch record. It preserves the previous price matcher's definition, then checks the actual citation slot, the supplied passage map, exact original source and whole authorized literal. Grouped counts reflect one observation per valid case. [Prior pricing classification](../price-diagnosis.json) · [Frozen oracle](../expected.json) · [Original physical responses](../physical-responses.ndjson)

This is a post hoc diagnosis of a synthetic, local-model experiment. The case traces describe the final model reply and the visible processing outcome. They do not identify an internal model cause, measure a real-user success rate, or show that automatically repairing a missing reference is safe. No new model calls, gold edits, candidate changes or deployments were made for this analysis.
