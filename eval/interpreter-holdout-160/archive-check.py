"""Grade prior cases against their own preserved oracle and scoring rules."""
import json
import runpy
import sys
from pathlib import Path

correct = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'citation-followup' / 'grade.py'))['correct']
records = json.load(sys.stdin)
assert len(records) == len({r['id'] for r in records}) == 72
totals = {arm: {'exact': 0, 'correctActionable': 0, 'wrongProposals': 0, 'replayedNativeReplies': 0} for arm in ['released', 'candidate']}
lost, new_wrong = [], []
for r in records:
    verdicts = {}
    wrongs = {}
    for arm, value in r['outcomes'].items():
        output = value['output'] or {}
        ok = correct(output, r['expected'], r['input'])
        wrong = output.get('kind') == 'proposal' and not ok
        totals[arm]['exact'] += ok
        totals[arm]['correctActionable'] += ok and r['expected']['kind'] == 'proposal'
        totals[arm]['wrongProposals'] += wrong
        totals[arm]['replayedNativeReplies'] += value['callsReplayed']
        verdicts[arm] = ok
        wrongs[arm] = (output.get('ops'), output.get('refs')) if wrong else None
    if verdicts['released'] and not verdicts['candidate']:
        lost.append(r['id'])
    if wrongs['candidate'] and wrongs['candidate'] != wrongs['released']:
        new_wrong.append(r['id'])
print(json.dumps({'cases': len(records), 'totals': totals, 'lost': lost, 'newWrong': new_wrong}, indent=2))
sys.exit(bool(lost or new_wrong))
