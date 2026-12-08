"""Test the two previous output-grammar errors and every other exposed fixed nomination."""
import hashlib
import importlib.util
import json
import subprocess
import tempfile
from pathlib import Path
import argparse

HERE=Path(__file__).resolve().parent
FROZEN_PROBE="0e7e1da3e2c8940c762c9dc893c3b2591c887dac"
DISCLOSED="46eede412ddde23340104d8bff43efe1b78180fb"  # contains 23.3.1 reference room observations
PREVIOUS="294abad0de1df9304c2b392abae5ab58ab87f8ff"
NEXT="ac7fd72d109f89cbb8ee812fc7d91960cd483f0f"
FOLDER="eval/workshop-scope-probe/"
SOURCES=["server","packages","worker","package.json","eval/matched-pricing/protocol.mjs","eval/fresh/protocol.mjs","eval/fresh/inputs.json"]
TAIL="""
const observed=[];
for(const [arm,root,rev] of [["previous",reference,"workshop-interpreter/23.3.1"],["candidate",candidate,"workshop-interpreter/23.4"]]) {
  const {createApp}=await load(root,"server/http.ts");
  const {createLocalStore}=await load(root,"server/local-store.ts");
  for(const row of cases) observed.push({id:row.id,expected:row.expected,scenario:row.scenario,family:row.family,
    pair:row.pair,sourceForm:row.sourceForm,arm,room:await room(row,createApp,createLocalStore,rev)});
}
writeFileSync(destination,JSON.stringify(observed,null,2)+"\\n",{flag:"wx"});
"""


def run():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--verify",action="store_true");p.add_argument("--repository",type=Path,default=HERE.parents[2])
    args=p.parse_args();repo=args.repository
    git=lambda *cmd:subprocess.check_output(["git",*cmd],cwd=repo)
    fetch=lambda ref,f:git("show",ref+":"+FOLDER+f)
    prior=json.loads(fetch(DISCLOSED,"retrospective-23-3-1/results/observations.json"))
    prior={r["id"]:r["room"] for r in prior if r["arm"]=="candidate"}
    assert len(prior)==64
    with tempfile.TemporaryDirectory(prefix="intentforge-draft-grammar-") as tmp:
        t=Path(tmp)
        for name,ref in [("before",PREVIOUS),("after",NEXT)]:
            root=t/name;root.mkdir();tar=root.with_suffix(".tar")
            subprocess.run(["git","archive","--output",tar,ref,*SOURCES],cwd=repo,check=True)
            subprocess.run(["tar","-xf",tar,"-C",root],check=True)
        original=fetch(FROZEN_PROBE,"run.mjs").decode()
        assert original.count("const observations=[];")==1
        runner=t/"runner.mjs";runner.write_text(original.partition("const observations=[];")[0]+TAIL)
        cases=t/"cases.json";cases.write_bytes(fetch(FROZEN_PROBE,"cases.json"))
        ledger=t/"observations.json"
        subprocess.run(["node",runner,t/"before",t/"after",cases,ledger],check=True)
        rows=json.loads(ledger.read_bytes())
        for r in rows:
            if r["arm"]=="previous":assert r["room"]==prior[r["id"]],r["id"]
        grader=t/"score.py";grader.write_bytes(fetch(FROZEN_PROBE,"check.py"))
        spec=importlib.util.spec_from_file_location("frozen_score",grader);mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
        g=mod.grade([dict(r,scope=r["room"],commonTransport=r["room"]) for r in rows])
        errors={r["id"] for r in rows if r["arm"]=="previous" and r["room"]["assessment"]["kind"]=="error"}
        assert len(errors)==2
        score={"previous":PREVIOUS,"candidate":NEXT,"cases":64,"referenceRoomObservationsReproduced":64,
               "fixedNominations":True,"inferenceCalls":0,"counts":g["totalsAndSlices"]["room"],"paired":g["paired"]["room"],
               "formerErrorCases":[{"id":r["id"],"arm":r["arm"],"expected":r["expected"],"kind":r["room"]["assessment"]["kind"],
               "code":r["room"]["code"],"exactValid":r["room"]["assessment"]["exactValidDraft"]} for r in rows if r["id"] in errors],
               "observationsSha256":hashlib.sha256(ledger.read_bytes()).hexdigest()}
        dest=HERE/"results"
        if not args.verify:dest.mkdir(exist_ok=False)
        for name,data in [("observations.json",ledger.read_bytes()),("score.json",(json.dumps(score,indent=2,sort_keys=True)+"\n").encode())]:
            if args.verify:assert (dest/name).read_bytes()==data,name
            else:(dest/name).write_bytes(data)
        print(json.dumps({arm:v["totals"] for arm,v in score["counts"].items()}))
        print(json.dumps(score["formerErrorCases"]))
if __name__=="__main__":run()
