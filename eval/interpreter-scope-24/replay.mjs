// Rebuild both frozen runtimes from public content, then replay the fixed SQLite diagnostic.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {copyFileSync,cpSync,mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join,relative,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const here=dirname(fileURLToPath(import.meta.url));
const repo=process.argv[2]?resolve(process.argv[2]):resolve(here,"../..");
const study=join(repo,"eval","interpreter-resolution-480");
const {withSources}=await import(pathToFileURL(join(study,"study.mjs")));
const read=file=>JSON.parse(readFileSync(join(here,file),"utf8"));
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const identity=read("runtime-files.json"),lock=read("execution-lock.json");
const original=read("outcomes.json"),pairs=read("cases.json");
assert.equal(hash(readFileSync(join(study,"candidate.patch"))),identity.baselinePatchSha256);
const incremental=join(here,"candidate-21-to-21.1.patch");
assert.equal(hash(readFileSync(incremental)),identity.incrementalPatchSha256);
const source=readFileSync(join(here,"probe.mjs"),"utf8");
assert.equal(hash(source),lock.runnerSha256);
function verifyFiles(folder,commit){
 const byName=identity.sourceFiles[commit];
 const names=["package.json"];
 function walk(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const child=join(dir,entry.name);
   if(entry.isDirectory())walk(child);
   else {assert.ok(entry.isFile());names.push(relative(folder,child));}
  }
 }
 walk(join(folder,"server"));walk(join(folder,"packages","semantic-engine"));
 assert.deepEqual(names.sort(),Object.keys(byName).sort(),"Unexpected runtime files");
 for(const name of names)assert.equal(hash(readFileSync(join(folder,name))),byName[name],name);
}
function stable(row){
 const copy=structuredClone(row);
 for(const attempt of copy.persisted.attempts){delete attempt.time;delete attempt.latencyMs;}
 // Only server-created request source UUIDs and elapsed/wall-clock measurements vary between rooms.
 return JSON.parse(JSON.stringify(copy).replace(/request-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/g,"request-FIXTURE"));
}

const temp=mkdtempSync(join(tmpdir(),"intentforge-scope-replay-"));
try{
 // The original CLI demanded private checkout commit IDs. Reuse its unchanged case-execution
 // functions after verifying the original bytes. Here the public reconstruction is attested
 // by the hash of every runtime file instead of a checkout's HEAD.
 const entry="const [first,second,output]=process.argv.slice(2);";
 assert.equal(source.split(entry).length,2);
 for(const name of ["manifest.json","DESIGN.md","cases.json","author.py"])copyFileSync(join(here,name),join(temp,name));
 writeFileSync(join(temp,"locked-probe-core.mjs"),source.slice(0,source.indexOf(entry))+"\nexport {runCase};\n");
 const {runCase}=await import(pathToFileURL(join(temp,"locked-probe-core.mjs")));
 await withSources(async({identity:previous,paths})=>{
  assert.equal(previous.candidateCommit,lock.baseline);
  const next=join(temp,"next");mkdirSync(next);
  for(const item of ["server","packages/semantic-engine","package.json"]){
   const destination=join(next,item);mkdirSync(dirname(destination),{recursive:true});
   cpSync(join(paths.candidate,item),destination,{recursive:true});
  }
  execFileSync("git",["apply","--whitespace=nowarn",incremental],{cwd:next});
  const expected=new Map(original.observations.map(r=>[r.revision+"/"+r.id,stable(r)]));
  let matched=0;
  for(const [dir,commit,revision] of [[paths.candidate,lock.baseline,"workshop-interpreter/21"],[next,lock.candidate,"workshop-interpreter/21.1"]]){
   verifyFiles(dir,commit);
   const load=file=>import(pathToFileURL(join(dir,file)));
   const [{createLocalStore:store},{createApp:app},{PROMPT_REVISION:actual}]=await Promise.all([load("server/local-store.ts"),load("server/http.ts"),load("server/ai.ts")]);
   assert.equal(actual,revision);
   for(const pair of pairs)for(const fixture of pair.cases){
    const row=await runCase({store,app,revision},pair,fixture);
    assert.deepEqual(stable(row),expected.get(revision+"/"+fixture.id),revision+" "+fixture.id);
    matched++;
   }
  }
  assert.equal(matched,48);
  console.log("48/48 SQLite room outputs, injected replies, source receipts and record-integrity checks reproduced. Zero model calls.");
 });
}finally{rmSync(temp,{recursive:true,force:true});}
