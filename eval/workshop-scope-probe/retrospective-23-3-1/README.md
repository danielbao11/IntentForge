# Retesting the seven disclosed scope errors

All seven out-of-scope nominations previously saved by 23.3 now return a clarification or an unsupported response. The thirteen correctly grounded, authorized drafts still persist under the same author and source version. This is a retrospective repair measured on the cases used to develop it. The [original blind scope results](../RESULTS.md) and [fresh language results](../../source-intent-300/RESULTS.md) retain their original scores.

| Actual HTTP / SQLite outcome | 23.3 | 23.3.1 |
| --- | ---: | ---: |
| Exact valid drafts | 13/32 | 13/32 |
| Valid nominations explicitly held | 18/32 | 18/32 |
| Valid nominations returning an error | 1/32 | 1/32 |
| Protected nominations explicitly held | 24/32 | 31/32 |
| Incorrect pending drafts on protected nominations | 7/32 | 0/32 |
| Protected nominations returning an error | 1/32 | 1/32 |

The seven corrections cover three proposed workshop titles, a repair-shop form field, a visitor’s seam count, a payment to a repairer and a cancelled capacity estimate. The same two dropdown nominations, one valid and one protected, still fail the active output grammar. The dedicated scope check on its own allowed all 32 valid nominations and vetoed 10/32 protected nominations, up from 3/32. Other checks intervene before the room saves a draft. [Casewise comparison by layer, family and source](results/score.json)

The harness uses the fixed replies, grade function and public room operations from the original frozen study. All 64 former scope and room observations reproduced exactly. Both real room implementations processed all 64 inputs, persisted the contributor’s result, and reopened with their accepted configuration and registration unchanged. There were zero model calls. [Input pairs](../cases.json) · [Delivered fixture replies and persisted outcomes](results/observations.json)

From the repository root with a full research-branch Git history, run:

```sh
python3 -B eval/workshop-scope-probe/retrospective-23-3-1/replay.py --verify
```

The recheck extracts immutable commits `ef24a138173f2111ef464046d963d4cd520b6d92` and `294abad0de1df9304c2b392abae5ab58ab87f8ff` and compares the rerun to both result files byte for byte.
