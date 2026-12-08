# Workshop allocation requests

This supplemental check isolates the credential-free interpretation path. An independent author froze 20 synthetic requests before seeing the implementation. Eight were labeled affirmative. Twelve were controls. One affirmative requested the workshop’s existing allocation of eight, so seven required a change. The original frozen denominator is preserved.

The reviewer entered each request into a new room twice, once on revision 23 and once on the allocation reader in commit `44b60e16c7db9b2895f9f38ed8948a5cb82ca25d`. A local model server was deliberately omitted to isolate the deterministic reader. Each of the 40 commands returned HTTP 503 and `ai_unavailable`. All accepted workshop states remained unchanged. The new reader added zero exact edits out of eight affirmative requests and zero proposals on the 12 controls. Both revisions scored zero out of seven on requests for a changed total. An unavailable outcome does not establish successful semantic recognition of a control.

Four affirmative requests put a rationale or confirmation after the question. Four used action, scope or purpose wording outside the recognized forms. The original 13-place defect and targeted numerical checks passed separately. This set provides no evidence of improved generalization across these additional phrasings and measures no model-assisted accuracy.

From the repository root, run `node eval/allocation-requests-20/check.mjs`. It verifies the manifest digest and repeats the 40 room interactions, including each stored exit code, result classification and accepted revision. [Frozen cases](manifest.json) · [Recorded results and case-level explanations](receipts.json)
