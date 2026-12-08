"""Use the two original offline archive verifiers with just the revision pair changed."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

here=Path(__file__).resolve().parent
root=here.parents[1]
p=argparse.ArgumentParser()
p.add_argument('--evidence',type=Path,default=root)
p.add_argument('--output',type=Path,required=True)
args=p.parse_args()
result={}
frozen_drivers = {660: '8c7a0c28dc6308d8e903084d82692b63417b145a0e7c093fe38d0d4c8a6cb84a', 72: '4c6bd1c7b37da1cbc7c914390a8110eb0b04a920c53145159c6120419a20b7cc'}
with tempfile.TemporaryDirectory() as td:
    for size in (660,72):
        driver=(here.parent/'interpreter-remediation-22-2'/f'archive-{size}.mjs').read_bytes()
        assert hashlib.sha256(driver).hexdigest()==frozen_drivers[size]
        script=driver.decode()
        # All native requests, bindings, grader logic, and immutable replies
        # are shared. These substitutions select only the new revision pair.
        assert script.count('"workshop-interpreter/22.2"')==1
        assert script.count('"22.1"].includes(baseline)')==1
        script=script.replace('"workshop-interpreter/22.2"','"workshop-interpreter/22.3"').replace('"22.1"].includes(baseline)','"22.1", "22.2"].includes(baseline)')
        script=script.replace('PROMPT_REVISION','SELECTED_EDIT_REVISION')
        file=Path(td)/f'archive-{size}.mjs';file.write_text(script)
        r=subprocess.run(['node',file,root,args.evidence.resolve(),'22.2'],stdout=subprocess.PIPE,check=True)
        values=json.loads(r.stdout)
        if size==72:
            assert values['cases']==72 and not values['lost'] and not values['newWrong']
        else:
            assert sum(v['assessed'] for v in values.values())==660
            assert all(not v['losses'] and not v['newWrong'] and not v['unmatched'] for v in values.values())
        result[str(size)]=values
with args.output.open('x') as f:json.dump(result,f,indent=2);f.write('\n')
print('Verified 732 archived native trials with zero lost exact outcomes or new wrong proposals.')
