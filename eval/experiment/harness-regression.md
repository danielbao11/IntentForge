# When the stored revision advances during review

The archived consistency harness always inserted the submitted revision into its SQLite room row. Its current-head guard read that value back. The new fixture can seed a newer stored revision while preserving the submitted candidate, patch and role. The default for existing callers is the submitted revision.

## Observation

The frozen `access-alone` case increases the free allocation from 8 to 12. The owner submits revision 1, which passes both business rules with $50 remaining. Each execution starts with its own SQLite database. The only varied input is the requested stored revision.

| Harness snapshot | Requested stored revision | Actually seeded | Structural result / committed events | Full result / committed events |
| --- | ---: | ---: | --- | --- |
| `5b495fa` | 1 | 1 | accept / 1 | accept / 1 |
| `5b495fa` | 2 | 1 | accept / 1 | accept / 1 |
| `f9195ee` | 1 | 1 | accept / 1 | accept / 1 |
| `f9195ee` | 2 | 2 | structural / 0 | structural / 0 |

In the earlier harness, JavaScript ignored the third argument and the insert took its head directly from the candidate. The revised harness binds that argument in the insert. A mismatch takes the existing rollback path in both arms. The scope of this finding is benchmark coverage. Production room behavior is tested separately.

## Reproduce from the Git objects

From a repository clone containing both commits, run this block with Node 24, Git, Python 3 and `tar`. It extracts each revision’s own harness, engine and case manifest into a temporary directory. Each of the eight observations has an executable assertion. The run uses built-in SQLite and requires no installed packages or credentials.

```sh
python3 - <<'PY'
from subprocess import check_output, run
from tempfile import TemporaryDirectory

before = '5b495faeb37d11e4c22c4a1d3395392a06815945'
after = 'f9195eeef4f6ea1845baecab70c7bc2646b33f59'
files = ['package.json', 'packages/semantic-engine', 'eval/runner.mjs',
         'eval/cases/consistency.json']
probe = """
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeHarness } from './eval/runner.mjs';
const [revision, before] = process.argv.slice(1);
const cases = JSON.parse(readFileSync('eval/cases/consistency.json')).cases;
const {input} = cases.find(row => row.id === 'access-alone');
for (const storedHead of [input.head, input.head + 1]) {
  for (const arm of ['structural', 'full']) {
    const harness = makeHarness(arm);
    try {
      const {outcome} = harness.execute(input, 'owner', storedHead);
      const events = harness.count();
      console.log(revision.slice(0,7), storedHead, arm, outcome, events);
      const accepted = revision === before || input.head === storedHead;
      assert.equal(outcome, accepted ? 'accept' : 'structural');
      assert.equal(events, Number(accepted));
    } finally {
      harness.close();
    }
  }
}
"""
for revision in [before, after]:
    with TemporaryDirectory() as snapshot:
        archive = check_output(['git', 'archive', revision, *files])
        run(['tar', '-x', '-C', snapshot], input=archive, check=True)
        run(['node', '--input-type=module', '-e', probe, revision, before],
            cwd=snapshot, check=True)
PY
```

## Denominator and witness cross-check

A separate recount of the 506 case IDs and input hashes at `f9195ee` matched the case ledger. It applied the unchanged base and each isolated proposal through the production checker, compared the resulting application specs with the base to identify effective edits, and checked the two targets for overlap. Exactly 6 hand cases, 68 seeded cases and 64 grid cases met the eligibility rule. They produced 65 joint failures and 73 valid combinations. The 489 order reversals reuse the same inputs and are excluded from these denominators.

Across 296 structurally admissible cases, a separate arithmetic check agreed with the combined verdict and balance using stored quotes plus remaining paid places at the candidate price, minus expense. The 210 structural rejections produced no financial witness. The case study compares each pure engine witness with the oracle and counts commit events in isolated SQLite transactions. Its identity checks cover proposal and source IDs. Session authentication and the provenance of an actual contributor belong to the room integration tests.
