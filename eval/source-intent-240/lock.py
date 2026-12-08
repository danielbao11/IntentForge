"""Lock a prior case preregistration, a committed historical verdict and three exact runtimes."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path, PurePosixPath
import re
import runpy
import subprocess

HERE = Path(__file__).resolve().parent
STUDY = "eval/source-intent-240"
PREVIOUS_STUDY = "eval/interpreter-transfer-840"
RETAINED = "51650f2aadfe65e4b37491a0e8294b447f3f93bc"
FIRST_RESULTS = "273184860088ee13e351707894b815fd677c4d30"
PRODUCTION = "0f875bbb6fe11d8189fc02d7d8dad0e31529e8f8"
GATES = {
    "full4320", "full144", "fullLegacy732", "allFrozenBaselinesReproduced",
    "zeroNewOrChangedWrongAcrossComparators", "zeroLostExactAcrossComparators",
    "zeroProposalsOnProtectedControls", "legacyPreservedAcrossComparators", "controlledChecksPassed",
}
REQUIRED_CORPUS = {"inputs.json", "expected.json", "groups.json", "guard-ids.json", "DESIGN.md",
                   "independent.py", "test_scorer.py", "author.py", "freeze.py", "situations.txt"}
DRIVER = {"REPRODUCTION.md", "collect.py", "study.mjs", "runner.mjs", "collect.mjs", "replay.mjs", "grade.py","report.py","verify.py","lock.py"}
OUTPUTS = {"identity.json", "outcomes.ndjson", "physical-responses.ndjson", "run.json", "score.json", "result-hashes.json"}

def require(condition, message):
    if not condition:
        raise ValueError(message)

def digest(data):
    return sha256(data).hexdigest()

def safe_relative(name):
    require(isinstance(name, str) and name and "\\" not in name and ":" not in name, "Unsafe artifact path")
    relative = PurePosixPath(name)
    require(bool(relative.parts) and not relative.is_absolute() and name == str(relative) and
            not any(p in {".", "..", ".git"} for p in relative.parts), f"Unsafe artifact path {name}")
    return name

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ("corpus","manifest","candidate","historical"):
        parser.add_argument("--" + argument, required=True)
    parser.add_argument("--repo", type=Path, default=HERE.parent.parent)
    parser.add_argument("--historical-source", default="HEAD", help="Combined commit containing the scored historical receipt and final drivers")
    args = parser.parse_args()
    repo = args.repo.resolve()
    def git(*cmd):
        return subprocess.check_output(["git","-C",str(repo),*cmd])
    def oid(ref):
        require(ref == "HEAD" or re.fullmatch("[0-9a-f]{40}", ref), "Use a full immutable Git commit or HEAD")
        return git("rev-parse","--verify",ref+"^{commit}").decode().strip()
    def blob(ref, path):
        return git("cat-file","blob",ref+":"+safe_relative(path))
    def tracked(ref):
        files = {}
        for entry in git("ls-tree","-rz","--full-tree",ref,"--",STUDY+"/").split(b"\x00"):
            if not entry:
                continue
            metadata,filename = entry.split(b"\t",1)
            mode,kind,_ = metadata.split()
            require(kind==b"blob" and mode in {b"100644",b"100755"}, "Unexpected nonregular study artifact")
            rel = filename.decode().removeprefix(STUDY+"/")
            files[safe_relative(rel)] = filename.decode()
        return files
    def checked_disk(path,expected_bytes):
        local = repo / safe_relative(path)
        require(not local.is_symlink() and local.resolve().is_relative_to(repo) and local.is_file(), "Invalid local artifact: "+path)
        require(local.read_bytes() == expected_bytes, "Working copy differs from its immutable archive: "+path)
        return digest(expected_bytes)
    require(re.fullmatch("[0-9a-f]{64}",args.manifest),"Invalid preregistered manifest hash")
    cases_commit=oid(args.corpus); evidence_commit=oid(args.historical_source); candidate=oid(args.candidate)
    require(candidate not in {RETAINED,PRODUCTION},"Candidate must be distinct")
    for parent in (cases_commit,candidate,RETAINED,FIRST_RESULTS):
        subprocess.run(["git","-C",str(repo),"merge-base","--is-ancestor",parent,evidence_commit],check=True)
    study=repo/STUDY
    require(not (study/"identity.json").exists(),"An identity already exists")
    original_files=tracked(cases_commit); final_files=tracked(evidence_commit)
    require(not OUTPUTS.intersection(final_files),"Precollection commit contains results or a previous lock")
    require(DRIVER|{"manifest.json","historical.json"} <= set(final_files), "Incomplete committed driver or evidence")
    manifest_bytes=blob(cases_commit,STUDY+"/manifest.json");manifest=json.loads(manifest_bytes)
    require(digest(manifest_bytes)==args.manifest, "Manifest differs from supplied preregistration hash")
    require(manifest.get("inputs")==240 and manifest.get("observationsRequired")==720
            and manifest.get("authoredSituations")==40 and manifest.get("frames")==120
            and manifest.get("protectedControls")==96 and manifest.get("kindCounts")=={"proposal":144,"clarification":48,"unsupported":48},
            "Incorrect cohort size or preregistered case mix")
    require(isinstance(manifest.get("hashes"),dict) and REQUIRED_CORPUS<=set(manifest["hashes"]), "Missing frozen case or scorer artifact")
    for path,wanted in {"manifest.json":args.manifest,**manifest["hashes"]}.items():
        safe_relative(path)
        require(path in original_files and path in final_files and re.fullmatch("[0-9a-f]{64}",wanted), "Missing preregistered artifact "+path)
        committed=blob(cases_commit,STUDY+"/"+path)
        require(digest(committed)==wanted and committed==blob(evidence_commit,STUDY+"/"+path), "Case artifact changed since preregistration: "+path)
    frozen={name:checked_disk(path,blob(evidence_commit,path)) for name,path in final_files.items()}
    historical_bytes=blob(evidence_commit,STUDY+"/historical.json")
    require(Path(args.historical).read_bytes()==historical_bytes,"Historical receipt must exactly match committed evidence")
    history=json.loads(historical_bytes)
    old_bytes=blob(RETAINED,PREVIOUS_STUDY+"/identity.json");old=json.loads(old_bytes)
    checked_disk(PREVIOUS_STUDY+"/identity.json",old_bytes)
    checked_disk(PREVIOUS_STUDY+"/verify.py",blob(RETAINED,PREVIOUS_STUDY+"/verify.py"))
    require(old["previousSha"]==PRODUCTION and old["runtime"]["runtimeVersion"]=="b13043" and
            old["runtime"]["serverBinarySha256"]=="4f93ed7028b726f0df2db407d81621d939c7afff92625abd48ae1bba8f74bed6", "Previous runtime settings changed")
    verifier=runpy.run_path(str(repo/PREVIOUS_STUDY/"verify.py"))
    arms={"previous":PRODUCTION,"retained":RETAINED,"candidate":candidate}
    trees={arm:git("rev-parse",commit+"^{tree}").decode().strip() for arm,commit in arms.items()}
    require(len({blob(commit,"worker/model-input.ts") for commit in arms.values()})==1, "Arms differ in model input or sampling")
    graphs={arm:verifier["graph_hash"](verifier["interpreter_sources"](repo,commit)) for arm,commit in arms.items()}
    require(graphs["retained"]!=graphs["candidate"] and graphs["candidate"]==history.get("candidateSourceGraphSha256"), "Tested and scheduled source graphs differ")
    require(re.fullmatch("[0-9a-f]{40}",history.get("runtimeCommit","")) and history.get("revision")=="workshop-interpreter/23.1" and history.get("runtimeCommit")==candidate, "Missing historical runtime identity")
    require(history.get("historicalPreservationPassed") is True and history.get("controlledPreservationPassed") is True, "Historical release condition failed")
    gates=history.get("gates")
    require(isinstance(gates,dict) and GATES<=set(gates) and all(value is True for value in gates.values()),"Missing or failed historical release gate")
    require(history.get("primary",{}).get("cases")==4320 and history.get("legacy",{}).get("cases")==732 and history.get("disclosed144",{}).get("cases")==144,"Historical denominators missing")
    first_path="eval/source-intent-144/"
    first=json.loads(blob(FIRST_RESULTS, first_path+"identity.json"))
    require(first["sourceCommits"]["candidate"]==RETAINED and first["sourceGraphs"]["candidate"]==graphs["retained"],
            "Retained arm differs from the original 144 source graph")
    first_hashes=json.loads(blob(FIRST_RESULTS,first_path+"result-hashes.json"))
    first_files={key:digest(blob(FIRST_RESULTS,first_path+key)) for key in ("identity.json","result-hashes.json","outcomes.ndjson","physical-responses.ndjson")}
    for key,wanted in first_files.items():
        require(digest(blob(evidence_commit,first_path+key))==wanted, "Original 144 archive changed: "+key)
        checked_disk(first_path+key,blob(FIRST_RESULTS,first_path+key))
    require(history.get("disclosed144",{}).get("sourceDigests",{}).get("outcomes.ndjson")==first_hashes["outcomes.ndjson"] and
            history.get("disclosed144",{}).get("sourceDigests",{}).get("physical-responses.ndjson")==first_hashes["physical-responses.ndjson"],
            "Historical verdict did not replay the original 144 outcomes and native receipts")
    shared={**old["sharedHashes"], **{first_path+k:v for k,v in first_files.items()}}
    for path,wanted in shared.items():
        source=blob(FIRST_RESULTS if path.startswith(first_path) else RETAINED,path)
        require(digest(source)==wanted and source==blob(evidence_commit,path), "Archived helper changed: "+path)
        checked_disk(path,source)
    identity=dict(study="source-intent-240/v1",sourceCommits=arms,sourceTrees=trees,sourceGraphs=graphs,
          revisions={"previous":"workshop-interpreter/18.1","retained":"workshop-interpreter/23","candidate":"workshop-interpreter/23.1"},
          preregistration=cases_commit,studyCommit=evidence_commit,manifestSha256=args.manifest,model=old["model"],settings=old["settings"],runtime=old["runtime"],
          frozenHashes=frozen,sharedHashes=shared,historicalReceiptSha256=digest(historical_bytes),perArmCaseMaximum=2,ceiling=1440,
          createdUtc=datetime.now(timezone.utc).isoformat())
    with (study/"identity.json").open("x") as out:
        json.dump(identity,out,indent=2,sort_keys=True);out.write("\n")
    print("Locked source trees",trees,"and runtime graphs",graphs)
if __name__=="__main__":
    main()
