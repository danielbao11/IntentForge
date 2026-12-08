"""Verify both separate ledgers and the prespecified 412-case robustness requirement."""
import argparse
from collections import Counter
import hashlib
import importlib.util
import json
from pathlib import Path

here=Path(__file__).resolve().parent
study=here.parent
first=study/'interrupted-primary'
def load(path):
    return json.loads(path.read_text())
def rows(path):
    return [json.loads(line) for line in path.read_text().splitlines() if line]
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def verify_prefix():
    info=load(first/'evidence.json')
    for name,sha in info['sha256'].items():assert digest(first/name)==sha,name
    prefix=load(first/'run.json')
    outcomes=rows(first/'outcomes.ndjson');calls=rows(first/'physical-responses.ndjson')
    assert prefix['planned']==840 and prefix['completed']==len(outcomes)==15
    assert prefix['unresolved']==1 and prefix['physical']==len(calls)==8 and prefix['stopped']
    assert len([c for c in calls if c['raw'] is None])==1
    assert calls[-1]['id']==8 and calls[-1]['raw'] is None
    ids=[r['id'] for r in load(study/'inputs.json')]
    exposed=load(here/'exposed-ids.json');unexposed=load(here/'unexposed-ids.json')
    assert ids==exposed+unexposed and len(exposed)==8 and len(unexposed)==412
    assert list(dict.fromkeys(r['id'] for r in outcomes))==exposed
    assert set(exposed)=={c['caseId'] for c in calls}
    assert digest(here/'unexposed-ids.json')=='4a81806b35da0905d712df4c99f613884d2ba25343d0c688d2821725948ec60b'
    assert digest(here/'exposed-ids.json')=='71cb46d8cead33914ba271a138be2092f0b746769f629950a3ffacc2ee9a8750'
    return unexposed

def assess():
    ids=verify_prefix()
    spec=importlib.util.spec_from_file_location('literal_oracle', study.parent/'interpreter-resolution-300/grade.py')
    oracle=importlib.util.module_from_spec(spec);spec.loader.exec_module(oracle)
    cases,gold=[{r['id']:r for r in load(study/name)} for name in ('inputs.json','expected.json')]
    prior=load(first/'run.json');new=load(study/'run.json');power=load(here/'power.json')
    assert len(cases)==420
    counts={arm:Counter() for arm in ('previous','candidate')}
    observed={(r['id'],r['arm']):r for r in rows(study/'outcomes.ndjson')}
    safe_groups=load(study/'guard-ids.json')
    protected=set().union(load(study/'range-ids.json'),*(safe_groups[k] for k in ('individualBooking','conditionalCapacity','abandonedChoices')))
    states={'lostExact':[],'newWrong':[],'retainedWrong':[],'newlyExactActionable':[],'protectedProposals':[]}
    for i in ids:
        expected=gold[i]
        actionable=expected['kind']=='proposal'
        grades={};outputs={}
        for arm,tally in counts.items():
            output=observed[i,arm]['result'].get('output') or {};outputs[arm]=output
            grade=oracle.classify(output,expected,cases[i]);grades[arm]=grade
            ok=grade=='exact';prop=oracle.proposes(output)
            tally.update(cases=1,actionable=actionable,control=not actionable,exact=ok,actionableExact=actionable and ok,
                         controlsExact=not actionable and ok,proposed=prop,wrong=prop and not ok)
        b,c=grades['previous'],grades['candidate']
        if b=='exact' and c!='exact':states['lostExact'].append(i)
        if actionable and c=='exact' and b!='exact':states['newlyExactActionable'].append(i)
        if oracle.proposes(outputs['candidate']) and i in protected:states['protectedProposals'].append(i)
        if oracle.proposes(outputs['candidate']) and c!='exact':
            same=(oracle.proposes(outputs['previous']) and b!='exact'
                  and oracle.proposal_signature(outputs['previous'])==oracle.proposal_signature(outputs['candidate']))
            states['retainedWrong' if same else 'newWrong'].append(i)
    assert counts['candidate']['actionable']==246 and counts['candidate']['control']==166
    complete=(new['completed']==840 and new['planned']==840 and new['unresolved']==0 and new['stopped'] is None and len(observed)==840)
    diff=counts['candidate']['actionableExact']-counts['previous']['actionableExact']
    guards={'completeRepeat840':complete,'allFourOriginalCriteriaOnRepeat':load(study/'release-decision.json')['eligible'],
            'atLeastFiveMoreValidOn412':diff>=5,'zeroExactLossOn412':not states['lostExact'],
            'zeroNewOrChangedWrongOn412':not states['newWrong'],'zeroProtectedProposalsOn412':not states['protectedProposals'],
            'powerPreventionVerified':power['before']['idleSystemSleepPrevented'] and power['after']['idleSystemSleepPrevented'] and power['guardStillRunning'] and power['collectorExit']==0}
    completed_prior=[c for c in rows(first/'physical-responses.ndjson') if c['raw'] is not None]
    prior_tokens={k:sum(c['raw']['usage'][k] for c in completed_prior) for k in ('prompt_tokens','completion_tokens')}
    recently=load(study/'resources.json')
    return {'condition':'Unconditional full replication after host sleep, plus independent prespecified grade on the 412 requests never entered by the original collector.',
            'originalPrimary':{'planned':prior['planned'],'outcomes':prior['completed'],'completedPhysicalReplies':len(completed_prior),
                               'physicalReservations':prior['physical'],'unresolved':prior['unresolved'],'eligible':False},
            'repeat':new,'unexposed412':{'denominators':{'actionable':246,'clarification':84,'unsupported':82},'byArm':counts,
                                         'netExactActionable':diff,'casewise':states},
            'combinedResourceAccounting':{'physicalReservations':prior['physical']+new['physical'],
                                         'nativeRepliesReceived':len(completed_prior)+recently['completedNativeCalls'],
                                         'originalUnresolved':prior['unresolved'],
                                         'knownPromptTokens':prior_tokens['prompt_tokens']+recently['promptTokens'],
                                         'knownCompletionTokens':prior_tokens['completion_tokens']+recently['completionTokens'],
                                         'unresolvedAttemptUsage':'Unavailable; no token quantity imputed.'},
            'recoveryConditions':guards,'eligible':all(guards.values())}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--prefix-only',action='store_true');parser.add_argument('--write',action='store_true');args=parser.parse_args()
    if args.prefix_only:verify_prefix();print('Verified original incompleteness, raw hashes and frozen untouched subset. No grading.')
    else:
        result=assess();buf=(json.dumps(result,indent=2)+'\n').encode();name=here/'decision.json'
        if args.write:
            with name.open('xb') as out:out.write(buf)
        else:assert name.read_bytes()==buf
        print(json.dumps({'eligible':result['eligible'],'recoveryConditions':result['recoveryConditions'],'unexposedCounts':result['unexposed412']['byArm']}))
