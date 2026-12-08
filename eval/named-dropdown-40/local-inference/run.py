"""Single pinned local collection or credential-free byte-checked room replay of disclosed 40 cases."""
import argparse,collections,hashlib,importlib.util,json,shutil,subprocess,sys,tempfile
from pathlib import Path
P=Path(__file__).resolve().parent;ST=P.parent;REPO=ST.parents[1]
PRE="5c17e6ef60321b4a890faf84ff53ce27b3ecc36a"
ARMS={"reference":("ac7fd72d109f89cbb8ee812fc7d91960cd483f0f","workshop-interpreter/23.4"),
      "candidate":("0f5e037cc6a458f865d74f71d8226011b3d8a171","workshop-interpreter/23.4.1")}
def sha(data):return hashlib.sha256(data).hexdigest()
def enc(value):return (json.dumps(value,indent=2,sort_keys=True,ensure_ascii=False)+"\n").encode()
def lines(path):return [json.loads(s) for s in path.read_text().splitlines() if s.strip()]
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out",type=Path);p.add_argument("--replay",action="store_true");p.add_argument("--collect",action="store_true")
    p.add_argument("--port",type=int);p.add_argument("--launch",action="store_true");p.add_argument("--server",type=Path);p.add_argument("--model-dir",type=Path)
    a=p.parse_args(); assert sum(map(bool,(a.replay,a.collect,a.launch)))==1
    if a.launch:
        assert a.out and a.server and a.model_dir and 0<a.port<65536 and not a.out.exists()
        # Reuse the hash-pinned macOS sleep guard, shard/binary checks, bind/health/PID checks and offline server flags.
        with tempfile.TemporaryDirectory(prefix="intentforge-local-field-server-") as td:
            t=Path(td); shared=REPO/"eval/source-intent-300"
            for f in ["collect.py","identity.json"]:shutil.copy(shared/f,t/f)
            code="import {spawnSync} from 'node:child_process'; const result=spawnSync("+json.dumps(sys.executable)+",["+json.dumps(str(P/"run.py"))+",'--collect','--out',process.argv[2],'--port',process.argv[3]],{stdio:'inherit'});process.exitCode=result.status??1;\n"
            (t/"collect.mjs").write_text(code)
            subprocess.run([sys.executable,"-B",t/"collect.py","--server",a.server,"--model-dir",a.model_dir,"--out",a.out,"--port",str(a.port)],check=True)
        return
    assert a.replay or (a.out and a.port and 0<a.port<65536 and not a.out.exists())
    mode="collect" if a.collect else "replay"
    with tempfile.TemporaryDirectory(prefix="intentforge-room-native40-") as td:
        t=Path(td);work=a.out.resolve() if a.collect else t/"replay";work.mkdir(exist_ok=False)
        if a.replay:shutil.copy(P/"results/requests.ndjson",work/"archived.ndjson")
        git=lambda *cmd:subprocess.check_output(["git",*cmd],cwd=REPO)
        original=git("show",PRE+":eval/named-dropdown-40/rooms.mjs").decode()
        def change(s,find,replace,n=1):
            assert s.count(find)==n,find
            return s.replace(find,replace)
        src=change(original,"const cases=JSON.parse",'import {startCase,finishCase,roomProvider} from "./provider.mjs";\nconst cases=JSON.parse')
        src=change(src,"let app=createApp(store,{interpreterRevision:revision});",
                   "const opts={interpreterRevision:revision,provider:roomProvider()};let app=createApp(store,opts);")
        src=change(src,"app=createApp(store,{interpreterRevision:revision});","app=createApp(store,opts);",2)
        src=change(src,"assert.deepEqual(prop.inference.attempts,[]);","assert(Array.isArray(prop.inference.attempts) && prop.inference.attempts.length<=2);")
        src=change(src,"return {id,role,afterHumanApproval","return {id,role,persistedInferenceAttempts:prop?.inference.attempts?.length??0,afterHumanApproval")
        src=change(src,"let actual;","startCase(input.id);let actual;")
        src=change(src,"correctGrounding:grounded});","correctGrounding:grounded});finishCase(rows.at(-1));")
        (t/"rooms.mjs").write_text(src);shutil.copy(P/"provider.mjs",t/"provider.mjs")
        (t/"cases.json").write_bytes(git("show",PRE+":eval/named-dropdown-40/cases.json"))
        manifests=json.loads(git("show",PRE+":eval/named-dropdown-40/manifest.json"))
        assert sha((t/"cases.json").read_bytes())==manifests["hashes"]["cases.json"]
        outputs={};rows={}
        for arm,(ref,revision) in ARMS.items():
            rt=t/arm;rt.mkdir();archive=t/(arm+".tar")
            subprocess.run(["git","archive","--output",archive,ref,"server","packages","worker","package.json"],cwd=REPO,check=True)
            subprocess.run(["tar","-xf",archive,"-C",rt],check=True)
            f=work/(arm+".json")
            subprocess.run(["node",t/"rooms.mjs",rt,revision,t/"cases.json",f,mode,work,REPO,str(a.port or 0)],check=True)
            outputs[arm+".json"]=f.read_bytes();rows[arm]=json.loads(f.read_bytes())
        req=lines(work/("requests.ndjson" if a.collect else "archived.ndjson"))
        prefix=ST/"results"
        raw={arm:json.loads((prefix/(arm+".json")).read_bytes()) for arm in ARMS}
        summary={}
        for arm in ARMS:
            old={r["id"]:r for r in raw[arm]}
            observations=rows[arm];assert len(observations)==len(old)==40
            summary[arm]={}
            for kind in ["valid","protected"]:
                sub=[r for r in observations if r["expected"]==kind];assert len(sub)==20
                would=[r for r in sub if old[r["id"]]["wouldNeedProvider"]]
                summary[arm][kind]={"total":len(sub),"exactAppliedAndRegistered":sum(r["exactValid"] for r in sub),
                 "wrongDraftIds":[r["id"] for r in sub if r["incorrectDraft"]],"previous503":len(would),
                 "exactAmongPrevious503":sum(r["exactValid"] for r in would),
                 "httpAndCode":dict(collections.Counter(str(r["actual"].get("httpStatus"))+"/"+str(r["actual"].get("code")) for r in sub)),
                 "harnessErrors":sum(r["actual"]["kind"]=="harness_error" for r in sub),
                 "sqliteVerified":sum(r["actual"].get("reopenedAndAttributed") is True for r in sub)}
        before={r["id"]:r for r in rows["reference"]}
        new=[];lost=[];gain=[]
        for r in rows["candidate"]:
            old=before[r["id"]]
            if r["incorrectDraft"] and (not old["incorrectDraft"] or r["actual"]["ops"]!=old["actual"]["ops"] or r["actual"]["anchors"]!=old["actual"]["anchors"]):new.append(r["id"])
            if r["exactValid"] and not old["exactValid"]:gain.append(r["id"])
            if old["exactValid"] and not r["exactValid"]:lost.append(r["id"])
        physical=[r for r in req if r["event"]=="reply"];reservations=[r for r in req if r["event"]=="reserved"]
        assert len(physical)==len(reservations) and all(sha(r["bodyJson"].encode())==r["bodySha256"] for r in req)
        assert len(physical)<=30
        stats=[]
        for arm in ARMS:stats.extend(lines(work/(arm+"-slots.ndjson")))
        dispatch=[d for r in stats for d in r["attempts"]]
        assert len(stats)==80
        lat=sorted(r["latencyMs"] for r in physical);middle=lambda v:(v[(len(v)-1)//2]+v[len(v)//2])/2 if v else None
        matched=sum(d["originArm"]!=r["arm"] for r in stats for d in r["attempts"])
        report={"method":"Single post-score local collection; fixed synthetic IDs, real room policies and separately scoped SQLite, no production mutation.",
          "armSources":ARMS,"model":"qwen2.5-7b-instruct-q4_k_m","armTotals":summary,"outcomes":80,"scheduledRoomCases":40,
          "physicalCalls":len(physical),"logicalDispatches":len(dispatch),"matchedExactBodyAndIndex":matched,
          "physicalErrors":sum("error" in r for r in physical),"failedReservations":sum(r["event"]=="reservation-failed" for r in req),
          "physicalLatencyMs":{"median":middle(lat),"min":min(lat,default=None),"max":max(lat,default=None)},
          "localUsage":{"promptTokens":sum(r.get("raw",{}).get("usage",{}).get("prompt_tokens",0) for r in physical),
                        "completionTokens":sum(r.get("raw",{}).get("usage",{}).get("completion_tokens",0) for r in physical)},
          "gainIds":gain,"lostIds":lost,"newWrongIds":new,"hostedCalls":0}
        outputs["score.json"]=enc(report)
        if a.collect:(work/"score.json").write_bytes(outputs["score.json"])
        else:
            for n,bytes_ in outputs.items():assert (P/"results"/n).read_bytes()==bytes_,n
            for arm in ARMS:
                measured=lines(P/"results"/(arm+"-slots.ndjson"));replayed=lines(work/(arm+"-slots.ndjson"))
                assert len(measured)==len(replayed)==40
                for old,new_slot in zip(measured,replayed):
                    for key in ["id","arm","checkedReservations","outcome"]:assert old[key]==new_slot[key]
                    assert [(i["index"],i["bodySha256"],i["originArm"]) for i in old["attempts"]]==[(i["index"],i["bodySha256"],i["originArm"]) for i in new_slot["attempts"]]
        print(enc(report).decode())
if __name__=="__main__":main()
