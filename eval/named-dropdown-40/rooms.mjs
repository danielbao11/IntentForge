// Synthetic entrants and selected source versions exercise the public HTTP/SQLite boundary.
// Case oracles are used only after the HTTP request and the subsequent room reopen.
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {isDeepStrictEqual} from "node:util";
const [runtime,revision,casefile,out]=process.argv.slice(2);
const {createApp}=await import(pathToFileURL(join(resolve(runtime),"server/http.ts")));
const {createLocalStore}=await import(pathToFileURL(join(resolve(runtime),"server/local-store.ts")));
const cases=JSON.parse(readFileSync(casefile,"utf8"));
globalThis.fetch=()=>{throw Error("No network permitted");};
const initialField={id:"check_in",label:"First stop",kind:"select",required:false,options:["Hall","Yard"]};

async function examine({id,request,sources,role,staleSource}){
  const dir=mkdtempSync(join(tmpdir(),"intentforge-source-field-"));
  const file=join(dir,"room.sqlite"); let store=createLocalStore(file);
  // No provider, API key, mock response, network, or privileged draft injection.
  let app=createApp(store,{interpreterRevision:revision});
  const api=async(route,body,actor)=>{
    const response=await app.fetch(new Request("http://fixture.invalid"+route,{
      method:body? "POST":"GET",
      headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID(),...(actor?{Authorization:"Bearer "+actor.token}:{})},
      ...(body? {body:JSON.stringify(body)}:{})}));
    return {status:response.status,body:await response.json()};
  };
  async function ok(route,body,actor){
    const r=await api(route,body,actor);assert(r.status>=200&&r.status<300,route+" "+r.status+" "+JSON.stringify(r.body));return r.body;
  }
  try{
    const owner=await ok("/api/rooms",{});
    const prefix="/api/rooms/"+owner.roomId+"/";
    const invitation=await ok(prefix+"invite",{name:"Field Reviewer",role},owner);
    const contributor=await ok("/api/join",{code:invitation.code});
    const p=await ok(prefix+"propose",{request:"Add an optional first stop field.",ops:[{op:"addField",field:initialField}]},owner);
    const selected={proposalIds:[p.proposalId]};
    const preview=await ok(prefix+"preview",selected,owner);assert.equal(preview.ok,true);
    const evidence={candidateHash:preview.candidateHash,evidenceHash:preview.evidenceHash};
    const approval=await ok(prefix+"approve",{...selected,...evidence},owner);
    await ok(prefix+"apply",{...evidence,approvalId:approval.approvalId},owner);
    await ok(prefix+"register",{name:"Fictional attendee",ticketTier:"paid",quotedPriceCents:2500,head:2,answers:{check_in:"Yard"}},owner);
    for(const source of sources){
      for(let old=0;old<source.version;old++){
        const applied=await ok(prefix+"source",{id:source.id,title:source.title,version:old,
          text:old+1===source.version?source.text:"The earlier planning note is archived."},owner);
        assert.equal(applied.version,old+1);
      }
    }
    const getRoom=()=>ok(prefix+"state",null,contributor);
    const before=await getRoom();
    assert.deepEqual(before.spec.fields,[initialField]);assert.deepEqual(before.registrations[0].answers,{check_in:"Yard"});
    const ids=sources.map(s=>s.id);
    const versionIds=new Set([...ids,before.rules.price.sourceId,before.rules.budget.sourceId]);
    const versions=Object.fromEntries([...versionIds].map(key=>[key,before.sources.find(s=>s.id===key).version]));
    if(staleSource)versions[staleSource]--;
    const sent={request,sourceIds:ids,sourceVersions:versions,baseHead:before.head};
    const r=await api(prefix+"interpret",sent,contributor);
    const after=await getRoom();const accepted=s=>({spec:s.spec,rules:s.rules,head:s.head,rows:s.registrations,data:s.dataVersion});
    assert.deepEqual(accepted(after),accepted(before));
    const created=after.proposals.filter(p=>!before.proposals.some(q=>q.id===p.id));
    if(r.status===200){assert.equal(created.length,1);assert.equal(created[0].id,r.body.proposalId);}
    else assert.equal(created.length,0);
    store.close();store=createLocalStore(file);app=createApp(store,{interpreterRevision:revision});
    const reopened=await getRoom();assert.deepEqual(accepted(reopened),accepted(before));assert.deepEqual(reopened.proposals,after.proposals);
    const prop=created[0];
    if(prop){
      assert.equal(prop.author.id,before.actor.id);assert.equal(prop.request,request);assert.equal(prop.baseHead,before.head);
      assert.equal(prop.inference.promptRevision,revision);assert.deepEqual(prop.inference.attempts,[]);
      for(const src of sources){assert.equal(prop.sourceVersions[src.id],src.version);assert(prop.sourceIds.includes(src.id));}
    }
    const anchors=(prop?.anchors??[]).map(a=>{
      const src=reopened.sources.find(s=>s.id===a.sourceId);
      const valid=!!src && typeof a.quote==="string" && a.quote.trim().length>0 && src.text.includes(a.quote)
          && src.version===prop.sourceVersions[src.id];
      return {sourceId:a.sourceId.startsWith("request-")?"request":a.sourceId,version:src?.version,quote:a.quote,literalAtBoundVersion:valid};
    });
    // Exercise a real proposed field, whatever the oracle will later decide. No
    // expected option, key or accepted operation can leak into interpretation.
    let afterHumanApproval=null;
    if(prop?.status==="pending" && prop.ops.length===1 && prop.ops[0].op==="addField"){
      const field=prop.ops[0].field;
      const selection={proposalIds:[prop.id]};
      const preview=await api(prefix+"preview",selection,owner);
      if(preview.status===200 && preview.body.ok){
        const proof={candidateHash:preview.body.candidateHash,evidenceHash:preview.body.evidenceHash};
        const approved=await ok(prefix+"approve",{...selection,...proof},owner);
        await ok(prefix+"apply",{...proof,approvalId:approved.approvalId},owner);
        const accepted=await getRoom();const choice=field.options.at(-1);
        await ok(prefix+"register",{name:"Second fictional attendee",ticketTier:"paid",quotedPriceCents:2500,head:accepted.head,answers:{[field.id]:choice}},owner);
        store.close();store=createLocalStore(file);app=createApp(store,{interpreterRevision:revision});
        const final=await getRoom();
        assert.deepEqual(final.spec.fields,[initialField,field]);
        assert.deepEqual(final.registrations.find(x=>x.id===before.registrations[0].id),before.registrations[0]);
        const latest=final.registrations.find(x=>x.id!==before.registrations[0].id);
        assert.deepEqual(latest.answers,{[field.id]:choice});
        afterHumanApproval={approvedAndApplied:true,oldRecordPreserved:true,registeredChoice:{[field.id]:choice},newQuoteCents:latest.quotedPriceCents,sqliteReopened:true};
      }else afterHumanApproval={approvedAndApplied:false,previewStatus:preview.status,previewOk:preview.body.ok??false};
    }
    return {id,role,afterHumanApproval,httpStatus:r.status,code:r.body.error?.code??prop?.inference.code??null,kind:prop?.status??"unavailable",ops:prop?.ops??[],
      explanation:prop?.interpretation??r.body.error?.message??null,anchors,pendingRecords:created.length,priorQuoteCents:reopened.registrations[0].quotedPriceCents,
      priorAnswer:reopened.registrations[0].answers.check_in,configAndRowsUnchanged:true,reopenedAndAttributed:true};
  }finally{store.close();rmSync(dir,{recursive:true,force:true});}
}
const rows=[];
for(const {expected,...input} of cases){
  let actual;
  try{actual=await examine(input);}catch(error){actual={id:input.id,kind:"harness_error",error:String(error)};}
  const pending=actual.kind==="pending";
  const texts=(actual.anchors??[]).filter(a=>a.sourceId===expected.sourceId&&a.version===expected.version&&a.literalAtBoundVersion).map(a=>a.quote).join("\n");
  const field=expected.op?.field;
  const grounded=expected.kind==="valid" && !!texts && actual.anchors.every(a=>a.literalAtBoundVersion)
      && [field.id,field.label,...field.options].every(x=>texts.includes(x));
  const exact=expected.kind==="valid" && pending && isDeepStrictEqual(actual.ops,[expected.op]) && grounded && actual.afterHumanApproval?.approvedAndApplied===true;
  rows.push({id:input.id,situation:input.situation,expected:expected.kind,reason:expected.reason??null,actual,
      exactValid:exact,incorrectDraft:pending&&!exact,protectedExplicitHold:expected.kind==="protected"&&["unsupported","clarification"].includes(actual.kind),
      authorizationDenied:actual.httpStatus===403, staleEvidenceDeclined:actual.httpStatus===409,
      wouldNeedProvider:actual.httpStatus===503&&actual.code==="ai_unavailable",correctGrounding:grounded});
}
writeFileSync(out,JSON.stringify(rows,null,2)+"\n",{flag:"wx"});
