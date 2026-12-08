"""Repeat disclosed regressions using two source checkouts and one complete public archive, offline."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("baseline",type=Path,help="checkout containing the 18.1 interpreter")
parser.add_argument("candidate",type=Path,help="checkout containing the frozen 18.2 interpreter")
parser.add_argument("archives",type=Path,help="repo containing the earlier 660, 72, 160 and 200 case collections")
args=parser.parse_args()
left,right,archive=(str(p.resolve()) for p in (args.baseline,args.candidate,args.archives))
here=Path(__file__).resolve().parent

def run_json(cmd):
    return json.loads(subprocess.check_output(cmd,text=True))

def node(script,*extra):
    return ["node",str(here/script),left,right,*extra]

with tempfile.TemporaryDirectory() as tmp:
    rows_path=str(Path(tmp)/"recorded.json")
    subprocess.run(node("compare-360.mjs",archive,rows_path),check=True,stdout=sys.stderr)
    development=run_json([sys.executable,"-B",str(here/"grade-development.py"),rows_path,archive])
    observations=json.loads(Path(rows_path).read_text())

legacy=run_json(node("compare-660.mjs",archive))
legacy_keys=("scheduled","assessed","actionable")
legacy_total={k:sum(v[k] for v in legacy.values()) for k in legacy_keys}
for key in ("exact","validExact","wrong","observedRepliesRead","zeroAttemptOutcomes"):
    legacy_total[key]=[sum(v[key][i] for v in legacy.values()) for i in (0,1)]
for key in ("gains","losses","newWrong","unmatched"):
    legacy_total[key]=[{"study":s,"id":ident} for s,v in legacy.items() for ident in v[key]]
other=run_json(node("compare-72.mjs",archive))
other["actionable"]=sum(item["kind"]=="proposal" for study in ("v17.3","v17.4") for item in json.loads((Path(archive)/"eval"/"citation-followup"/study/"expected.json").read_text()))
for name,score in development.items():
    data=json.loads((Path(archive)/"eval"/name/"expected.json").read_text())
    score["actionable"]=sum(item["kind"]=="proposal" for item in data)
    for arm,counts in score["counts"].items():
        subset=[r[arm] for r in observations if r["study"]==name]
        counts["repliesRead"]=sum(r["attempts"] for r in subset)
        counts["zeroAttemptOutcomes"]=sum(r["attempts"]==0 for r in subset)
scope=run_json(node("scope-292.mjs"))
independent=run_json(node("scope-26.mjs"));independent.pop("result")
report={
    "comparison":["workshop-interpreter/18.1","workshop-interpreter/18.2"],
    "condition":"All cases and all fixture controls here are synthetic and disclosed. They measure regression or development behavior. They provide no unseen confirmation evidence.",
    "inference":{"freshPhysicalAttempts":0,"hostedCalls":0,"additionalInferenceCostUSD":0,"method":"Stored responses are accepted only for the original case, attempt and matching serialized input. Deterministic preflight can complete without reading a model reply. Scope controls use in-process fixed replies."},
    "older660":{"totals":legacy_total,"collections":legacy,"notes":"The original study-specific scoring functions are retained. ValidExact requires the expected operation and the source match when the oracle includes evidence. The exact total includes correct clarifications and unsupported responses."},
    "earlier72":other,
    "development360":development,
    "controls292":scope,
    "controls26":independent,
    "limitations":["The 160 and 200 cases informed development; improvements on them are in-sample.","The original 660 come from ten historical protocols. A matched archive establishes deterministic behavior on the saved reply, not an independent contemporary model sample.","The 26 scope contrasts score the operation for positive cases and look for incorrect ticket-price proposals on controls; the expense control should propose an expense. They do not independently grade source attribution.","Controls overlap semantically with each other and with the regression tests. Counts across these collections are not pooled into an accuracy or significance estimate."],
}
print(json.dumps(report,indent=2))
