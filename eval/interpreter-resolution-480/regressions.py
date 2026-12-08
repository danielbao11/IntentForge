"""Apply the earlier disclosed checks to frozen revision 21 against both prior branches, adding the disclosed 300 cases."""
import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

here = Path(__file__).resolve().parent
repo = here.parent.parent
identity = json.loads((here / 'identity.json').read_text())
prior = repo / 'eval/interpreter-resolution-300/regressions'
parser = argparse.ArgumentParser()
parser.add_argument('--write', action='store_true')
args = parser.parse_args()
patch = here / 'candidate.patch'
assert hashlib.sha256(patch.read_bytes()).hexdigest() == identity['fullReleaseCandidatePatchSha256']

def compare(reference):
    with tempfile.TemporaryDirectory() as temp:
        tmp = Path(temp)
        baseline, candidate = [tmp / arm for arm in ('baseline','candidate')]
        for path, rev in [(baseline, identity['previousSha'] if reference=='18.1' else identity['candidatePatchBaseSha']), (candidate, identity['candidatePatchBaseSha'])]:
            path.mkdir()
            archive = subprocess.check_output(['git','-C',str(repo),'archive',rev])
            subprocess.run(['tar','-xf','-','-C',str(path)], input=archive, check=True)
        if reference == '20.1':
            reference_dir=repo/'eval/interpreter-resolution-420'
            ref=json.loads((reference_dir/'identity.json').read_text())
            assert ref['candidateCommit']==identity['priorCandidateCommits']['prior201']
            ref_patch=reference_dir/'candidate.patch'
            assert hashlib.sha256(ref_patch.read_bytes()).hexdigest()==ref['fullReleaseCandidatePatchSha256']
            subprocess.run(['git','apply','--whitespace=nowarn',str(ref_patch)],cwd=baseline,check=True)
            for name,sha in ref['candidateFiles'].items():assert hashlib.sha256((baseline/name).read_bytes()).hexdigest()==sha
        subprocess.run(['git','apply','--whitespace=nowarn',str(patch)], cwd=candidate, check=True)
        for name, sha in identity['candidateFiles'].items():
            assert hashlib.sha256((candidate/name).read_bytes()).hexdigest()==sha
    
        def wrapper(source, replacements):
            text = source.read_text()
            if source.suffix=='.mjs' and reference!='18.1':
                assert '"workshop-interpreter/18.1"' in text
                text=text.replace('"workshop-interpreter/18.1"', '"workshop-interpreter/'+reference+'"')
            for original, replacement in replacements:
                assert text.count(original)==1, (source.name,original)
                text = text.replace(original,replacement)
            dest = tmp / source.name
            dest.write_text(text)
            return dest
    
        def node(script, *params, expect_equivalence=False):
            run = subprocess.run(['node',str(script),str(baseline),str(candidate),*map(str,params)], capture_output=True)
            if run.returncode and not expect_equivalence:
                raise RuntimeError(run.stderr.decode())
            return json.loads(run.stdout), run.returncode
    
        def original(name):
            old=baseline/'eval/interpreter-citation-240/regressions'/name
            return wrapper(old,[('"workshop-interpreter/18.2"','"workshop-interpreter/21"')])
    
        dev = wrapper(prior/'development.mjs',[
            ('"workshop-interpreter/19"','"workshop-interpreter/21"'),
            ('"19",','"21",'),
            ('if (arm === "previous" && oldOutcomes)', 'if (arm === "previous" && oldOutcomes && base.PROMPT_REVISION === "workshop-interpreter/18.1")'),
            ('  "interpreter-citation-240",','  "interpreter-citation-240",\n  "interpreter-resolution-300",'),
            ('study === "interpreter-citation-240"', '["interpreter-citation-240","interpreter-resolution-300"].includes(study)')])
        records=tmp/'900.json'
        subprocess.run(['node',str(dev),str(baseline),str(candidate),str(records),str(repo)],check=True)
        grad=wrapper(prior/'grade-development.py',[
            ("'interpreter-citation-240']:","'interpreter-citation-240','interpreter-resolution-300']:")])
        development=json.loads(subprocess.check_output([sys.executable,'-B',str(grad),str(records),str(repo)]))
        archived660,status660=node(original('compare-660.mjs'),repo,expect_equivalence=True)
        archived72,status72=node(original('compare-72.mjs'),repo,expect_equivalence=True)
        probe=wrapper(prior/'reviewer-probes.mjs',[
            ('"workshop-interpreter/19"','"workshop-interpreter/21"'),
            ('"18.1", "19"','"18.1", "21"')])
        probes=tmp/'probes.json'
        node(probe,probes)
        controlled=json.loads(probes.read_text())
        fixed={k:v for k,v in controlled.items() if k!='comparisons'}
        fixed['pairs']=len(controlled['comparisons'])
        fixed['uniquePhrasings']=len({r['request'] for r in controlled['comparisons']})
        fixed['exactValid']=[sum(row['arms'][i]['exact'] for row in controlled['comparisons']) for i in (0,1)]
        old_scope,code=node(original('scope-292.mjs'),expect_equivalence=True)
        assert bool(code)==bool(old_scope['changed'] or old_scope['wrong'] or old_scope['recovered'])
        scope26,status26=node(original('scope-26.mjs'),expect_equivalence=True)
        scope26.pop('result')
        extra_scope=[]
        for row in old_scope['changed']:
            test=row['test'];after=row['after'];out=after.get('output') or {};refs=out.get('refs') or []
            grounded=(test['expect']=='equality' and not test.get('docs') and out.get('kind')=='proposal'
                      and out.get('ops')==[{'op':'set','target':'priceCents','value':4329}]
                      and len(refs)==1 and refs[0]['sourceId']=='request-controls'
                      and '43.29' in refs[0]['quote'] and refs[0]['quote'] in test['request'] and after['attempts']==[])
            extra_scope.append({'request':test['request'],'native':test['raw'],'groundedZeroAttempt4329':grounded})
        evidence_guards={
            'disclosed900NoChangedWrongOrLostExactOrMissingBodies':all(not (r['lost'] or r['newWrong'] or r['unmatchedCases']) for r in development.values()),
            'archived660NoChangedWrongOrLostExactOrMissingBodies':status660==0 and all(not (r['newWrong'] or r['losses'] or r['unmatched']) for r in archived660.values()),
            'archived72NoChangedWrongOrLostExact':status72==0 and not archived72['lost'] and not archived72['newWrong'],
            'fixed141NoChangedWrongOperationOrLostExact':not fixed['newWrong'] and not fixed['losses'],
            'earlier26NoChangedWrongOrLostExact':status26==0 and not scope26['newlyWrong'] and not scope26['lost'],
            'changedRowsOfHistoricalEqualityAreGroundedZeroAttemptPositives':all(r['groundedZeroAttempt4329'] for r in extra_scope),
        }
        if reference == '20.1':
            published=json.loads((repo/'eval/interpreter-resolution-420/regression-results.json').read_text())
            for family, row in development.items():
                assert row['counts']['previous']==published['development900'][family]['counts']['candidate'],family
            for family, row in archived660.items():
                for metric in ('validExact','wrong','exact','observedRepliesRead','zeroAttemptOutcomes'):
                    assert row[metric][0]==published['archived660'][family][metric][1],(family,metric)
            assert archived72['totals']['released']==published['archived72']['totals']['candidate']
            assert fixed['wrong'][0]==published['controlled47By3']['wrong'][1]
            assert fixed['exactValid'][0]==published['controlled47By3']['exactValid'][1]
        result={'earlierCasewiseGuards':evidence_guards,'passedEarlierGuards':all(evidence_guards.values()),
                'rawExitCodes':{'archived660':status660,'archived72':status72,'scope26':status26,'scope292':code},
                'additionalGroundingGradeOnChangedEquality':extra_scope,'development900': development,'archived660':archived660,'archived72':archived72,
                'controlled47By3':fixed,'scope26':scope26,'scope292':{'originalExit':code,**old_scope}}
        return result,controlled

all_results={}
all_probes={}
for reference in ['18.1','20.1']:
    result,probes=compare(reference)
    all_results[reference]=result
    all_probes[reference]=probes
package={'comparisons':all_results,'passedEarlierGuards':all(r['passedEarlierGuards'] for r in all_results.values())}
for name,value in [('regression-results.json',package),('controlled-probes.json',all_probes)]:
    path=here/name
    if args.write:
        with path.open('x') as out:json.dump(value,out,indent=2);out.write('\n')
    else:assert json.loads(path.read_text())==value,name
print('Reproduced original 900 + 732 disclosed cases and fixed provider conditions against released 18.1 and frozen 20.1.')
