"""Run the candidate's scoped tests at an explicit Git commit using local synthetic providers."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--repository',type=Path,required=True)
    ap.add_argument('--candidate-sha',required=True)
    ap.add_argument('--out',type=Path,required=True)
    args=ap.parse_args()
    repo=args.repository.resolve()
    sha=args.candidate_sha
    assert re.fullmatch('[0-9a-f]{40}',sha)
    previous='51650f2aadfe65e4b37491a0e8294b447f3f93bc'
    previous_tests=[
        'server-source-proof','server-explicit-dropdown','server-source-proof-field-http','server-selected-edit-scope',
        'server-delegated-decision','server-target-scope','server-price-scope-review','server-settlement-and-scope','server-authority','server-frozen-budget']
    groups={'continuationAndScope':['server-continued-dropdown','server-polite-allocation','server-reviewer-request','server-source-authority-followup'],
            'previousControlled':previous_tests}
    suites={}
    with tempfile.TemporaryDirectory() as directory:
        t=Path(directory)
        archive=t/'source.tar'
        subprocess.run(['git','archive','--output',archive,sha],check=True,cwd=repo)
        subprocess.run(['tar','-xf',archive,'-C',t],check=True)
        for group,names in groups.items():
            files=['tests/'+n+'.test.ts' for n in names]
            cmd=['node','--test','--test-reporter=tap',*files]
            process=subprocess.run(cmd,cwd=t,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
            output=process.stdout
            if process.returncode:
                print(output)
                process.check_returncode()
            summary={k:int(re.search(r'^# '+k+r' (\d+)\s*$',output,re.M)[1]) for k in ['tests','pass','fail','skipped','cancelled']}
            assert summary['pass']==summary['tests'] and summary['fail']==summary['skipped']==summary['cancelled']==0
            suites[group]={'files':{f:hashlib.sha256((t/f).read_bytes()).hexdigest() for f in files},'result':summary}
    result={'runtimeCommit':sha,'revision':'workshop-interpreter/23.1','suites':suites,
        'node':subprocess.check_output(['node','--version'],text=True).strip(),'historicalControlledRevision':previous,
        'controlledChecksPassed':True,'hostedCalls':0,'nativeModelCalls':0}
    with args.out.open('x') as stream:stream.write(json.dumps(result,indent=2,sort_keys=True)+'\n')
    print({g:s['result'] for g,s in suites.items()})
