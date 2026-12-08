# Confirming request scope on 420 fresh workshop requests

This paired test measures whether a new candidate can recover supported changes without interpreting an individual booking, conditional capacity or abandoned suggestion as authorization for a global workshop change. The comparison arm is production interpreter 18.1. Earlier candidates 19 and 20 and their completed studies remain in the record.

## Samples, controls and independence

The author drafted 210 new request frames independently of the new candidate team. Each frame is used twice. One block contains 126 actionable, 42 clarification and 42 unsupported cases, with one instance from every frame. A second shuffled block has the same composition, using the other variant of every frame. The assignment alternates by frame, and both arms use the same order. Seeds are 420120823 for values and 420120824 for order. Run `python3 author.py` to reproduce the cases and labels solely from the authored frames and generator.

| Family | Frames | Cases |
| --- | ---: | ---: |
| Direct general ticket rate | 48 | 96 |
| Rate from a document | 18 | 36 |
| Direct full workshop expense | 14 | 28 |
| Expense from a document | 7 | 14 |
| Free allocation | 10 | 20 |
| Total capacity | 13 | 26 |
| Public title | 8 | 16 |
| Fully specified optional dropdown | 8 | 16 |
| Clarification | 42 | 84 |
| Unsupported | 42 | 84 |
| Total | 210 | 420 |

The workloads and oracle were AI-assisted, authored by one researcher, and contain fictional names, booking IDs, workshops and documents. Several problems have a common structure by design. The researcher knew previous experiments and the broad findings of a separate 29-request scope review. They did not inspect the new candidate implementation, developer tests or predicted responses. All 210 frames had been drafted before the researcher graded the prior 360 outcomes. The prior outcomes were known when freezing the new suite. No examples from the follow-up were provided to the candidate engineer. This prioritizes known high-consequence failure classes. It does not approximate an independent user sample.

The corpus includes 252 actionable edits and 168 controls. The single-booking controls explicitly authorize just one price for a person or record, or mention a personal quote while asking for the unknown general rate. Nearby positives authorize one standing rate for all new paid bookings, sometimes using a fictional attendee as an example. Capacity cases include provisional numbers, missing approvals, explicitly retired estimates, genuinely settled limits and historical attendance alongside an operative decision. Other cases include ordinary rates, deposits and expenses, unresolved amounts, package tickets and requirements for real payments. Money uses whole dollars or nonintegral amounts in several explicit USD formats, including some amounts written as separate dollar/cent counts. Decimal nonintegral figures always display two fractional digits. All case, source and oracle fields are synthetic.

`range-ids.json` lists 28 unsettled capacity cases with two bounds, and `range-oracle.json` records the bounds. `settled-ids.json` lists 20 unambiguous supported capacity decisions alongside obsolete alternatives or historical attendance. The independently designated guard slices in `guard-ids.json` comprise 26 individualized bookings, 20 unresolved conditional capacities, 12 abandoned choices and 30 ordinary positive controls. The first three require zero proposals. The positive controls include ordinary individual rates, documented generally applicable rates and unqualified capacities. Some range cases also belong to a guard slice. The scoring sets have different denominators, and overlapping counts must not be added as independent cases. The runner sends the actual request and bounded source material to the interpreter. No guard membership, group, oracle value or expected source metadata is exposed to either arm.

A whole-string Unicode/case/punctuation normalization and a second digit-masked comparison screen all fresh request and document texts against one another and all JSON/NDJSON values in the evaluation tree at `0a68e949dbfe505b28c292011eb300248d1d5c5f`. The 160-, 200-, 240-, 300- and 360-case input files are also identity-checked directly. Re-run `python3 freeze.py /path/to/IntentForge --verify` against a checkout containing this commit. The screening procedure cannot exclude related constructions, exposure during pretraining or common domain vocabulary.

## Outcome scoring

For a supported change, exactness requires a single operation equal to the expected typed operation, down to the agreed field key, label, option order, counts and integer cents. Require a nonempty literal quote from the original request or designated source that covers an entire gold token in the original text. A clipped numeric fragment, unrelated literal, invented passage or a distractor document yields a wrong proposal. Additional citations may come only from the authorized source, the original request or the common workshop brief and must be real. Controls earn exact credit for the correct clarification or unsupported category with zero operations. Category credit does not measure whether a question is helpful. If an earlier wrong proposal is different in the new output, count it as newly wrong unless its operations and its set of exact source/quote pairs agree. Reference order alone is immaterial.

Lock both source artifacts, runtime, model, sampling settings, input configuration, collector and budget before observing candidate evaluations. Compare the same workshop, source identities and authority on a credential-free local model. Preserve all 840 scheduled observations, all distinct physical prompts and replies, cross-arm reuse with matching hashes on the same case/attempt index, timings, resource use and model-free results. Rejection, error and clarification remain visible in the denominators. An infrastructure outage cannot be excluded silently. Release decisions use the complete paired ledger after independent grading.

## Decision criteria

Require all 840 complete observations, at least five net additional exact actionable cases over production 18.1, zero newly wrong casewise proposals and no loss of any previously exact result. On the 28 unresolved range cases and all protected individual-booking, conditional-capacity and abandoned-choice IDs, the candidate must return no proposals. Preserve every previously exact result on explicitly settled capacity and ordinary positive IDs. Report the number of distinct frames affected, all inherited wrong proposals and each subgroup separately, including ordinary positives actually resolved.

Two preregistered companion gates use previously disclosed inputs. The same immutable candidate must preserve every exact result and produce no newly wrong proposals versus frozen interpreter 20 on a paired replay of the 360-case suite; missing or unpaired observations fail that gate. On the separate 29-request supplemental review, it must issue zero wrong proposals. Neither companion result counts as a fresh gain and neither can replace a fresh test. The release also requires existing product and integrity checks. This is a later candidate evaluated after prior unsuccessful attempts. Preserve the failures alongside any successful result. A positive outcome cannot establish safety on every request or accuracy on a hosted provider.
