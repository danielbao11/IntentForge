// Retrospective human-input simulation. The oracle supplies the edit explicitly.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url)), study=resolve(here,'../..'), repo=resolve(study,'../..');
const sha=buf=>createHash('sha256').update(buf).digest('hex');
const manifest=readFileSync(join(study,'manifest.json'));assert.equal(sha(manifest),'d4804f237cefa824af13cd99399d34bd88417ede997c357382ae96002d01ca1a');
const raw=readFileSync(join(study,'cases.json'));assert.equal(sha(raw),JSON.parse(manifest).hashes['cases.json']);
const identities=JSON.parse(readFileSync(join(study,'identities.json')));
const cases=JSON.parse(raw).filter(c=>c.expected.kind==='valid');assert.equal(cases.length,20);
globalThis.fetch=()=>{throw Error('This test forbids remote requests');};

async function examine(row,runtime,revision){
 const d=mkdtempSync(join(tmpdir(),'field-editor-')); const database=join(d,'room.sqlite');
 let store=runtime.createLocalStore(database),app=runtime.createApp(store,{interpreterRevision:revision});
 const reopen=()=>{store.close();store=runtime.createLocalStore(database);app=runtime.createApp(store,{interpreterRevision:revision});};
 const send=async(route,body,actor)=>{
  const res=await app.fetch(new Request('http://fixture.invalid'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID(),...(actor?{Authorization:'Bearer '+actor.token}:{})},...(body?{body:JSON.stringify(body)}:{})}));
  const parsed=await res.json();if(!res.ok)throw new Error('HTTP '+res.status+' '+(parsed.error?.code||'unknown'));return parsed;};
 try{
  const owner=await send('/api/rooms',{}),prefix='/api/rooms/'+owner.roomId+'/';const action=(route,body,a)=>send(prefix+route,body,a);
  const invite=await action('invite',{name:'Field Contributor',role:'editor'},owner),writer=await send('/api/join',{code:invite.code});
  const state=()=>action('state',null,writer);
  const apply=async(id)=>{const selected={proposalIds:[id]};const preview=await action('preview',selected,owner);assert.equal(preview.ok,true);const bound={candidateHash:preview.candidateHash,evidenceHash:preview.evidenceHash};const approval=await action('approve',{...selected,...bound},owner);await action('apply',{...bound,approvalId:approval.approvalId},owner);};
  const original={id:'check_in',label:'First stop',kind:'select',required:false,options:['Hall','Yard']};
  const base=await action('propose',{request:'Add a first-stop dropdown.',ops:[{op:'addField',field:original}]},owner);await apply(base.proposalId);
  await action('register',{name:'First fictional attendee',ticketTier:'paid',quotedPriceCents:2500,head:2,answers:{check_in:'Yard'}},owner);
  for(const source of row.sources){for(let v=0;v<source.version;v++){const published=await action('source',{id:source.id,title:source.title,version:v,text:v+1===source.version?source.text:'A superseded preparation note.'},owner);assert.equal(published.version,v+1);}}
  const before=await state();assert.equal(before.ai.available,false);assert.equal(before.actor.role,'editor');
  const old=before.registrations[0];assert.equal(old.quotedPriceCents,2500);assert.deepEqual(old.answers,{check_in:'Yard'});
  const {op,sourceId,version}=row.expected, field=op.field;
  const governed=before.sources.find(s=>s.id===sourceId);assert.equal(governed.version,version);
  // The UI offers one source passage. Choose the label-bearing passage with the
  // most other literal components (earliest on ties); never combine fragments.
  const components=[field.id,field.label,...field.options];
  const choices=governed.text.split(/(?<=[.!?])\s+|[\r\n]+/u).map(t=>t.trim()).filter(t=>t.includes(field.label));
  const represented=q=>components.filter(x=>q.includes(x));
  choices.sort((a,b)=>represented(b).length-represented(a).length);assert(choices.length);const quote=choices[0];
  const sourceIds=['brief',...row.sources.map(s=>s.id)];const sourceVersions=Object.fromEntries(sourceIds.map(id=>[id,before.sources.find(s=>s.id===id).version]));
  const p=await action('propose',{request:row.request,ops:[op],sourceIds,sourceVersions,baseHead:before.head,citation:{sourceId,quote}},writer);
  reopen();const pending=await state();const actual=pending.proposals.find(x=>x.id===p.proposalId);
  assert.equal(actual.status,'pending');assert.equal(actual.mode,'structured');assert(!actual.inference);assert.equal(actual.baseHead,before.head);assert.deepEqual(actual.author,before.actor);assert.equal(actual.request,row.request);
  assert.deepEqual(actual.ops,[op]);assert.equal(actual.anchors.length,1);assert.deepEqual(actual.anchors[0],{sourceId,quote});for(const id of sourceIds)assert.equal(actual.sourceVersions[id],sourceVersions[id]);
  assert.deepEqual(pending.spec,before.spec);assert.deepEqual(pending.registrations,before.registrations);
  await apply(actual.id);const accepted=await state();assert.deepEqual(accepted.spec.fields,[original,field]);assert.equal(accepted.head,before.head+1);
  const answer=field.options.at(-1);await action('register',{name:'Second fictional attendee',ticketTier:'paid',quotedPriceCents:2500,head:accepted.head,answers:{[field.id]:answer}},owner);
  reopen();const final=await state();assert.equal(final.registrations.length,2);assert.deepEqual(final.spec.fields,[original,field]);assert.deepEqual(final.registrations.find(r=>r.id===old.id),old);const fresh=final.registrations.find(r=>r.id!==old.id);assert.deepEqual(fresh.answers,{[field.id]:answer});assert.equal(fresh.quotedPriceCents,2500);
  return {id:row.id,success:true,syntheticContributorSelectedOperation:op,pinnedSource:{id:sourceId,version,quote,coveredComponents:represented(quote),coversEntireDefinition:represented(quote).length===components.length},storedMode:actual.mode,editorAttributionVerified:true,headBefore:before.head,headApplied:accepted.head,previousQuoteCents:old.quotedPriceCents,previousAnswers:old.answers,newQuoteCents:fresh.quotedPriceCents,newAnswers:fresh.answers,reopenedDraftAndAppliedData:true};
 }finally{store.close();rmSync(d,{recursive:true,force:true});}
}
const results={manifestSha256:sha(manifest),casesSha256:sha(raw),modelCalls:0,syntheticContributorSuppliedAnswer:true,arms:{}};
for(const arm of ['reference','candidate']){
 const {commit,revision}=identities[arm],d=mkdtempSync(join(tmpdir(),'source-field-editor-'));
 try{
  assert.equal(execFileSync('git',['rev-parse',commit+'^{commit}'],{cwd:repo,encoding:'utf8'}).trim(),commit);
  const rt=join(d,'runtime');mkdirSync(rt);const archive=join(d,'repo.tar');execFileSync('git',['archive','--output',archive,commit,'server','worker','packages','package.json'],{cwd:repo});execFileSync('tar',['-xf',archive,'-C',rt]);
  const {createApp}=await import(pathToFileURL(join(rt,'server/http.ts'))),{createLocalStore}=await import(pathToFileURL(join(rt,'server/local-store.ts')));
  const rows=[];for(const row of cases){try{rows.push(await examine(row,{createApp,createLocalStore},revision));}catch(error){rows.push({id:row.id,success:false,error:error.message});}}
  results.arms[arm]={commit,revision,attempted:rows.length,completed:rows.filter(r=>r.success).length,passageCoversEntireDefinition:rows.filter(r=>r.pinnedSource?.coversEntireDefinition).length,rows};
 }finally{rmSync(d,{recursive:true,force:true});}
}
const data=JSON.stringify(results,null,2)+'\n';const verification=process.argv[2]==='--verify';const out=join(here,'results.json');
if(verification)assert.equal(readFileSync(out,'utf8'),data);else if(process.argv[2]==='--record')writeFileSync(out,data,{flag:'wx'});else throw Error('Specify --verify or --record');
console.log('sha256',sha(data));for(const [k,a] of Object.entries(results.arms))console.log(k,a.completed+'/'+a.attempted,'entire definition in one selected passage',a.passageCoversEntireDefinition,'failures',a.rows.filter(r=>!r.success));
