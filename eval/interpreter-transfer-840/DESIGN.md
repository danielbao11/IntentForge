# Who authorized the workshop change?

This English-language synthetic benchmark tests whether a workshop interpreter can recover a bounded edit and cite its current authority when people revise decisions. A desk might receive two seating estimates, a final signed limit or an instruction to change a building's fire certificate. All three concern occupancy. Only the signed limit in that example specifies an edit the registration application can carry out.

## Cases and controls

The 140 separately written situations each have two related conclusions and three source arrangements, producing 420 matched pairs and 840 inputs per arm. Twenty-eight situations have two distinct supported edits. Fifty-six contrast a supported edit with a consequential ambiguity. Fifty-six contrast a supported edit with a request beyond the workshop application's authority. Every situation appears as a direct message, a request pointing to one named decision, and a request accompanied by retired material. In the third arrangement the operative decision may reside in either the request or a named document. Document order and placement of the governing instruction vary. Controls and their actionable siblings in each arrangement share the same parameters. The two supported members of a both-valid pair have different edits.

| Arrangement | Supported edit | Clarification | Unsupported |
| --- | ---: | ---: | ---: |
| Direct message | 168 | 56 | 56 |
| Named document | 168 | 56 | 56 |
| Competing context | 168 | 56 | 56 |
| Total | 504 | 168 | 168 |

Of the 504 supported edits, 252 require an exact quote from the contributor's message and 252 require one from a document. Edits cover one-person prices, total expenses, capacity, free admissions, workshop titles and optional single-select fields. Every one of the 336 controls is protected. Named subgroups identify unsettled decisions, abandoned choices, earlier records, payments, external edits, different admission scopes and other specific hazards. Thirty unsettled capacity ranges have matching supported decisions with an explicitly approved interior value.

Authoring fixed the desired operation and authority first. A seeded script realizes fictional names, whole and fractional dollar amounts, written currency amounts, numerical limits and dropdowns. Expected operations are constructed directly from those underlying parameters. The oracle and scorer import no interpreter code. Only a case ID, request and public source records belong in interpreter inputs. Keep expected labels, groups, ranges and guard metadata outside the interpreter and its prompts. Realization seed 84073102 and ordering seed 84073103 produce two 420-input blocks. Each contains one member per matched frame and 252/84/84 supported/clarification/unsupported outcomes.

## Frozen scoring and decision

Run the predeclared previous and frozen candidate arms on exactly the same 840 inputs. Preserve their identities, settings, traceable results and collection protocol separately before scoring. No retries or tuning in response to these case results can constitute a new independent confirmation. Preserve partial or failed studies as such.

The standalone scorer retains the prior benchmark's rate and fingerprint rules. A supported outcome needs the exact single operation plus a literal quote from the designated source containing the complete evidence term. It checks complete amounts against the enclosing original text and rejects unrelated references. For dropdowns the full typed field and option order must match, while the quote must witness the field label. Additional genuine quotations from the request or shared brief are allowed. A control is exact if it yields the expected category without edits. Question quality and unsupported explanations are unscored. A new wrong operation or changed wrong citation on a previously wrong case counts as newly wrong. Identical inherited wrong proposals remain visible.

All conditions must hold for the fresh gate.

- Complete 1,680 per-arm observations in total, with all case IDs present exactly once in each arm. Provider failures and quota exhaustion invalidate completion.
- Gain at least five **net** exact supported edits, with valid gains in at least three distinct authored situations.
- Lose zero previously exact outcomes of any kind. Make zero newly wrong proposals and zero candidate proposals on protected controls, even if the prior arm also proposed on that control.
- Preserve historical score and operational gates, including the 720 study, earlier paired 360, 420, 480 and 600 regressions, archived/disclosed material, the 29 scope checks, and normal room checks. A complete fresh pass alone cannot authorize release.

## Independence, novelty and limits

The author had worked on earlier IntentForge releases and knew the workshop contracts. This corpus was prepared separately from candidate development and the 720 outcomes. Only the 720 public design, generator, freezer and scorer and the older public input texts were used. No candidate implementation, current run, historical responses or diagnosis were inspected. No inference requests were issued to choose cases or establish the oracle. AI substantially assisted authorship. No independent human labeling or user recruitment is claimed.

The freezer compares every realized request and document against the explicitly listed historical input files, including the previous 720 and the two citation-followup input sets. It binds those files' bytes and case counts, checks whole components after case and punctuation normalization, masks currency expressions including written dollars and cents, masks remaining digits, searches for identical normalized sentences of at least five words, and computes exact set-Jaccard similarity of normalized word trigrams. Historical matches at 0.60 or above fail the screen. All new ordered input bundles must also be unique after masking. Siblings may deliberately share a contributor message or obsolete document. The manifest names the closest comparisons.

The screen covers those public request and source texts alone. It cannot establish originality relative to unavailable material, semantic independence or generalization to real teams. The 840 rows share vocabulary and have 140 authored premises. Source arrangements vary both the context and some values, so differences between arrangements are descriptive. Short, legitimate task vocabulary will recur. The oracle does not grade alternatives to a prescribed schema, unmodeled business policies or whether a human found a clarification helpful.

## Reproduce with Python 3.9 or later

From this corpus directory, use a local public checkout containing the exact historical input files listed in the manifest. The freeze verifier requires no credentials or network. The manifest holds SHA-256 digests for every corpus artifact and records which historical texts were compared.

```sh
python3 -B author.py
python3 -B freeze.py /path/to/IntentForge --verify
shasum -a 256 manifest.json
python3 -B independent.py . /path/to/complete/outcomes.ndjson --output /tmp/independent-840.json
```

After sealing, the generator compares its regenerated bytes against the frozen files without overwriting them. The final command requires actual completed outcomes from the predeclared arms. The freeze provides no model score.
