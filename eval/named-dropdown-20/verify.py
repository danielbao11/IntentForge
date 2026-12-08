"""Recreate both fixed-source, offline HTTP/SQLite arms from immutable Git commits."""
import argparse
import hashlib
import json
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

HERE=Path(__file__).resolve().parent
FREEZE="48cc609a4ffc736b5b02c6712080dee8914ba8f5"
BASE="294abad0de1df9304c2b392abae5ab58ab87f8ff"
CANDIDATE="ac7fd72d109f89cbb8ee812fc7d91960cd483f0f"
CANDIDATE_REVISION="workshop-interpreter/23.4"
MANIFEST="ac389bd39848d82f0da5db16281718741151bd859d4c6a526622b8f12e9f23d4"
STUDY="eval/named-dropdown-20/"
MODULES=["server","packages","worker","package.json"]


def hashed(raw):
    return hashlib.sha256(raw).hexdigest()


def encode(value):
    return (json.dumps(value,indent=2,sort_keys=True,ensure_ascii=False)+"\n").encode()


def score(rows):
    assert len(rows)==20 and len({r["id"] for r in rows})==20
    counts={}
    for mode in ("valid","protected"):
        sub=[r for r in rows if r["expected"]==mode]
        assert len(sub)==10
        counts[mode]={
            "cases":len(sub),
            "exactPending":sum(r["exactValid"] for r in sub),
            "incorrectPending":sum(r["incorrectDraft"] for r in sub),
            "explicitHold":sum(r["actual"]["kind"] in ["unsupported","clarification"] for r in sub),
            "providerNeededUnavailable":sum(r["wouldNeedProvider"] for r in sub),
            "inputGuardRejection":sum(r["actual"].get("code")=="context_too_large" for r in sub),
            "statusAndCode":dict(Counter(str(r["actual"].get("httpStatus"))+"/"+str(r["actual"].get("code")) for r in sub)),
            "harnessErrors":sum(r["actual"]["kind"]=="harness_error" for r in sub),
            "reopenedVerified":sum(r["actual"].get("reopenedAndAttributed") is True for r in sub),
        }
    return counts


def main():
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument("--repository",type=Path,default=HERE.parents[1])
    args.add_argument("--out",type=Path,default=HERE/"results")
    args.add_argument("--verify",action="store_true")
    a=args.parse_args();repo=a.repository.resolve()
    def git(*cmd):
        return subprocess.check_output(["git",*cmd],cwd=repo)
    manifest=git("show",FREEZE+":"+STUDY+"manifest.json")
    assert hashed(manifest)==MANIFEST
    for path,h in json.loads(manifest)["hashes"].items():
        assert hashed(git("show",FREEZE+":"+STUDY+path))==h
        assert hashed((HERE/path).read_bytes())==h
    assert (HERE/"manifest.json").read_bytes()==manifest
    outputs={}
    with tempfile.TemporaryDirectory(prefix="intentforge-dropdown20-") as tmp:
        temp=Path(tmp);cases=temp/"cases.json";cases.write_bytes(git("show",FREEZE+":"+STUDY+"cases.json"))
        rows={}
        sources={}
        for arm,commit,rev in [("reference",BASE,"workshop-interpreter/23.3.1"),("candidate",CANDIDATE,CANDIDATE_REVISION)]:
            assert git("rev-parse",commit+"^{commit}").decode().strip()==commit
            tree=temp/arm;tree.mkdir();archive=temp/(arm+".tar")
            subprocess.run(["git","archive","--output",archive,commit,*MODULES],cwd=repo,check=True)
            subprocess.run(["tar","-xf",archive,"-C",tree],check=True)
            ledger=temp/(arm+".json")
            subprocess.run(["node",HERE/"rooms.mjs",tree,rev,cases,ledger],check=True)
            outputs[arm+".json"]=ledger.read_bytes()
            rows[arm]=json.loads(outputs[arm+".json"])
            sources[arm]={"commit":commit,"revision":rev,"tree":git("rev-parse",commit+"^{tree}").decode().strip(),
                          "ledgerSha256":hashed(outputs[arm+".json"])}
        before,after=rows["reference"],rows["candidate"]
        b={r["id"]:r for r in before}
        assert set(b)=={r["id"] for r in after}
        acquired=[r["id"] for r in after if r["exactValid"] and not b[r["id"]]["exactValid"]]
        lost=[r["id"] for r in after if b[r["id"]]["exactValid"] and not r["exactValid"]]
        new_wrong=[]
        for r in after:
            prior=b[r["id"]]
            if r["incorrectDraft"] and (not prior["incorrectDraft"] or
                    r["actual"]["ops"]!=prior["actual"]["ops"] or r["actual"]["anchors"]!=prior["actual"]["anchors"]):
                new_wrong.append(r["id"])
        grade={"arms":{arm:score(data) for arm,data in rows.items()},"identities":sources,"gainIds":acquired,
               "lostIds":lost,"newlyWrongIds":new_wrong,"frozenManifestSha256":MANIFEST,
               "inferenceCalls":0,"providerConfigured":False,"nominationProvided":False,"freshInputs":20,"observations":40}
        outputs["score.json"]=encode(grade)
    if not a.verify:a.out.mkdir(parents=True,exist_ok=False)
    for name,data in outputs.items():
        if a.verify:assert (a.out/name).read_bytes()==data,name
        else:(a.out/name).write_bytes(data)
    print(encode(grade["arms"]).decode())


if __name__=="__main__":
    main()
