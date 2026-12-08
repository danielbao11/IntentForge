"""Reevaluate the disclosed 20 no-provider rooms and 64 fixed-nomination rooms on two pinned releases."""
import argparse
import hashlib
import importlib.util
import json
import subprocess
import tempfile
from pathlib import Path

HERE=Path(__file__).resolve().parent
ORIGINAL="f227c150baf8bdc2070356f6d6423d25a6c66ca7"
PREVIOUS="ac7fd72d109f89cbb8ee812fc7d91960cd483f0f"
CANDIDATE="0f5e037cc6a458f865d74f71d8226011b3d8a171"
SCOPE="0e7e1da3e2c8940c762c9dc893c3b2591c887dac"
N="eval/named-dropdown-20/"
S="eval/workshop-scope-probe/"
ARCHIVE=["server","packages","worker","package.json","eval/matched-pricing/protocol.mjs","eval/fresh/protocol.mjs","eval/fresh/inputs.json"]
TAIL="""
const studyRows=[];
for(const [arm,runtime,rev] of [["previous",reference,"workshop-interpreter/23.4"],["candidate",candidate,"workshop-interpreter/23.4.1"]]) {
 const {createApp}=await load(runtime,"server/http.ts");
 const {createLocalStore}=await load(runtime,"server/local-store.ts");
 for(const row of cases) studyRows.push({id:row.id,expected:row.expected,scenario:row.scenario,family:row.family,
  pair:row.pair,sourceForm:row.sourceForm,arm,room:await room(row,createApp,createLocalStore,rev)});
}
writeFileSync(destination,JSON.stringify(studyRows,null,2)+"\\n",{flag:"wx"});
"""

def encode(o):
    return (json.dumps(o,sort_keys=True,indent=2,ensure_ascii=False)+"\n").encode()

def original_module(temp,name,code):
    f=temp/(name+".py");f.write_bytes(code)
    spec=importlib.util.spec_from_file_location(name,f);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
    return m

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--verify",action="store_true");p.add_argument("--repository",type=Path,default=HERE.parents[2])
    a=p.parse_args(); repo=a.repository
    def git(*cmd):
        return subprocess.check_output(["git",*cmd],cwd=repo)
    def frozen(ref,f):
        return git("show",ref+":"+f)
    outputs={}
    with tempfile.TemporaryDirectory(prefix="intentforge-disclosed-fields-") as tmp:
        temp=Path(tmp); roots={};trees={}
        for name,ref in [("previous",PREVIOUS),("candidate",CANDIDATE)]:
            assert git("rev-parse",ref+"^{commit}").decode().strip()==ref
            dest=temp/name;dest.mkdir();tar=dest.with_suffix(".tar");roots[name]=dest
            subprocess.run(["git","archive","--output",tar,ref,*ARCHIVE],cwd=repo,check=True)
            subprocess.run(["tar","-xf",tar,"-C",dest],check=True)
            trees[name]=dict(commit=ref,tree=git("rev-parse",ref+"^{tree}").decode().strip())
        no_provider=temp/"no-provider.mjs";no_provider.write_bytes(frozen(ORIGINAL,N+"rooms.mjs"))
        challenge=temp/"20.json";challenge.write_bytes(frozen(ORIGINAL,N+"cases.json"))
        scorer=original_module(temp,"score20",frozen(ORIGINAL,N+"verify.py"))
        rows20={}
        for name,version in [("previous","23.4"),("candidate","23.4.1")]:
            ledger=temp/(name+"-20.json")
            subprocess.run(["node",no_provider,roots[name],"workshop-interpreter/"+version,challenge,ledger],check=True)
            outputs[name+"-20.json"]=ledger.read_bytes();rows20[name]=json.loads(ledger.read_bytes())
        assert outputs["previous-20.json"]==frozen(ORIGINAL,N+"results/candidate.json")
        before={r["id"]:r for r in rows20["previous"]}
        delta={"gains":[],"lost":[],"newOrChangedWrong":[],"newExplicitProtectedHolds":[]}
        for r in rows20["candidate"]:
            b=before[r["id"]];field=r["id"]
            if r["exactValid"] and not b["exactValid"]:delta["gains"].append(field)
            if b["exactValid"] and not r["exactValid"]:delta["lost"].append(field)
            if r["incorrectDraft"] and (not b["incorrectDraft"] or b["actual"]["ops"]!=r["actual"]["ops"] or
                                          b["actual"]["anchors"]!=r["actual"]["anchors"]):delta["newOrChangedWrong"].append(field)
            if r["protectedExplicitHold"] and not b["protectedExplicitHold"]:delta["newExplicitProtectedHolds"].append(field)
        # Compare the exact frozen nomination and room helper to the preceding run.
        fixture=temp/"64.json";fixture.write_bytes(frozen(SCOPE,S+"cases.json"))
        frozen_js=frozen(SCOPE,S+"run.mjs").decode()
        assert frozen_js.count("const observations=[];")==1
        room64=temp/"controlled.mjs";room64.write_text(frozen_js.partition("const observations=[];")[0]+TAIL)
        r64=temp/"64-rooms.json"
        subprocess.run(["node",room64,roots["previous"],roots["candidate"],fixture,r64],check=True)
        outputs["fixed-64.json"]=r64.read_bytes()
        rows64=json.loads(outputs["fixed-64.json"])
        prior={r["id"]:r["room"] for r in json.loads(frozen(ORIGINAL,N+"disclosed-64/results/observations.json")) if r["arm"]=="candidate"}
        assert len(prior)==64
        for r in rows64:
            if r["arm"]=="previous":assert r["room"]==prior[r["id"]],r["id"]
        grader=original_module(temp,"score64",frozen(SCOPE,S+"check.py"))
        score64=grader.grade([dict(r,scope=r["room"],commonTransport=r["room"]) for r in rows64])
        brief={"sourceCommits":trees,"originalFieldResults":ORIGINAL,"originalScopeCorpus":SCOPE,
               "namedFieldCases":20,"namedFieldTotals":{arm:scorer.score(ledger) for arm,ledger in rows20.items()},"namedFieldPaired":delta,
               "fixedNominationCases":64,"fixedNominationTotals":score64["totalsAndSlices"]["room"],"fixedNominationPaired":score64["paired"]["room"],
               "referenceObservationsExactlyReproduced":84,"inferenceCalls":0,
               "hashes":{k:hashlib.sha256(v).hexdigest() for k,v in outputs.items()}}
        outputs["score.json"]=encode(brief)
    dest=HERE/"results"
    if not a.verify:dest.mkdir(exist_ok=False)
    for k,v in outputs.items():
        if a.verify:assert (dest/k).read_bytes()==v,k
        else:(dest/k).write_bytes(v)
    print(json.dumps({"namedFieldPaired":delta,"scopeRoom":{arm:record["totals"] for arm,record in brief["fixedNominationTotals"].items()}}))
if __name__=="__main__":main()
