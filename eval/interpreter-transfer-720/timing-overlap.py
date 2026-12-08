"""Count measured native calls overlapping other recorded local work."""
import argparse
from datetime import datetime
from pathlib import Path
import json
import statistics

HERE = Path(__file__).resolve().parent

def parse(stamp):
    return datetime.fromisoformat(stamp.replace('Z','+00:00'))

def summarize():
    tasks=json.loads((HERE/'concurrent-work.json').read_text())
    intervals=[(parse(t['startUtc']),parse(t['endUtc'])) for t in tasks]
    samples={'overlap':[],'outsideDocumentedWindows':[]}
    for line in (HERE/'physical-responses.ndjson').read_text().splitlines():
        call=json.loads(line)
        if not call.get('raw'):continue
        observed=any(parse(call['started']) < end and parse(call['finished']) > start for start,end in intervals)
        samples['overlap' if observed else 'outsideDocumentedWindows'].append(call['ms'])
    return {'method':'A completed physical call is counted once if its start/end interval intersects any recorded local film task. The workloads were not randomized. Request length, output length, and other machine activity also vary; these descriptive medians cannot estimate the causal effect of the recording or support comparisons of performance between revisions.',
        'documentedConcurrentTasks':tasks,'observedPhysicalCalls':{k:{'count':len(v),'medianMs':round(statistics.median(v),1) if v else None} for k,v in samples.items()}}

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--verify',action='store_true')
    args=parser.parse_args()
    result=summarize()
    if args.verify:
        assert result==json.loads((HERE/'timing-overlap.json').read_text())
        print('Verified recorded timing overlaps and medians.')
    else:print(json.dumps(result,indent=2))
