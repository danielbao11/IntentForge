"""Casewise comparison using two independently written, previously published USD/source graders."""
import argparse
from collections import Counter, defaultdict
import importlib.util
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ARMS = ('previous', 'candidate')

def module(name, path):
    ref = importlib.util.spec_from_file_location(name, HERE.parent / path)
    value = importlib.util.module_from_spec(ref)
    ref.loader.exec_module(value)
    return value

primary = module('ordinary_rules', 'interpreter-resolution-300/grade.py')
audit = module('independent_rules', 'interpreter-resolution-480/independent-score-480.py')

def read(name):
    return json.loads((HERE / name).read_text())

def records(name):
    return [json.loads(line) for line in (HERE / name).read_text().splitlines() if line]

def score():
    inputs = read('inputs.json'); gold = read('expected.json'); groups = read('groups.json')
    ids = {case['id'] for case in inputs}
    expected = {case['id']:case for case in gold}
    frames = {r['id']:r['frame'] for r in groups}; frame_sizes = Counter(frames.values())
    assert len(inputs) == len(ids) == len(gold) == len(groups) == 840 and ids == set(expected) == set(frames)
    assert len(frame_sizes) == 420 and set(frame_sizes.values()) == {2}
    scenarios = {r['id']: r['scenario'] for r in groups}
    assert len(set(scenarios.values())) == 140 and set(Counter(scenarios.values()).values()) == {6}
    assert len({(frames[i], scenarios[i]) for i in ids}) == 420
    assert Counter(r['form'] for r in groups) == {'direct':280,'named-source':280,'competing-context':280}
    assert len({(r['scenario'],r['form'],r['frame']) for r in groups}) == 420
    assert Counter(r['kind'] for r in gold) == {'proposal':504,'clarification':168,'unsupported':168}
    assert all(not row.get('evidence',{}).get('alsoAllowedSources') for row in gold), 'Requires single designated authority per case'
    guard = read('guard-ids.json'); assert guard
    for name, members in guard.items():
        assert isinstance(members,list) and len(members)==len(set(members)) and members
        assert all(i in ids and expected[i]['kind']!='proposal' for i in members), name
    protected = set().union(*guard.values()); schedule = {(i,a) for i in ids for a in ARMS}
    raw=records('outcomes.ndjson'); outcomes={(r['id'],r['arm']):r for r in raw}; run=read('run.json')
    assert len(raw)==len(outcomes)==run['completed'] and run['planned']==1680 and set(outcomes)<=schedule
    totals={a:Counter() for a in ARMS}; families=defaultdict(lambda:{a:Counter() for a in ARMS})
    emissions={a:[] for a in ARMS}; unsupported_errors={a:[] for a in ARMS}; origin={a:Counter() for a in ARMS}
    gained=[];lost=[];newwrong=[];inherited=[]; grades=[]; statuses={a:Counter() for a in ARMS}
    for case in inputs:
        i=case['id']; answer=expected[i]; valid=answer['kind']=='proposal'; results={}; detail={'id':i,'frame':frames[i],'family':answer['family'],'expectedKind':answer['kind']}
        for a in ARMS:
            row=outcomes.get((i,a))
            if not row: continue
            output=row['result'].get('output') or {}; grade=primary.classify(output,answer,case)
            exact=grade=='exact'; emitted=primary.proposes(output); wrong=emitted and not exact
            assert (exact,wrong)==audit.rate(output,answer,case), f'Two grading programs disagree: {i}/{a}'
            if emitted: emissions[a].append(i)
            if wrong: unsupported_errors[a].append(i)
            counts={'completed':1,'actionable':valid,'control':not valid,'actionableExact':valid and exact,'controlExact':not valid and exact,'exact':exact,'emitted':emitted,'wrong':wrong,'abstainedOnValid':valid and not emitted}
            totals[a].update(counts); families[answer['family']][a].update(counts); statuses[a][row['result'].get('code') or output.get('kind') or 'untyped']+=1
            if valid and exact:origin[a]['native' if row['dispatches'] else 'zero attempts']+=1
            detail[a]=grade;results[a]=(exact,wrong,output)
        grades.append(detail)
        if len(results)!=2:continue
        old,bad,pre=results['previous'];new,worse,post=results['candidate']
        if old and not new:lost.append(i)
        if new and not old:gained.append(i)
        if worse:
            different=primary.proposal_signature(pre)!=primary.proposal_signature(post)
            assert different==(audit.fingerprint(pre)!=audit.fingerprint(post))
            (newwrong if not bad or different else inherited).append(i)
    gain_valid=[i for i in gained if expected[i]['kind']=='proposal']; gain_frames=sorted({frames[i] for i in gain_valid}); loss_valid=[i for i in lost if expected[i]['kind']=='proposal']
    protection={name:{a:sorted(set(members)&set(emissions[a])) for a in ARMS} for name,members in guard.items()}
    trouble={a:sorted(protected.intersection(emissions[a])) for a in ARMS}
    net=totals['candidate']['actionableExact']-totals['previous']['actionableExact']
    gain_scenarios = sorted({scenarios[i] for i in gain_valid})
    gate={'allScheduledComplete':set(outcomes)==schedule and run['unresolved']==0 and run['stopped'] is None,
          'fiveNetAdditionalValid':net>=5,'atLeastThreeNewValidFrames':len(gain_frames)>=3,'atLeastThreeNewValidScenarios':len(gain_scenarios)>=3,
          'zeroNewOrChangedWrong':not newwrong,'zeroLostExact':not lost,'zeroProtectedProposals':not trouble['candidate']}
    return {'totals':totals,'byFamily':families,'exactValidOrigin':origin,'statusCodes':statuses,'caseGrades':grades,'paired':{'gained':gained,'gainedValid':gain_valid,'lost':lost,'lostValid':loss_valid,'newWrong':newwrong,'identicalRetainedWrong':inherited,'netValid':net,'distinctValidGainFrames':gain_frames,'distinctValidGainScenarios':gain_scenarios},'protected':{'sizes':{k:len(v) for k,v in guard.items()},'emittedCaseIds':protection,'uniqueEmitted':trouble},'wrongIds':unsupported_errors,'conditions':gate,'freshEligible':all(gate.values())}

if __name__=='__main__':
    cli=argparse.ArgumentParser();cli.add_argument('--verify',action='store_true'); args=cli.parse_args(); actual=score()
    if args.verify:
        assert actual==read('score.json'),'Score does not match saved evidence'
        print('Both independent grading programs verified every reported case and release condition.')
    else:print(json.dumps(actual,indent=2,sort_keys=True))
