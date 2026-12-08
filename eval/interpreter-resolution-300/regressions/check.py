"""Compare both frozen sources on archived or controlled requests, with no inference."""
import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

here = Path(__file__).resolve().parent
study = here.parent
repo = study.parent.parent
parser = argparse.ArgumentParser()
parser.add_argument('--write', action='store_true')
args = parser.parse_args()
identity = json.loads((study / 'identity.json').read_text())
patch = study / 'candidate.patch'
assert hashlib.sha256(patch.read_bytes()).hexdigest() == identity['fullReleaseCandidatePatchSha256']
archive = subprocess.check_output(['git', '-C', str(repo), 'archive', identity['previousSha']])

with tempfile.TemporaryDirectory() as tmpdir:
    tmp = Path(tmpdir)
    baseline, candidate = [tmp / arm for arm in ('baseline', 'candidate')]
    for path in (baseline, candidate):
        path.mkdir()
        subprocess.run(['tar', '-xf', '-', '-C', str(path)], input=archive, check=True)
    subprocess.run(['git', 'apply', '--whitespace=nowarn', str(patch)], cwd=candidate, check=True)
    for name, digest in identity['candidateFiles'].items():
        assert hashlib.sha256((candidate / name).read_bytes()).hexdigest() == digest

    def node(script, *arguments, allow_equality_failure=False):
        completed = subprocess.run(['node', str(script), str(baseline), str(candidate), *map(str, arguments)],
                                   capture_output=True)
        if completed.returncode and not allow_equality_failure:
            raise RuntimeError(completed.stderr.decode())
        parsed = json.loads(completed.stdout)
        return parsed, completed.returncode

    def earlier(name):
        # Keep every original input, assertion and grading condition. Change only
        # the pinned candidate version in the archived wrapper's identity check.
        template = (baseline / 'eval/interpreter-citation-240/regressions' / name).read_text()
        assert template.count('"workshop-interpreter/18.2"') == 1
        script = tmp / name
        script.write_text(template.replace('"workshop-interpreter/18.2"', '"workshop-interpreter/19"'))
        return script

    record = tmp / 'development.json'
    subprocess.run(['node', str(here / 'development.mjs'), str(baseline), str(candidate), str(record), str(repo)],
                   check=True)
    dev = json.loads(subprocess.check_output([
        sys.executable, '-B', str(here / 'grade-development.py'), str(record), str(repo)]))
    archive_660, _ = node(earlier('compare-660.mjs'), repo)
    archive_72, _ = node(earlier('compare-72.mjs'), repo)
    fixed = tmp / 'fixed.json'
    node(here / 'reviewer-probes.mjs', fixed)
    controlled = json.loads(fixed.read_text())
    pairs = controlled['comparisons']
    fixed_summary = {key: value for key, value in controlled.items() if key != 'comparisons'}
    fixed_summary.update(pairs=len(pairs), distinctRequestTexts=len({r['request'] for r in pairs}),
                         validFixturePairs=sum(r['valid'] for r in pairs),
                         exactValid=[sum(r['arms'][arm]['exact'] for r in pairs) for arm in (0,1)])
    scope292, status = node(earlier('scope-292.mjs'), allow_equality_failure=True)
    # An old equality failure remains visible. This independent additional grade
    # checks the exact proposal, extracted quote, and zero provider dispatch.
    scope292['originalProcessExitCode'] = status
    assert bool(status) == bool(scope292['wrong'] or scope292['changed'] or scope292['recovered'])
    revised = []
    for change in scope292['changed']:
        item = change['test']
        after = change['after']
        output = after['output'] or {}
        receipts = output.get('refs') or []
        exact = (item['expect']=='equality' and output.get('kind')=='proposal'
                 and output.get('ops')==[{'op':'set','target':'priceCents','value':4329}]
                 and len(receipts)==1 and receipts[0]['sourceId']=='request-controls'
                 and '43.29' in receipts[0]['quote'] and receipts[0]['quote'] in item['request']
                 and after['attempts']==[])
        revised.append({'request':item['request'], 'fixture':item['raw'], 'groundedZeroCall4329':exact})
    scope292['additionalGroundingGradeOnChangedRows'] = revised
    scope26, _ = node(earlier('scope-26.mjs'))
    scope26.pop('result')
    results = {'disclosedDevelopment600': dev, 'archived660': archive_660, 'archived72': archive_72,
               'controlled47By3': fixed_summary, 'historicalScope292': scope292, 'historicalScope26': scope26}
    for name, content in [('results.json', results), ('controlled-cases.json', controlled)]:
        path = here / name
        if args.write:
            with path.open('x') as target:
                json.dump(content, target, indent=2)
                target.write('\n')
        else:
            assert json.loads(path.read_text()) == content, path
print('Verified 600 development cases, 732 historical cases, 47 × 3 controlled replies and two older control suites. No new inference.')
