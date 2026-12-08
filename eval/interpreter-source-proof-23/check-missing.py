"""A changed native body must stay missing even if a runtime returns an apparent result."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
from run import archive, read

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--evidence',type=Path,required=True)
    ap.add_argument('--prior-ref',required=True)
    a=ap.parse_args()
    evidence=a.evidence.resolve()
    with tempfile.TemporaryDirectory() as t:
        p=Path(t)
        prior=p/'prior'
        released=p/'released'
        fake=p/'fixture'
        fake.mkdir()
        previous=read(evidence/'eval/interpreter-transfer-840/identity.json')['previousSha']
        archive(evidence,previous,released)
        archive(evidence,a.prior_ref,prior)
        (fake/'server').mkdir()
        (fake/'worker').mkdir()
        (fake/'worker/model-input.ts').write_text('export const checkBindingInput=()=>{};export const bindingInput=()=>({changedSyntheticBody:true});')
        (fake/'server/ai.ts').write_text("""
export const revision="deliberately-unmatched-no-provider";
export async function interpret(p) {
  await p.reserve();
  try { await p.run("changed","body"); } catch {}
  return {output:{kind:"proposal",ops:[{op:"set",target:"priceCents",value:999}]}};
}
""")
        (fake/'package.json').write_text('{"type":"module"}')
        out=p/'ledger.ndjson'
        subprocess.run(['node',Path(__file__).resolve().with_name('observe.mjs'),evidence,'interpreter-holdout-160',released,prior,fake,'deliberately-unmatched-no-provider',out],check=True)
        rows=list(map(json.loads,out.read_text().splitlines()))
        assert len(rows)==480
        assert all(r['available'] for r in rows if r['arm']!='candidate')
        fakeRows=[r for r in rows if r['arm']=='candidate']
        assert len(fakeRows)==160 and all(not r['available'] and 'output' not in r and r['nativeReceipts']==[None] for r in fakeRows)
        print('160/160 altered candidate bodies marked unavailable, with zero saved native answers or apparent candidate outputs used.')
if __name__=='__main__':
    main()
