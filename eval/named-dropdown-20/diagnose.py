"""Post-score diagnostics mapping valid misses to published request and field parsers."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

HERE=Path(__file__).resolve().parent
COMMIT="ac7fd72d109f89cbb8ee812fc7d91960cd483f0f"
PROBE="""
export function inspectPublishedGrammar(request, doc) {
  const instruction=request.trim().replace(/[.!]$/u,"");
  const from=readInstruction.exec(instruction)??adoption.exec(instruction)??useDefinition.exec(instruction);
  const to=addInstruction.exec(instruction);
  const target=from?from[2]:to?.[1];
  const data=fieldData(doc.text,doc.title);
  return {matchesInstruction:!!(from||to),matchesWorkshopDestination:!!target&&localForm.test(target),
          namedDocument:from?.[1]??to?.[2]??null,documentSlots:!!data?.options};
}
"""
JS="""
import {readFileSync} from 'node:fs';
import {inspectPublishedGrammar} from './server/named-form-field.ts';
const inputs=JSON.parse(readFileSync(process.argv[2]));
const output=inputs.filter(i=>i.expected.kind==='valid').map(i=>({id:i.id,...inspectPublishedGrammar(
 i.request,i.sources.find(s=>s.id===i.expected.sourceId))}));
console.log(JSON.stringify(output));
"""
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify",action="store_true");parser.add_argument("--repository",type=Path,default=HERE.parents[1])
    args=parser.parse_args();repo=args.repository
    with tempfile.TemporaryDirectory() as tmp:
        t=Path(tmp);tar=t/"src.tar"
        subprocess.run(["git","archive","--output",tar,COMMIT,"server","packages","package.json"],cwd=repo,check=True)
        subprocess.run(["tar","-xf",tar,"-C",t],check=True)
        module=t/"server/named-form-field.ts";original=module.read_bytes()
        module.write_bytes(original+b"\n"+PROBE.encode())
        (t/"inspect.mjs").write_text(JS)
        rows=json.loads(subprocess.check_output(["node",t/"inspect.mjs",HERE/"cases.json"]))
        ledger=json.loads((HERE/"results/candidate.json").read_bytes());known={r["id"]:r for r in ledger}
        for r in rows:
            obs=known[r["id"]]["actual"];r.update(httpStatus=obs["httpStatus"],roomCode=obs["code"])
        data={"candidateCommit":COMMIT,"sourceModuleSha256":hashlib.sha256(original).hexdigest(),"observations":rows,
              "method":"Diagnostic only. The appended read-only export calls the frozen internal grammar on the text. The accepted HTTP outcomes in results/candidate.json are authoritative."}
        b=(json.dumps(data,indent=2,sort_keys=True)+"\n").encode()
        out=HERE/"results/valid-miss-diagnosis.json"
        if args.verify:assert out.read_bytes()==b
        else:out.write_bytes(b)
        print(json.dumps(rows))
if __name__=="__main__":main()
