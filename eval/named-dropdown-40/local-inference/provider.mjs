// Provider for isolated local rooms, with the shipped input and reservation checks.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
const [root,revision,,,mode,work,repo,port]=process.argv.slice(2);
const load=(dir,p)=>import(pathToFileURL(join(resolve(dir),p)));
const {checkBindingInput,bindingInput,attemptReservation}=await load(root,"worker/model-input.ts");
const {reserveAttempt}=await load(root,"server/store.ts");
const {createLocalStore}=await load(root,"server/local-store.ts");
const {loopback}=await load(repo,"eval/price-transfer-17/local.mjs");
const {nativeReply}=await load(repo,"eval/interpreter-resolution-300/study.mjs");
const arm=revision.endsWith("/23.4")?"reference":"candidate";
const model="qwen2.5-7b-instruct-q4_k_m";
const sha=s=>createHash("sha256").update(s).digest("hex");
const before=new Map(); let current;
const ledger=join(work,"requests.ndjson");
const active=mode==="collect",meter=active?createLocalStore(join(work,"quota.sqlite")):null;
const resfile=active?ledger:join(work,"archived.ndjson");
assert(["collect","replay"].includes(mode));
if(existsSync(resfile))for(const line of readFileSync(resfile,"utf8").trim().split("\n").filter(Boolean)){
 const item=JSON.parse(line);if(item.event==="reply"||item.event==="reservation-failed")before.set(item.caseId+"/"+item.index+"/"+item.bodySha256,item);
}
const append=(file,obj)=>appendFileSync(join(work,file),JSON.stringify(obj)+"\n",{mode:0o600});
if(active){assert.deepEqual((await loopback(Number(port),"/v1/models")).data.map(x=>x.id),[model]);}
export function startCase(id){
  current={id,uuid:0,index:0,attempts:[],started:performance.now(),allReservations:0};
  // Stable synthetic UUIDs make two separately authorized room contexts comparable.
  // Real session secrets still come from node:crypto.randomBytes and stay inside the room.
  Object.defineProperty(crypto,"randomUUID",{configurable:true,value:()=>{
    const h=sha("field-local-experiment/"+id+"/"+(++current.uuid));
    return h.slice(0,8)+"-"+h.slice(8,12)+"-4"+h.slice(13,16)+"-a"+h.slice(17,20)+"-"+h.slice(20,32);
  }});
}
export function finishCase(observation){
  const k=current;
  append(arm+"-slots.ndjson",{id:k.id,arm,attempts:k.attempts,checkedReservations:k.allReservations,outcome:observation.actual.kind,
    ...(active?{roomElapsedMs:Math.round((performance.now()-k.started)*10)/10}:{})});
}
export function roomProvider(){let staged;return {model,supportsReadbacks:true,
  checkInput(system,user){
    checkBindingInput(system,user);
    const body={...bindingInput(system,user),model,seed:2026120703,stream:false};
    staged={body,bodyJson:JSON.stringify(body)};
  },
  async reserve(room,actor){
    assert(staged);const k=current;assert(++k.index<=2);k.allReservations++;
    const h=sha(staged.bodyJson);const key=k.id+"/"+k.index+"/"+h;
    const previous=before.get(key);
    if(previous){
      assert.equal(previous.bodyJson,staged.bodyJson);
      if(previous.event==="reservation-failed")throw Error(previous.reason);
      staged.reference=previous;staged.reserved=true;return;
    }
    assert(active,"Missing recorded body at "+key);
    try{reserveAttempt(meter,room,actor,attemptReservation);}
    catch(err){
      append("requests.ndjson",{event:"reservation-failed",arm,caseId:k.id,index:k.index,bodySha256:h,bodyJson:staged.bodyJson,reason:err.message});
      throw err;
    }
    staged.started=performance.now();staged.iso=new Date().toISOString();staged.reserved=true;
    append("requests.ndjson",{event:"reserved",arm,caseId:k.id,index:k.index,bodySha256:h,bodyJson:staged.bodyJson,startedUtc:staged.iso});
  },
  async run(system,user){
    assert(staged?.reserved);const s=staged;staged=undefined;
    assert.equal(s.bodyJson,JSON.stringify({...bindingInput(system,user),model,seed:2026120703,stream:false}));
    const k=current,h=sha(s.bodyJson),key=k.id+"/"+k.index+"/"+h;
    if(s.reference){
      const v=s.reference;
      k.attempts.push({index:k.index,bodySha256:h,originArm:v.arm,handling:v.arm===arm?"recorded-own":"matched-other"});
      if(v.error)throw Error(v.error);return nativeReply(v.raw,model);
    }
    assert(active);
    let raw,error;
    try{raw=await loopback(Number(port),"/v1/chat/completions",s.body);}catch(err){error=String(err);}
    const evidence={event:"reply",arm,caseId:k.id,index:k.index,bodySha256:h,bodyJson:s.bodyJson,startedUtc:s.iso,finishedUtc:new Date().toISOString(),
      latencyMs:Math.round((performance.now()-s.started)*10)/10,...(error?{error}:{raw})};
    append("requests.ndjson",evidence);before.set(key,evidence);
    k.attempts.push({index:k.index,bodySha256:h,originArm:arm,handling:"physical"});
    if(error)throw Error(error);
    return nativeReply(raw,model);
  }};}
