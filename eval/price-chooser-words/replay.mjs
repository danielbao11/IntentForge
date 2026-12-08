/** Compare contributor-selected prices on all supported price requests in both disclosed corpora. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const here=dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2);
const option=(n,f)=>args.includes(n)?args[args.indexOf(n)+1]:f;
const repo=resolve(option("--repo",join(here,"../..")));
const earlier="7070d923f7283efddef9756eb6c08bdb3b4cf4d3";
const reviewed=option("--runtime",readFileSync(join(here,"source.txt"),"utf8").trim());
const destination=option("--output",join(here,"results.json"));
const sha=b=>createHash("sha256").update(b).digest("hex");
function git(...arg){return execFileSync("git",["-C",repo,...arg],{maxBuffer:20*1024*1024});}
function blob(ref,path,hash){const bytes=git("show",ref+":"+path);if(hash)assert.equal(sha(bytes),hash,path);return bytes;}
function verifyBytes(path,expected){const bytes=readFileSync(path);assert.equal(sha(bytes),expected,path);return JSON.parse(bytes);}
const previousSources=option("--receipts",join(repo,"eval"));
const subsets={
  "600":verifyBytes(join(previousSources,"structured-recovery-314/legacy-price.json"),"a862440b644615b2c368c965cd92c16fefc79cf34fe894f6b68b02c737f0011c"),
  "720":verifyBytes(join(previousSources,"structured-recovery-378/legacy-price.json"),"e660a172823658cf14694b06335bc0553b8625eac8f02b6248222a73e9f5b4bd"),
};
const study={
  "600":["interpreter-confirmation-600","8f907f3a173a8166a7284884de2a152fc600e34bb27b2639bf00c9478e4eb77a","e473c0dfd04f6bb51a346f7e9cecccff2f541f1078197d66012dd6ae4baf8fd5"],
  "720":["interpreter-transfer-720","6184b821d50f5164304fd72953fce3513d346186c226cdbf1cfb62efca66ceb6","ac220d80086acda454fe13766e4734e43cb59558534e83b68b6072616b4e1b56"],
};
const temp=mkdtempSync(join(tmpdir(),"intentforge-spelled-price-"));
try{
  const harness=blob(earlier,"eval/price-choice-recovery/authority.mjs","8573c70080dec873d411dcbb16607a0839c9badc3db7037c4d0b56329e4c7609");
  const script=join(temp,"authority.mjs");writeFileSync(script,harness);
  const {extractRuntime,attemptChoices}=await import(pathToFileURL(script));
  const result={scope:"Retrospective contributor-selected option, supplied correct source and price",currentRef:reviewed,baselineRef:earlier,corporaRef:earlier,harnessSha256:sha(harness),modelCalls:0,arms:{},deltas:{}};
  for(const [label,ref] of Object.entries({earlier,reviewed})){
    const base=join(temp,label);extractRuntime(repo,ref,base);const arm={};result.arms[label]=arm;
    for(const [key,[folder,ih,eh]] of Object.entries(study)){
      const filename=f=>"eval/"+folder+"/"+f+".json";
      const gold=new Map(JSON.parse(blob(earlier,filename("expected"),eh)).map(e=>[e.id,e]));
      const cases=JSON.parse(blob(earlier,filename("inputs"),ih)).filter(e=>gold.get(e.id)?.op?.target==="priceCents");
      assert.equal(cases.length,135);
      const original=new Map(subsets[key].rows.map(r=>[r.id,r]));
      const rows=await attemptChoices(base,true,cases,gold,(id,offers)=>({offeredFullLiteral:offers.some(o=>o.literal===gold.get(id).evidence.terms[0]&&o.cents===gold.get(id).op.value)}));
      for(const r of rows){
        const term=gold.get(r.id).evidence.terms[0];
        r.fullLiteral=term;r.priorAutomaticMiss=original.has(r.id);
        r.exactWholeChoiceSaved=r.status==="pending exact price"&&r.selectedLiteral===term;
        if(r.exactWholeChoiceSaved)assert.ok(r.offeredFullLiteral);
        if(label==="earlier"&&original.has(r.id))assert.equal(r.exactWholeChoiceSaved,original.get(r.id).pendingTypedDraft,r.id);
      }
      const summary=set=>({count:set.length,exactWithCompleteLiteral:set.filter(r=>r.exactWholeChoiceSaved).length,notSaved:set.filter(r=>!r.exactWholeChoiceSaved).map(r=>r.id)});
      arm[key]={all:summary(rows),priorAutomaticMisses:summary(rows.filter(r=>r.priorAutomaticMiss)),rows};
    }
  }
  for(const key of Object.keys(study)){
    const before=new Map(result.arms.earlier[key].rows.map(r=>[r.id,r]));
    const rows=result.arms.reviewed[key].rows;
    result.deltas[key]={gained:rows.filter(r=>r.exactWholeChoiceSaved&&!before.get(r.id).exactWholeChoiceSaved).map(r=>r.id),
      lost:rows.filter(r=>!r.exactWholeChoiceSaved&&before.get(r.id).exactWholeChoiceSaved).map(r=>r.id)};
  }
  const text=JSON.stringify(result,null,2)+"\n";
  if(args.includes("--verify"))assert.equal(readFileSync(destination,"utf8"),text);else writeFileSync(destination,text,{flag:"wx"});
  console.log(JSON.stringify(Object.fromEntries(Object.entries(result.arms).map(([label,studies])=>[label,Object.fromEntries(Object.entries(studies).map(([key,s])=>[key,[s.all,s.priorAutomaticMisses]]))]))));
}finally{rmSync(temp,{recursive:true,force:true});}
