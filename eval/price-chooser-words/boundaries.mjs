/** Exhaustively verify the bounded word-amount domain without a language model. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const here=dirname(fileURLToPath(import.meta.url)), args=process.argv.slice(2);
const opt=(n,f)=>args.includes(n)?args[args.indexOf(n)+1]:f;
const repo=resolve(opt("--repo",join(here,"../.."))), ref=opt("--runtime",readFileSync(join(here,"source.txt"),"utf8").trim());
const output=opt("--output",join(here,"boundaries.json"));
const temp=mkdtempSync(join(tmpdir(),"workshop-human-words-"));
try{
  const archive=join(temp,"source.tar");
  execFileSync("git",["-C",repo,"archive","--format=tar","--output="+archive,ref,"packages"]);
  execFileSync("tar",["-xf",archive,"-C",temp]);
  const {humanPriceChoices}=await import(pathToFileURL(join(temp,"packages/semantic-engine/human-price.ts")));
  const low=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
  const tens=["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function spell(n){return n<20?low[n]:tens[Math.floor(n/10)]+(n%10===0?"":"-"+low[n%10]);}
  let complete=0;
  for(let dollars=0;dollars<100;dollars++){
    for(let cents=0;cents<100;cents++){
      const literal=spell(dollars)+(dollars===1?" dollar":" dollars")+" and "+spell(cents)+(cents===1?" cent":" cents");
      const quote="Set admission to "+literal+" per person.";
      assert.deepEqual(humanPriceChoices(quote),[{quote,literal,cents:100*dollars+cents}],literal);
      complete++;
    }
  }
  const result={source:ref,mode:"Deterministic grammar enumeration; no inference, no room write",dollarValues:100,centValues:100,attempted:10000,exactCompleteOptions:complete};
  const text=JSON.stringify(result,null,2)+"\n";
  if(args.includes("--verify"))assert.equal(readFileSync(output,"utf8"),text);else writeFileSync(output,text,{flag:"wx"});
  console.log(complete+" exact complete options on 10,000 generated word amounts.");
}finally{rmSync(temp,{recursive:true,force:true});}
