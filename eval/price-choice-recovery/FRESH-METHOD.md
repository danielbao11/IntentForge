# Explicit human price selection on 135 fresh requests

Using the exact quoted amount and source selected by an oracle, the corrected workflow stored the intended pending price for **135/135** valid price assignments. The shipped workflow did so for **109/135**. The correction recovered 26 and lost zero. The accepted $25 price stayed unchanged in every submitted case. [All 270 case outcomes](fresh-135.json)

| Source containing the authorized price | Shipped | Reviewed |
| --- | ---: | ---: |
| Contributor request | 75/91 | 91/91 |
| Named document | 34/44 | 44/44 |

An independent decimal-money oracle rechecked all 270 case rows and every successful source literal. Twenty-one of the 26 recovered choices used compound dollars and cents. Five used whole-number “US dollars.” [Independent audit](independent-135.json) · [Verifier](independent-135.py)

Both versions exposed more than one distinct amount in 18 cases. Those cases still require a contributor to decide which amount applies. These are synthetic prices and a knowledgeable oracle supplies the choice. A real-user success rate and autonomous interpretation accuracy require separate measurements.

This supplemental comparison takes **all 135 valid price assignments** in the independent 600-request manifest. The corpus, the shipped implementation, and the corrected price reader were frozen before this analysis. This method was written after the corpus counts were known and before running either chooser on those cases. It does not contribute to the automatic interpreter’s release decision.

An oracle supplies the intended source, price and beneficiary. The test enumerates the rendered chooser’s currency options from that source. An option must have the expected integer-cent value and contain the complete expected currency literal. As in the earlier 124-case audit, a standalone dollar-sign literal can match an oracle literal with an additional US prefix. The test submits an offered choice to the ordinary SQLite-backed confirmation command, pins the current source versions, and explicitly assigns a group quote to an individual when the ticket-unit control requires it. Both arms start each successful selection in a fresh workshop with the $25 accepted price. Exact success requires a pending draft with the original request, expected operation and matching source passage, with accepted price, head and record count unchanged.

Publish the denominator, missing options, rejected selections, direct and document-based results, the number of cases showing multiple monetary values, and every gain and loss. This tests whether a knowledgeable contributor *can* confirm an intended amount. It does not measure whether a person finds the control, chooses the right source or understands all alternatives. No native model call or hosted request is part of the comparison.

From a full clone of the research branch, run `node eval/price-choice-recovery/fresh.mjs --verify`. The runner extracts both exact source trees from Git. [Original 124-case method](README.md)

The first reproduction reached the default 1 MiB subprocess output limit while extracting the larger research tree. No paired result was written. Source extraction now writes the Git archive directly to an isolated temporary file and includes only the needed test client. Case selection, the oracle, and both source versions are identical.
