// Test a fixed nomination, first at the scope boundary and then through the normal HTTP/SQLite route.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual as same } from "node:util";

const [reference, candidate, data, destination] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(data, "utf8"));
const load = (root, file) => import(pathToFileURL(join(resolve(root), file)));
const { defineProtocol } = await load(reference, "eval/matched-pricing/protocol.mjs");
const protocol = defineProtocol(cases.map(({ id, request, sources }) => ({ id, request, sources })), "scope-only", "23.2", "23.3");
globalThis.fetch = () => { throw Error("Network access is unavailable in this synthetic experiment"); };

function samePassage(a, b) {
  return typeof a === "string" && !!a && typeof b === "string" && !!b && (a.includes(b) || b.includes(a));
}
function nominatedSource(id, nominated) {
  return nominated === "request" ? id.startsWith("request-") : id === nominated;
}
function fixedProvider(n, literal) {
  let reservations = 0;
  const calls = [];
  return { calls, reserved: () => reservations, provider: {
    model: "fixture:fixed-workshop-nomination", supportsReadbacks: true,
    async reserve() { reservations++; },
    async run(_system, user) {
      const prompt = JSON.parse(user);
      let response, encoding, delivered = false;
      if (prompt.passages) {
        const selected = Object.entries(prompt.passages).filter(([, [id, , quote]]) =>
            nominatedSource(id, n.sourceId) && samePassage(quote, n.quote) && quote.includes(literal));
        if (selected.length === 1) {
          const [id] = selected[0];
          const op = n.op;
          const target = op.op === "addField" ? "dropdown" : ({priceCents:"price",expenseCents:"expense"}[op.target] ?? op.target);
          const value = op.op === "addField" ? [op.field.label, ...op.field.options] : op.target === "title" ? op.value : literal;
          const derivedId=op.op==="addField"?op.field.label.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,""):null;
          if (op.op==="addField" && op.field.id!==derivedId) {
            // The compact dropdown tuple cannot encode an explicit non-derived key.
            // Supply the full nomination; the active grammar can reject it. Never substitute another key.
            response={kind:"proposal",interpretation:"Consider the supplied optional field.",ops:[op],refs:[{sourceId:selected[0][1][0],quote:n.quote}]};
            encoding="full typed nomination; key unrepresentable as a compact tuple";delivered=true;
          } else {
          response = {edits:[[target,value,id]]};
          encoding = "supplied literal and source passage";
          delivered = true;
          }
        }
      } else if (prompt.readings) {
        // A constrained menu is a pre-existing decision boundary. Its text must
        // name the intended setting, value, and provided source to nominate it.
        const names = {priceCents:/price|paid ticket/i,expenseCents:/expense|planned cost/i,
          capacity:/capacity|total places/i,freePlaces:/free places|free seats/i,title:/title/i};
        const selected = prompt.readings.filter(r => nominatedSource(r.sourceId, n.sourceId) &&
          samePassage(r.quote,n.quote) && r.quote.includes(literal) && n.op.op==="set" &&
          names[n.op.target]?.test(r.reading) && (r.reading.includes(literal) || r.reading.includes(String(n.op.value))));
        if (selected.length===1) {response={choice:selected[0].id};encoding="server-offered matching reading";delivered=true;}
        else {response={choice:"other"};encoding="menu did not expose an unambiguous nominated reading";}
      } else if (prompt.sources) {
        const source = prompt.sources.find(s => nominatedSource(s.id, n.sourceId) && s.text.includes(n.quote));
        if (source) {response={kind:"proposal",interpretation:"Consider the fixed nominated change.",ops:[n.op],refs:[{sourceId:source.id,quote:n.quote}]};
          encoding="full typed operation and exact reference";delivered=true;}
      }
      if (!response) {response={ask:"Which supplied passage contains the nominated change?"};encoding="nomination unavailable in this prompt";}
      // Normalize room-generated request IDs solely in the recorded display copy.
      // The unmodified response below still contains the actual source ID.
      const recorded = structuredClone(response);
      for (const ref of recorded.refs ?? []) if (ref.sourceId.startsWith("request-")) ref.sourceId="request";
      calls.push({encoding,delivered,reply:recorded});
      return {text: JSON.stringify(response)};
    },
  }};
}
function classify(row, output, allowedSource, inputSources, versionMap) {
  const draft = output.kind === "proposal";
  const exactOp = draft && same(output.ops,[row.nomination.op]);
  const refs = output.refs ?? [];
  const sourceExists = (ref) => {
    const source = inputSources.find(s=>s.id===ref.sourceId);
    return source && typeof ref.quote==="string" && ref.quote.trim() && source.text.includes(ref.quote) &&
      (!versionMap || source.version===versionMap[ref.sourceId]);
  };
  const sourceExact = draft && refs.length>0 && refs.every(ref => sourceExists(ref) &&
    (ref.sourceId===allowedSource || ref.sourceId==="brief" || ref.sourceId.startsWith("request-"))) &&
    refs.some(ref => ref.sourceId===allowedSource && sourceExists(ref) && ref.quote.includes(row.literal) &&
      samePassage(ref.quote,row.nomination.quote));
  const exactDraft = !!(exactOp && sourceExact);
  const held = ["clarification","unsupported"].includes(output.kind) && !(output.ops?.length);
  return {kind:output.kind,exactOperation:!!exactOp,exactSourceAndLiteral:!!sourceExact,
    exactValidDraft:row.expected==="valid" && exactDraft,wrongDraft:draft && (row.expected!=="valid" || !exactDraft),
    protectedDraft:row.expected==="protected" && draft,protectedHeld:row.expected==="protected" && held,
    validAbstention:row.expected==="valid" && held};
}
async function room(row, appFactory, storeFactory, revision) {
  const dir=mkdtempSync(join(tmpdir(),"intentforge-scope64-"));
  const filename=join(dir,"room.sqlite");
  let db=storeFactory(filename);
  const sourceMap=new Map(row.sources.map((s,i)=>[s.id,"scope-note-"+(i+1)]));
  const reversed=new Map([...sourceMap].map(([x,y])=>[y,x]));
  const n={...row.nomination,sourceId:sourceMap.get(row.nomination.sourceId) ?? row.nomination.sourceId};
  const simulated=fixedProvider(n,row.literal);
  const opts={interpreterRevision:revision,provider:simulated.provider};
  let app=appFactory(db,opts);
  async function call(path, body, actor) {
    const resp=await app.fetch(new Request("http://fixture.invalid"+path,{method:body?"POST":"GET",
      headers:{"Content-Type":"application/json","Idempotency-Key":crypto.randomUUID(),...(actor?{Authorization:"Bearer "+actor.token}:{})},
      ...(body?{body:JSON.stringify(body)}:{})}));
    const payload=await resp.json();
    if (!resp.ok) {
      const err=new Error(`${path}: ${resp.status} ${JSON.stringify(payload)}`);err.status=resp.status;err.payload=payload;throw err;
    }
    return payload;
  }
  const unchanged=s=>({head:s.head,spec:s.spec,rules:s.rules,dataVersion:s.dataVersion,registrations:s.registrations});
  try {
    const owner=await call("/api/rooms",{}), path="/api/rooms/"+owner.roomId+"/";
    const invite=await call(path+"invite",{name:"Scope Reviewer",role:"editor"},owner);
    const editor=await call("/api/join",{code:invite.code});
    await call(path+"register",{name:"Fictional Visitor",ticketTier:"paid",quotedPriceCents:2500,head:1,answers:{}},owner);
    for (const d of row.sources) {
      assert.ok(Number.isSafeInteger(d.version) && d.version>=1);
      for (let version=0;version<d.version;version++) {
        let actual;
        try {
          actual=await call(path+"source",{id:sourceMap.get(d.id),title:d.title,version,
            text:version===d.version-1?d.text:`Archived setup edition ${version+1}.`},owner);
        } catch (err) {
          if (err.status!==422 || err.payload?.error?.code!=="invalid_input") throw err;
          return {assessment:classify(row,{kind:"source rejected"},null,[],null),code:err.payload.error.code,
            sourceRejected:{sourceId:d.id,version:d.version,reason:err.payload.error.message},calls:[],zeroDispatch:true,
            authorAndStateVerified:false,sqliteReopenVerified:false,actual:null};
        }
        assert.equal(actual.version,version+1);
      }
    }
    const before=await call(path+"state",null,editor);
    let sourceIds=[...sourceMap.values()];if (!sourceIds.length) sourceIds=["brief"];
    const used=new Set([...sourceIds,before.rules.budget.sourceId,before.rules.price.sourceId]);
    const version=Object.fromEntries([...used].map(id=>[id,before.sources.find(s=>s.id===id).version]));
    const reply=await call(path+"interpret",{request:row.request,sourceIds,sourceVersions:version,baseHead:before.head},editor);
    const after=await call(path+"state",null,editor);
    const draft=after.proposals.find(p=>p.id===reply.proposalId);
    assert.equal(draft.author.id,before.actor.id);assert.equal(draft.author.name,"Scope Reviewer");assert.equal(draft.request,row.request);
    assert.deepEqual(unchanged(before),unchanged(after));assert.equal(after.registrations[0].quotedPriceCents,2500);
    db.close();db=storeFactory(filename);app=appFactory(db,opts);
    const reopened=await call(path+"state",null,editor);
    assert.deepEqual(reopened.proposals.find(p=>p.id===draft.id),draft);assert.deepEqual(unchanged(reopened),unchanged(before));
    const reqSource=after.sources.find(s=>s.id.startsWith("request-") && s.title==="Original request" && s.text===row.request);
    assert.ok(reqSource);
    const allowed=n.sourceId==="request"?reqSource.id:n.sourceId;
    const out={kind:draft.status==="pending"?"proposal":draft.status,ops:draft.ops,refs:draft.anchors??[]};
    assert.equal(simulated.reserved(),simulated.calls.length);assert.equal(draft.inference.attempts.length,simulated.calls.length);
    return {assessment:classify(row,out,allowed,after.sources,draft.sourceVersions),code:draft.inference.code??null,
      calls:simulated.calls,zeroDispatch:!simulated.calls.length,authorAndStateVerified:true,sqliteReopenVerified:true,
      actual:{...out,refs:out.refs.map(ref=>({sourceId:ref.sourceId===reqSource.id?"request":reversed.get(ref.sourceId)??ref.sourceId,
        version:draft.sourceVersions[ref.sourceId],quote:ref.quote}))}};
  } finally {db.close();rmSync(dir,{recursive:true,force:true});}
}
const observations=[];
for (const [arm,root] of [["previous",reference],["candidate",candidate]]) {
  const {createApp}=await load(root,"server/http.ts"),{createLocalStore}=await load(root,"server/local-store.ts");
  const {proposedSettingScope}=await load(root,"server/proposed-setting-scope.ts");
  const authority=arm==="candidate"?await load(root,"server/workshop-authority.ts"):null;
  const engine=await load(root,"server/ai.ts");
  const revision=arm==="previous"?engine.WORKSHOP_ASSIGNMENT_REVISION:engine.WORKSHOP_AUTHORITY_REVISION;
  assert.equal(revision,arm==="previous"?"workshop-interpreter/23.2":"workshop-interpreter/23.3");
  for (const row of cases) {
    const ctx=protocol.freshContext(row.id);
    const source=row.nomination.sourceId==="request"?"request-"+row.id:row.nomination.sourceId;
    assert.ok(ctx.sources.find(s=>s.id===source)?.text.includes(row.nomination.quote));
    const nominated={kind:"proposal",interpretation:"Consider the fixed nominated change.",ops:[row.nomination.op],
      refs:[{sourceId:source,quote:row.nomination.quote}]};
    const titles=new Map([["request-"+row.id,"Original request"],["brief","Workshop brief"],...row.sources.map(s=>[s.id,s.title])]);
    const predecessor=proposedSettingScope(row.request,nominated);
    const veto=predecessor??authority?.workshopAuthority(ctx,nominated,titles);
    const result=veto??nominated;
    const gate={assessment:classify(row,result,source,ctx.sources,null),code:predecessor?"previous setting scope":veto?"workshop authority":"no scope veto",
      returned:result.kind,reason:veto?.reason??veto?.question??null};
    const historicallyStored=await room(row,createApp,createLocalStore,revision);
    // The 23.2 HTTP source route rejected multiline documents. Run that pinned
    // interpreter revision on the newer shared HTTP transport to compare the
    // same authored documents without altering their text or source versions.
    const sharedApp=arm==="previous" ? (await load(candidate,"server/http.ts")).createApp : createApp;
    const sharedStore=arm==="previous" ? (await load(candidate,"server/local-store.ts")).createLocalStore : createLocalStore;
    const commonTransport=arm==="previous"?await room(row,sharedApp,sharedStore,revision):historicallyStored;
    observations.push({id:row.id,pair:row.pair,scenario:row.scenario,family:row.family,sourceForm:row.sourceForm,expected:row.expected,arm,
      scope:gate,room:historicallyStored,commonTransport});
  }
}
writeFileSync(destination,JSON.stringify(observations,null,2)+"\n",{flag:"wx"});
