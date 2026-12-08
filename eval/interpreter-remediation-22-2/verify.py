"""Reproduce the disclosed 22.2 corrections from original, credential-free native replies."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
STUDIES = (
    "interpreter-transfer-720", "interpreter-confirmation-600",
    "interpreter-holdout-160", "interpreter-confirmation-200",
    "interpreter-citation-240", "interpreter-resolution-300",
    "interpreter-resolution-360", "interpreter-resolution-420",
    "interpreter-resolution-480",
)
def read(path): return json.loads(path.read_bytes())
def encode(value): return (json.dumps(value,indent=2,ensure_ascii=False)+"\n").encode()
def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--source-root",type=Path,default=Path.cwd())
    cli.add_argument("--data-root",type=Path,default=Path.cwd())
    cli.add_argument("--output",type=Path,help="Write receipts only to a new or empty directory; default compares with the committed bytes")
    args=cli.parse_args()
    root,data=args.source_root.resolve(),args.data_root.resolve()
    if args.output:
        target=args.output.resolve();target.mkdir(parents=True,exist_ok=True)
        if any(target.iterdir()):cli.error("--output requires an empty directory")
    archive=data/"eval"/STUDIES[0]
    observed=read(archive/"release-decision.json")
    assert observed["eligible"] is False and observed["candidateCommit"]=="7070d923f7283efddef9756eb6c08bdb3b4cf4d3"
    summary={"design":"Correction after the original 720 cases and outcomes were disclosed. Retrospective only.","candidateRevision":"workshop-interpreter/22.2","measured720DecisionSha256":hashlib.sha256((archive/"release-decision.json").read_bytes()).hexdigest(),"newInferenceCalls":0,"studies":{}}
    files={}
    with tempfile.TemporaryDirectory() as t:
        scratch=Path(t)
        for study in STUDIES:
            raw,grade=scratch/(study+".ndjson"),scratch/(study+".json")
            subprocess.run(["node",HERE/"replay.mjs",root,data,raw,study],check=True)
            subprocess.run(["python3","-B",HERE/"score.py",data/"eval"/study,raw,grade],check=True)
            result=read(grade)
            for old in ("18.1","22.1"):
                assert not result["compared"][old]["lostExact"] and not result["compared"][old]["newOrChangedWrong"],(study,old)
            summary["studies"][study]=result
            if study==STUDIES[0]:
                guards=set().union(*map(set,read(archive/"guard-ids.json").values()))
                assert len(guards)==183
                records=[json.loads(l) for l in raw.read_text().splitlines()]
                count=lambda condition:sum(condition(r) for r in records if r["revision"].endswith("/22.2"))
                summary["protected720"]={"cases":len(guards),"candidateProposals":count(lambda r:r["id"] in guards and (r["output"] or {}).get("kind")=="proposal")}
                summary["checkedPriceQuestions720"]=count(lambda r:r["code"]=="price_source_question")
                summary["originalLostCapacitiesRestored"]=[i for i in read(archive/"score.json")["paired"]["lost"] if i in result["compared"]["22.1"]["gainedValid"]]
                files["casewise-720.ndjson"]=raw.read_bytes()
    for size in (72,660):
        proc=subprocess.run(["node",HERE/f"archive-{size}.mjs",root,data,"22.1"],check=True,capture_output=True)
        extra=json.loads(proc.stdout)
        if size==72:
            assert extra["cases"]==72 and not extra["lost"] and not extra["newWrong"]
        else:
            assert sum(v["assessed"] for v in extra.values())==660
            assert all(not v["losses"] and not v["newWrong"] and not v["unmatched"] for v in extra.values())
        summary[f"archive{size}"]=extra
    summary["casewise720Sha256"]=hashlib.sha256(files["casewise-720.ndjson"]).hexdigest()
    files["summary.json"]=encode(summary)
    for name,b in files.items():
        if args.output:(target/name).write_bytes(b)
        else:assert (HERE/name).read_bytes()==b,name+" changed"
    print("Verified 3,480 earlier cases and 732 pricing archive cases. No new inference.")
if __name__=="__main__": main()
