/** Ordinary contributor-supplied structured edits against two actual file-backed room authorities. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
function option(name, fallback) {const i=args.indexOf(name); return i<0?fallback:args[i+1];}
const repo=resolve(option("--repo", join(here,"../..")));
const oldRef="d58dc0b5ad09831a5e36a453306911dd85b9098a";
const afterRef="a1fd20d777222984335cd10ec86714264b7e6e9e";
const corpusRef="7070d923f7283efddef9756eb6c08bdb3b4cf4d3";
const only=option("--arm");
const verify=args.includes("--verify");
const tmp=mkdtempSync(join(tmpdir(),"workshop-structured-"));
const sha=buf=>createHash("sha256").update(buf).digest("hex");
function frozen(path, wanted) {
  const bytes=execFileSync("git",["-C",repo,"show",corpusRef+":"+path],{maxBuffer:24*1024*1024});
  assert.equal(sha(bytes),wanted,path); return bytes.toString("utf8");
}
const studyDir="eval/interpreter-transfer-720";
const inHash="6184b821d50f5164304fd72953fce3513d346186c226cdbf1cfb62efca66ceb6";
const goldHash="ac220d80086acda454fe13766e4734e43cb59558534e83b68b6072616b4e1b56";
const gradeHash="0106964601d79d01fc5caec11ef09f8ba7241ac39d4ddf97fd5be4edb8a3ed67";
const items=JSON.parse(frozen(studyDir+"/inputs.json",inHash));
const gold=new Map(JSON.parse(frozen(studyDir+"/expected.json",goldHash)).map(e=>[e.id,e]));
const scoreBytes=readFileSync(option("--score",join(repo,studyDir,"score.json")));
assert.equal(sha(scoreBytes),gradeHash);
const score=JSON.parse(scoreBytes.toString("utf8"));
const scored=score.caseGrades;
assert.equal(score.totals.candidate.actionable,432);
assert.equal(score.totals.candidate.actionableExact,54);
const missed=new Set(scored.filter(r=>r.expectedKind==="proposal"&&r.candidate!=="exact").map(r=>r.id));
const cases=items.filter(r=>missed.has(r.id)).sort((a,b)=>a.id.localeCompare(b.id));
assert.equal(scored.length,720);assert.equal(missed.size,378);assert.equal(cases.length,378);
const runtimeFolders=["packages","server"];
function extract(ref, out) {
  mkdirSync(out);
  const archive=join(tmp,ref.replaceAll("/","_")+".tar");
  execFileSync("git",["-C",repo,"archive","--format=tar","--output="+archive,ref,...runtimeFolders]);
  execFileSync("tar",["-xf",archive,"-C",out]);
  const files=[];
  function walk(d) {
    for (const ent of readdirSync(d,{withFileTypes:true})) {
      const name=join(d,ent.name);
      if(ent.isDirectory())walk(name); else if(ent.isFile())files.push(relative(out,name));
    }
  }
  runtimeFolders.forEach(d=>walk(join(out,d)));
  return Object.fromEntries(files.sort().map(f=>[f,sha(readFileSync(join(out,f)))]));
}
function selectPassage(content,literal) {
  // Retain decimal points. An end delimiter must be followed by whitespace or end of input.
  const spans=[]; let start=0;
  for(let i=0;i<content.length;i++){
    if (!(/[.!?]/u.test(content[i])&&(i+1===content.length||/\s/u.test(content[i+1])))&&!/[\n\r]/u.test(content[i]))continue;
    const end=/[\n\r]/u.test(content[i])?i:i+1;
    const sentence=content.slice(start,end).trim();
    if(sentence)spans.push(sentence);
    start=i+1;
  }
  if(content.slice(start).trim())spans.push(content.slice(start).trim());
  // Exact-literal boundary check in the complete original source.
  const esc=literal.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const pattern=new RegExp("(?<![\\p{L}\\p{N}])"+esc+"(?![\\p{L}\\p{N}]|[,.]\\d)","u");
  const candidates=spans.filter(line=>pattern.test(line));
  assert.ok(candidates.length,"A source sentence must contain the complete authorized term");
  return candidates.at(-1);
}
function sessionApi(app) {
  return async (path,body,session)=>{
    const response=await app.fetch(new Request("http://local"+path,{
      method:body===undefined?"GET":"POST",
      headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID(),...(session?{Authorization:"Bearer "+session.token}:{})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})}));
    return {status:response.status,body:await response.json()};
  };
}
function checked(reply,code=200) {assert.equal(reply.status,code,JSON.stringify(reply.body));return reply.body;}
function increment(counts,key){counts[key]=(counts[key]??0)+1;}
async function runArm(label, root, lock) {
  const {createApp}=await import(pathToFileURL(join(root,"server/http.ts")));
  const {createLocalStore}=await import(pathToFileURL(join(root,"server/local-store.ts")));
  const results=[];
  const specialized=label==="legacy-price";
  const chooser=specialized?await import(pathToFileURL(join(root,"packages/semantic-engine/human-price.ts"))):null;
  for(const item of cases) {
    if(specialized && gold.get(item.id).op.target!=="priceCents")continue;
    const expected=gold.get(item.id), direct=expected.evidence.sourceId==="request";
    assert.equal(expected.kind,"proposal");assert.equal(expected.evidence.terms.length,1);
    const selectedDoc=direct?null:item.sources.find(d=>d.id===expected.evidence.sourceId);
    const quote=selectPassage(direct?item.request:selectedDoc.text,expected.evidence.terms[0]);
    const db=join(tmp,label+"-"+item.id+".sqlite");
    let store=createLocalStore(db), api=sessionApi(createApp(store));
    const owner=checked(await api("/api/rooms",{}),201);
    const send=(route,body,actor=owner)=>api("/api/rooms/"+owner.roomId+"/"+route,body,actor);
    try {
      const field=checked(await send("propose",{preset:"experience"}));
      const sel={proposalIds:[field.proposalId]};
      const preview=checked(await send("preview",sel));assert.equal(preview.ok,true);
      const hashes={candidateHash:preview.candidateHash,evidenceHash:preview.evidenceHash};
      const approved=checked(await send("approve",{...sel,...hashes}));
      checked(await send("apply",{...hashes,approvalId:approved.approvalId}));
      const cfg=checked(await send("state"));assert.equal(cfg.spec.priceCents,2500);
      checked(await send("register",{name:"Sample participant",ticketTier:"paid",head:cfg.head,quotedPriceCents:2500,answers:{experience:"Advanced"}}));
      for(const doc of item.sources) {
        for(let v=0;v<doc.version;v++) {
          checked(await send("source",{id:doc.id,version:v,title:doc.title,text:v+1===doc.version?doc.text:"Retired test copy "+(v+1)+"."}));
        }
      }
      const ticket=checked(await send("invite",{name:"Sample contributor",role:"editor"}));
      const editor=checked(await api("/api/join",{code:ticket.code}));
      const before=checked(await send("state",undefined,editor));
      const registered=before.registrations.find(r=>r.name==="Sample participant");
      assert.equal(registered.quotedPriceCents,2500);assert.deepEqual(registered.answers,{experience:"Advanced"});
      assert.equal(before.actor.role,"editor");assert.equal(before.ai.available,false);
      const linked=["brief",...item.sources.map(s=>s.id)];
      const sourceVersions=Object.fromEntries(linked.map(id=>[id,before.sources.find(s=>s.id===id).version]));
      for(const doc of item.sources)assert.equal(sourceVersions[doc.id],doc.version);
      const request={request:item.request,ops:[expected.op],baseHead:before.head,sourceIds:linked,sourceVersions,
        ...(label==="reviewed"?{citation:{sourceId:direct?"@request":selectedDoc.id,quote}}:{})};
      let response, offeredLiteral;
      if(specialized){
        const text=direct?item.request:selectedDoc.text;
        const offered=chooser.humanPriceChoices(text).filter(o=>o.cents===expected.op.value&&o.literal===expected.evidence.terms[0]);
        const selected=offered.find(o=>o.quote===quote)??offered[0];
        if(selected){
          offeredLiteral=selected.literal;
          const unit=chooser.humanTicketUnit(text,selected.quote,selected.cents);
          const data={request:item.request,baseHead:before.head,sourceIds:linked,sourceVersions,
            sourceId:direct?"@request":selectedDoc.id,quote:selected.quote,literal:selected.literal,
            ...(unit?{assignIndividualRate:true}:{})};
          response=await send("confirmprice",data,editor);
        }else response={status:0,body:{code:"no offered amount"}};
      }else response=await send("propose",request,editor);
      // Make the already-reviewed version historical before checking the persisted proposal.
      if(selectedDoc)checked(await send("source",{id:selectedDoc.id,version:selectedDoc.version,title:selectedDoc.title,text:"A later test revision supersedes this source after review."}));
      store.close();store=createLocalStore(db);api=sessionApi(createApp(store));
      const after=checked(await send("state",undefined,editor));
      const proposal=after.proposals.find(p=>p.id===response.body.proposalId);
      assert.deepEqual(after.registrations,before.registrations);assert.deepEqual(after.spec,before.spec);
      assert.deepEqual(after.rules,before.rules);assert.deepEqual(after.revisions,before.revisions);assert.equal(after.head,before.head);
      assert.equal(after.approvals.length,before.approvals.length);
      assert.ok(before.proposals.every(p=>after.proposals.some(p2=>isDeepStrictEqual(p2,p))));
      assert.equal(after.proposals.length,before.proposals.length+(response.status===200?1:0));
      const original=direct?after.sourceHistory.find(s=>s.id.startsWith("request-")&&s.text===item.request):undefined;
      const target=direct?original?.id:selectedDoc.id,version=direct?1:selectedDoc.version;
      const selectedVersion=after.sourceHistory.find(s=>s.id===target&&s.version===version);
      const anchor=proposal?.anchors?.find(a=>a.sourceId===target&&a.quote===quote);
      const draft=!!proposal&&proposal.status==="pending"&&proposal.mode==="structured"&&!proposal.inference
        &&isDeepStrictEqual(proposal.author,before.actor)&&proposal.baseHead===before.head&&proposal.request===item.request
        &&isDeepStrictEqual(proposal.ops,[expected.op])&&linked.every(id=>proposal.sourceVersions[id]===sourceVersions[id]);
      const passage=!!anchor&&!!selectedVersion&&selectedVersion.text.includes(quote)&&proposal.sourceVersions[target]===version;
      if(selectedDoc)assert.equal(after.sources.find(s=>s.id===selectedDoc.id).version,version+1);
      results.push({id:item.id,family:expected.family,source:direct?"request":selectedDoc.id,version,quote,expectedOperation:expected.op,
        actualOperations:proposal?.ops??[],status:response.status,code:response.body.error?.code??response.body.code??null,
        pendingTypedDraft:draft,selectedVersionAndPassage:passage,exactCitedDraft:draft&&passage,
        sameEditor:proposal?.author.id===before.actor.id,mode:proposal?.mode??null,
        previousRecordsPreserved:true,acceptedHeadPreserved:true,closedAndReopened:true,
        ...(specialized?{selectedFromPriorPriceChooser:offeredLiteral??null,
          groundedPriceInIntendedVersion:!!proposal?.anchors?.some(a=>a.sourceId===target&&selectedVersion?.text.includes(a.quote)
            && a.quote.includes(expected.evidence.terms[0])&&proposal.sourceVersions[a.sourceId]===version)}:{}),
        ...(selectedDoc?{laterSourceRevision:version+1}:{})});
    } finally {store.close();}
  }
  const summary={cases:results.length,typed:0,cited:0,source:{},families:{},historicalRowsIntact:0,rejections:{}};
  for(const r of results){
    summary.typed+=Number(r.pendingTypedDraft);summary.cited+=Number(r.exactCitedDraft);
    summary.historicalRowsIntact+=Number(r.previousRecordsPreserved&&r.acceptedHeadPreserved&&r.closedAndReopened);
    for(const [map,name] of [[summary.source,r.source==="request"?"request":"document"],[summary.families,r.family]]){
      const v=map[name]??={cases:0,typed:0,cited:0};v.cases++;v.typed+=Number(r.pendingTypedDraft);v.cited+=Number(r.exactCitedDraft);
    }
    if(r.status!==200)increment(summary.rejections,String(r.status)+"/"+r.code);
  }
  if(specialized)summary.specificPriceWithLiteralAndVersion=results.filter(r=>r.pendingTypedDraft&&r.groundedPriceInIntendedVersion).length;
  return {runtimeTreeHash:sha(JSON.stringify(lock)),runtimeFiles:lock,summary,rows:results};
}
try {
  for(const label of (only?[only]:["previous","reviewed","legacy-price"])){
    assert.ok(["previous","reviewed","legacy-price"].includes(label));
    const ref=label==="reviewed"?afterRef:oldRef;
    const root=join(tmp,label);const lock=extract(ref,root);
    const result={sourceCommit:ref,corpusCommit:corpusRef,scoreSha256:gradeHash, ...await runArm(label,root,lock)};
    const content=JSON.stringify(result,null,2)+"\n", output=join(here,label+".json");
    if(verify)assert.equal(readFileSync(output,"utf8"),content);
    else writeFileSync(output,content,{flag:"wx"});
    console.log(label, JSON.stringify(result.summary));
  }
} finally {rmSync(tmp,{force:true,recursive:true});}
