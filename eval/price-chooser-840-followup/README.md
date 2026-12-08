# Preserving “76 dollars even” in a contributor's selection

The 840-case study exposed one incomplete price label. The source said “76 dollars even regardless of the publicity date.” The chooser offered “76 dollars” at the right 7,600 cents. Its HTTP endpoint rejected the longer printed label. The original research chooser therefore saved the exact amount and literal on 152 of 153 supported price requests. [Original human recovery measurement](../structured-recovery-840/README.md)

After the study, the contributor-operated parser was changed to keep “even” in an exact dollar expression before “regardless of”, “irrespective of” or “independent of”. When “even” modifies a following condition, as in “76 dollars even if the date changes”, the label still ends at “dollars”. Historical automatic clarifications keep their original quotation rules for both numeric and spelled dollar amounts. The room also accepts the shorter label at the same position and amount from a previously opened client. The HTTP regression checks the pending edit, its source version and exact literal, and the unchanged live price. [Regression tests](../../tests/server-human-even-qualifier.test.ts)

On the same 153 disclosed price cases, the corrected chooser saved **153/153** complete literals and prices, gaining the one previously incomplete label. It preserved the old registration and answer in every room. The separate 600- and 720-case price cohorts retained **270/270** full-literal selections. A generated check of every dollar and cent combination from zero through 99 in one English sentence pattern retained **10,000/10,000**. These are contributor-supplied decisions tested on disclosed or generated cases. They do not change the automatic interpreter score or the original deployment decision. [Casewise follow-up results](result.json)

The frozen automatic quotation policy also matched the original 22.2 runtime on all 1,259 distinct request or document texts in the 840-case corpus. The two implementations returned identical clarifications for all 472 tested amount/passage nominations. These were deterministic calls without inference. [Historical comparison](historical.json)

## Reproduce

From a full research checkout containing the post-study files, run with Node 24:

```sh
node eval/price-chooser-840-followup/replay.mjs --verify
node eval/price-chooser-840-followup/historical.mjs --verify
node --test tests/server-human-even-qualifier.test.ts
node eval/price-chooser-words/replay.mjs --runtime HEAD --output /tmp/intentforge-manual-price-270.json
node eval/price-chooser-words/boundaries.mjs --runtime HEAD --output /tmp/intentforge-manual-words-10000.json
```

Choose unused output filenames for the last two commands. The 153-case verifier checks the two price-parser source digests, uses the original oracle and room harness, and compares the saved evidence byte for byte. Every measured submission stays pending. No model calls, API credentials or hosted writes are required.
