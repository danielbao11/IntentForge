"""Render the measured historical comparison. Run after freezing the result directory."""
import argparse
from collections import Counter
import json
from pathlib import Path

def load(path):
    return json.loads(path.read_bytes())

def make(p):
    summary=load(p/'summary.json')
    identity=load(p/'identity.json')
    studies=[load(p/(n+'.json')) for n in summary['studies']]
    selected=next((s for s in studies if s['study']=='interpreter-transfer-840'),None)
    if selected is None:
        raise ValueError('Report requires the original 840-case cohort')
    a,b,c=[summary['totals'][k] for k in ('production','prior','candidate')]
    x,y=[selected['totals'][k] for k in ('prior','candidate')]
    delta=summary['paired']['prior']
    results=['# Retrospective source-proof interpreter comparison','',
             f'The experimental revision produced {c["valid"]} exactly supported drafts across {c["supported"]} valid requests. Its immediate predecessor produced {b["valid"]}, and the released interpreter produced {a["valid"]}. The {c["scheduled"]} historical requests include {c["controls"]} controls. This complete corpus was available during candidate development.','',
             '| Observed behavior | Released 18.1 | Prior research 22.3 | Candidate |','| --- | ---: | ---: | ---: |']
    for name,k in [('Precisely supported changes','valid'),('Correct control responses','correctControl'),('Incorrect proposals','wrong'),('Emitted proposals','emitted'),('No native attempt','zeroAttempts'),('Previously saved native replies read','reusedPhysicalReplies'),('Missing matched observations','unavailable')]:
        results.append('| '+name+' | '+' | '.join(str(s.get(k,0)) for s in (a,b,c))+' |')
    results+=['',f'Compared with 22.3, {delta["gainedValid"]} valid edits became exact, {delta["lostExact"]} previously exact cases were lost, and {delta["newOrChangedWrong"]} inputs acquired a new or altered wrong proposal. The candidate emitted proposals on {summary["protectedEmissions"]["candidate"]} designated control cases. Zero additional native model calls were made.','',
              '## The disclosed 840 requests','',
              f'Exact supported changes moved from {x["valid"]} to {y["valid"]} out of {y["supported"]}. Wrong proposals moved from {x.get("wrong",0)} to {y.get("wrong",0)}. The {y["controls"]} control cases are scored separately.','',
              '| Required operation or source | Valid cases | 18.1 exact | 22.3 exact | Candidate exact |',
              '| --- | ---: | ---: | ---: | ---: |']
    for key, sl in sorted(selected['slices'].items()):
        if not sl['prior']['supported'] or not key.startswith(('target/','authority/')):
            continue
        results.append('| '+key.split('/')[-1]+f' | {sl["prior"]["supported"]} | '+ ' | '.join(str(sl[a]['valid']) for a in ('production','prior','candidate'))+' |')
    results+=['','## Remaining misses','',
              'These are descriptive classifications of the last available native reply for supported cases that still failed. A compact response with the right value and a citation can still fail scope or other authorization checks. Counts include only the explicitly recognized compact forms.','',
              '| Final native observation on a valid miss | 22.3 | Candidate |','| --- | ---: | ---: |']
    before=selected['nativeOnValidMisses']['counts']['prior']
    after=selected['nativeOnValidMisses']['counts']['candidate']
    for k in sorted(set(before)|set(after),key=lambda k:(-after.get(k,0),k)):
        results.append(f'| {k} | {before.get(k,0)} | {after.get(k,0)} |')
    if (p/'legacy.json').exists():
        prior=load(p/'legacy.json')['prior']
        extra=prior['660']
        old=prior['72']
        matched=sum(r['assessed'] for r in extra.values())
        miss=sum(len(r['unmatched']) for r in extra.values())
        lost=sum(len(r['losses']) for r in extra.values())
        added=sum(len(r['newWrong']) for r in extra.values())
        results+=['','## Older price and citation archives','',f'Compared with 22.3, the 660-case driver assessed {matched}/660 cases, with {miss} lacking a matched native reply, {lost} prior exact outcomes lost and {added} new or changed wrong proposals. The separate 72-case citation archive assessed {old["cases"]}/{old["scheduled"]}, with {len(old["lost"])} losses, {len(old["newWrong"])} new or changed wrong proposals and {len(old["unavailable"])} unavailable cases. Each archive retains its original grader and denominator.']
    results+=['','## Reproduction and limitations','',
              'Each modern cohort has a case ledger, the SHA-256 digest of its original native evidence, per-family results, changes versus both prior arms and examples of the remaining failure modes. Immutable source hashes are recorded in identity.json. The collector passes requests, selected sources and the room context to the runtime. A separate process consults the original labels only after the observations have been written. An unmatched native body is unavailable and never substituted.','',
              'These measurements use previously recorded model interactions and synthetic workshop requests. They establish behavior on this corpus only. They do not demonstrate improvement on fresh requests or authorize a deployment. Fixed-response comparison does not measure live inference latency, production model accuracy, or token savings.']
    return '\n'.join(results)+'\n'

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('directory',type=Path)
    ap.add_argument('--verify',action='store_true')
    args=ap.parse_args()
    path=args.directory/'RESULTS.md'
    s=make(args.directory)
    if args.verify:
        assert path.read_text()==s
    else:
        with path.open('x') as f:
            f.write(s)
