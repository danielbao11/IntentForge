# Optional signup fields in 20 new workshop situations

**Neither 23.4 nor 23.4.1 created a correct pending field on any of the 20 supported requests.** Each revision also produced zero pending edits on the 20 closely matched protected requests. These results give no basis for promoting the candidate. All 80 ordinary authenticated room observations completed with provider access disabled and no model calls. The original 20-input study remains a separate artifact. [Original study](../named-dropdown-20/)

| Observed outcome | 23.4 valid (20) | 23.4.1 valid (20) | 23.4 protected (20) | 23.4.1 protected (20) |
| --- | ---: | ---: | ---: | ---: |
| Correct pending field, cited, approved and registered | 0 | 0 | — | — |
| Incorrect pending field | 0 | 0 | 0 | 0 |
| Explicit clarification | 0 | 0 | 0 | 1 |
| Permission denied | 0 | 0 | 2 | 2 |
| Stale source rejected | 0 | 0 | 1 | 1 |
| Context too large | 1 | 1 | 10 | 10 |
| Would need the unavailable provider | 19 | 19 | 7 | 6 |

The candidate did return an explicit clarification on a withdrawn field request where the baseline would have needed a provider. For most controls the recorded outcome was a budget or provider failure. The experiment therefore does not credit the interpreter with 20 explicit scope decisions. On the supported cases, recognizing complete, ordinary descriptions of a label, key, ordered choices and optionality remained the missing behavior. A message naming the calligrapher's approved record, for example, produced `ai_unavailable` despite that document specifying all four details. The runner observed the public API result and did not attribute every failure to a specific internal parsing step. An over-budget record is counted even when an external provider is disabled.

Every original attendee kept their $25 quoted price and existing signup answer after reopening SQLite. No pending proposal existed in either arm, so there were **no observed new proposal citations or successful post-approval registrations** on these fresh cases. The runner's approval, second submission and second reopen assertions execute when a pending field exists. A separate retrospective supplied the field definition and source selection explicitly. Both arms then completed 20/20 actual approvals and new registrations. [Structured fallback and its citation limitations](supplemental/structured/README.md) [Candidate outcomes](results/candidate.json) · [Reference outcomes](results/reference.json) · [Comparison and hashes](results/score.json)

The 40 requests are independent of candidate development but correlated within the 20 synthetic situations. Two pairs differ only by actor permissions and one by source version. None measure how often people naturally use these expressions or how a hosted or locally running model would behave. [Protocol](DESIGN.md) · [Cases and ground truth](cases.json) · [Immutable identities](identities.json)

With Python 3.9+, Git and Node.js 24, a full clone holding both public research commits needs no credentials, package installation or network requests for replay. From the repository root, run:

```sh
python3 -B eval/named-dropdown-40/freeze.py . --verify
python3 -B eval/named-dropdown-40/reproduce.py --verify
```

The reproduction extracts each exact source tree in a temporary directory, creates fresh SQLite rooms, checks the preregistered hashes, and compares both regenerated ledgers and the aggregate byte-for-byte. All data and identities are fictional apart from the public source commits.

A separate experiment enabled a local Qwen model on these same requests, then replayed its exact responses in fresh rooms. [Provider-enabled results](local-inference/README.md)
