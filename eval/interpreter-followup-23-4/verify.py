"""Recompute the 23.3.1 to 23.4 historical comparison without any network provider."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tempfile

METHOD = Path(__file__).resolve().parent
ROOT = METHOD.parents[1]
HISTORY = '46eede412ddde23340104d8bff43efe1b78180fb'
CANDIDATE = 'ac7fd72d109f89cbb8ee812fc7d91960cd483f0f'

def git(*args):
    return subprocess.check_output(['git',*args],cwd=ROOT)

def digest(path):
    return sha256(path.read_bytes()).hexdigest()

def write(path,obj):
    path.write_text(json.dumps(obj,sort_keys=True)+'\n')

def main():
    source=ROOT/'eval/interpreter-source-proof-23'
    sys.path.insert(0,str(source))
    from run import archive
    from grade import module
    graph=module(ROOT/'eval/interpreter-transfer-840/verify.py','source_graph')
    expected=json.loads((METHOD/'comparison.json').read_bytes())
    index=json.loads((METHOD/'identity.json').read_bytes())
    for n,h in index['files'].items():
        if digest(METHOD/n)!=h:raise ValueError('Changed comparison file: '+n)
    previous=json.loads(git('show',HISTORY+':eval/interpreter-followup-23-3/second-vs-23-2.json'))
    refs=json.loads(git('show',HISTORY+':eval/interpreter-followup-23-2/results/historical.json'))['comparisonSources']
    new_source={'commit':CANDIDATE,'revision':'workshop-interpreter/23.4'}
    for info in [previous['candidate'],new_source]:
        code=graph.interpreter_sources(ROOT,info['commit'])
        if graph.graph_hash(code)!=index['sourceGraphs'][info['revision']]:
            raise ValueError('Different runtime input graph: '+info['revision'])
    checked=ROOT/'eval/interpreter-followup-23-2/observe.mjs'
    if digest(checked)!=index['fiveArmObserver']:raise ValueError('Changed historical observer')
    with tempfile.TemporaryDirectory(prefix='workshop-field-pair-') as temp:
        tmp=Path(temp)
        earlier=[]
        for label in ['production','prior','measured','retained']:
            dest=tmp/('prior-'+label)
            archive(ROOT,refs[label]['commit'],dest)
            earlier.append(dest)
        old=tmp/'old-source';current=tmp/'new-source'
        archive(ROOT,previous['candidate']['commit'],old)
        archive(ROOT,CANDIDATE,current)
        first=tmp/'first';second=tmp/'second'
        first.mkdir();second.mkdir()
        write(first/'results.json',previous)
        minimal={'candidate':new_source,'original300':previous['original300'],'studyDigests':previous['studyDigests'],'cohorts':{}}
        for cohort,original in previous['cohorts'].items():
            study=ROOT/'eval'/cohort
            for n,h in previous['studyDigests'][cohort].items():
                if digest(study/n)!=h:raise ValueError('Changed original '+cohort+'/'+n)
            for engine,rev,folder in [(old,previous['candidate']['revision'],first),(current,new_source['revision'],second)]:
                output=folder/(cohort+'.candidate.ndjson')
                subprocess.run(['node',checked,ROOT,cohort,*earlier,engine,rev,output],cwd=ROOT,check=True)
                if folder==first and digest(output)!=original['candidateLedgerSha256']:
                    raise ValueError('Changed original 23.3.1 observations: '+cohort)
                if folder==second:
                    minimal['cohorts'][cohort]={'candidateLedgerSha256':digest(output)}
        write(second/'results.json',minimal)
        replayed=tmp/'comparison.json'
        subprocess.run([sys.executable,'-B',METHOD/'compare.py','--repository',ROOT,'--first',first,'--second',second,'--out',replayed],check=True)
        if replayed.read_bytes()!=(METHOD/'comparison.json').read_bytes():
            raise ValueError('One or more outcomes, source citations or dispatch transitions differ')
    print(f"Verified {expected['totals']['comparable']} historical inputs, including the exact dispatch comparison and optional field outcomes. No new model calls.")
if __name__=='__main__':
    main()
