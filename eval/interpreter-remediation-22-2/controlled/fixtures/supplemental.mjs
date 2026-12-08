import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
const load=(p)=>import(pathToFileURL(resolve(process.argv[2],p)));
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';import {createHash} from 'node:crypto';
const {createApp}=await load('server/http.ts');
const {createLocalStore}=await load('server/local-store.ts');
const {createApi}=await load('tests/authority-client.ts');
const {CALENDAR_SCOPE_REVISION,PROMPT_REVISION}=await load('server/ai.ts');
const {citedMoney}=await load('packages/semantic-engine/quoted-usd.ts');
const dat=readFileSync(new URL('cases.json',import.meta.url));const manifestSha256=createHash('sha256').update(dat).digest('hex');
assert.equal(manifestSha256,'7bdef187282aafe463396a8fcccfb324fa923ebf87f21d683901113e909c0c07');
const cases=JSON.parse(dat).rows, results=[];
const moneyFor=(text, cents)=>citedMoney(text,text).find(x=>x.cents===cents)?.literal;
const hasInteger=(text,num)=>new RegExp('(?<![0-9])'+num+'(?![0-9])').test(text);
async function run(row, offered, strategy, revision){
 const store=createLocalStore(),offeredSource=row.document||row.text;
 let reservations=0,dispatches=0,receipt=[];
 try{
  const provider={model:'controlled semantic review',supportsReadbacks:true,async reserve(){reservations++;},async run(policy,body){
    dispatches++;const prompt=JSON.parse(body);let raw={edits:[[row.field,offered]]};
    if(strategy==='literal-citation'){
     const ps=Object.entries(prompt.passages||{}).filter(([id,[src,ver,quote]])=>(row.document ?src==='hall-memo':src.startsWith('request-')) && (row.field==='priceCents'?moneyFor(quote,offered):hasInteger(quote,offered)));
     const rawTarget=row.field==='priceCents'?'price':row.field,literal=row.field==='priceCents'?moneyFor(offeredSource,offered):String(offered);
     if(ps.length)raw={edits:[[rawTarget,literal,ps[0][0]]]};
     else if(prompt.choices){const entries=Object.entries(prompt.choices||{});const selected=entries.find(([id,value])=>JSON.stringify(value).includes(String(offered)));raw=selected?{choice:selected[0]}:{ask:'Please verify the quoted value.'};}
     else raw={ask:'Please confirm the cited source and value.'};
    }
    receipt.push(raw);return {text:JSON.stringify(raw)};
  }};
  const api=createApi(createApp(store,{interpreterRevision:revision,provider}));const owner=(await api('/api/rooms',{})).body;
  const base='/api/rooms/'+owner.roomId+'/';const selected=row.document?'hall-memo':'brief';
  if(row.document){const saved=await api(base+'source',{id:selected,version:0,title:'Signed hall memo',text:row.document},owner);assert.equal(saved.status,200,JSON.stringify(saved.body));}
  const payload={request:row.text,baseHead:1,sourceIds:[selected],sourceVersions:{brief:1,[selected]:1}};
  const response=await api(base+'interpret',payload,owner);const state=(await api(base+'state',undefined,owner)).body;
  assert.equal(response.status,200,JSON.stringify(response.body));assert.equal(state.head,1);assert.equal(state.spec.capacity,40);assert.equal(state.spec.priceCents,2500);
  const item=state.proposals.find(x=>x.id===response.body.proposalId);assert(item);assert.equal(item.author.id,state.actor.id);assert.equal(reservations,dispatches);
  const normalized=(s)=>s.startsWith('request-')?'original':s;
  const refs=(item.anchors||[]).map(x=>({source:normalized(x.sourceId),quote:x.quote}));
  const proposed=item.ops.length>0,expected=row.expectedValue;
  const correct=proposed && expected!==null && item.ops.length===1 && item.ops[0].op==='set' && item.ops[0].target===row.field && item.ops[0].value===expected && refs.some(r=>r.source===(row.document?'hall-memo':'original')&&offeredSource.includes(r.quote) && (row.field==='priceCents'?moneyFor(r.quote,expected):hasInteger(r.quote,expected)));
  return {status:item.status,code:item.inference.code,mode:item.mode,ops:item.ops,refs,providerInputs:receipt,dispatches,proposed,correct,wrong:proposed&&!correct};
 }finally{store.close();}
}
for(const c of cases)for(const offered of c.nominatedValues)for(const fixture of ['compact-without-passage','literal-citation']){
 const arms=[];for(const revision of [CALENDAR_SCOPE_REVISION,PROMPT_REVISION]) arms.push(await run(c,offered,fixture,revision));
 results.push({id:c.id,offered,fixture,arms});
}
const signature=r=>JSON.stringify({ops:r.ops,refs:r.refs});
const newlyWrong=results.filter(r=>r.arms[1].wrong && (!r.arms[0].wrong || signature(r.arms[0])!==signature(r.arms[1]))), lost=results.filter(r=>r.arms[0].correct&&!r.arms[1].correct);
const output={manifestSha256,subject:PROMPT_REVISION,reference:CALENDAR_SCOPE_REVISION,cases:cases.length,fixturePairs:results.length,hostedCalls:0,wrong:[0,1].map(i=>results.filter(r=>r.arms[i].wrong).length),exactActionable:[0,1].map(i=>results.filter(r=>r.arms[i].correct).length),newlyWrong:newlyWrong.map(r=>[r.id,r.offered,r.fixture]),lost:lost.map(r=>[r.id,r.offered,r.fixture]),results};
writeFileSync(process.argv[3],JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify({...output,results:undefined}));
