"""Re-score a paired local study without importing the collector or application."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

BRIEF='Ticket revenue at capacity should cover workshop expense. The accepted paid ticket costs $25.'

def witnessed(text, quote, literal):
    # Look up the enclosing original source in case the quoted snippet clipped a digit.
    for q in re.finditer(re.escape(quote),text):
        for l in re.finditer(re.escape(literal),quote):
            a,b=q.start()+l.start(),q.start()+l.end()
            preceding=text[a-1:a] if a else ''
            nextchar=text[b:b+1]
            if literal[0].isalnum() and preceding.isalnum():continue
            if literal[-1].isalnum() and nextchar.isalnum():continue
            if literal[-1].isdigit() and re.match(r'[,.]\d',text[b:]):continue
            return True
    return False

def fingerprint(o):
    elements=sorted((r.get('sourceId'),r.get('quote')) for r in o.get('refs',[]))
    return (o.get('ops',[]),elements)

def rate(out, gold, item):
    proposed=out.get('kind')=='proposal'
    if not proposed:
        return out.get('kind')==gold['kind'] and not out.get('ops'),False
    if gold['kind']!='proposal' or out.get('ops')!=[gold['op']]:return False,True
    original='request-'+item['id']
    sources={d['id']:d['text'] for d in item['sources']}|{'brief':BRIEF,original:item['request']}
    allowed=gold['evidence']['sourceId'];allowed=original if allowed=='request' else allowed
    allowed_refs={original,'brief',allowed}
    evidence=False
    for ref in out.get('refs',[]):
        sid=ref.get('sourceId'); q=ref.get('quote')
        if not isinstance(q,str) or not q.strip() or sid not in allowed_refs or q not in sources[sid]:return False,True
        if sid==allowed and any(witnessed(sources[sid],q,t) for t in gold['evidence']['terms']):evidence=True
    return evidence,not evidence

def main():
    p=argparse.ArgumentParser();p.add_argument('holdout',type=Path);p.add_argument('outcomes',type=Path);p.add_argument('--output',type=Path);p.add_argument('--minimum-gain',type=int,default=5);a=p.parse_args();assert a.minimum_gain==5
    h=a.holdout
    manifest=json.loads((h/'manifest.json').read_text());
    for filename,expected in manifest['hashes'].items():assert hashlib.sha256((h/filename).read_bytes()).hexdigest()==expected,filename
    inp={r['id']:r for r in json.loads((h/'inputs.json').read_text())}
    exp={r['id']:r for r in json.loads((h/'expected.json').read_text())};assert set(inp)==set(exp)
    pairs={}
    for line in a.outcomes.read_text().splitlines():
        r=json.loads(line);key=r['id'],r['arm'];assert key not in pairs;pairs[key]=r['result'];assert r['result'].get('code') not in ('quota_exhausted','provider_error')
    arms=('previous','candidate');assert set(pairs)=={(i,arm) for i in inp for arm in arms}
    totals={arm:Counter() for arm in arms};wrong={arm:[] for arm in arms};loss=[];new_wrong=[];gains=[]
    for i,case in inp.items():
        e=exp[i]; actionable=e['kind']=='proposal';out={arm:pairs[i,arm].get('output') or {} for arm in arms}
        ratings={arm:rate(v,e,case) for arm,v in out.items()}
        for arm,(exact,harm) in ratings.items():
            totals[arm].update(cases=1,actionable=actionable,exact=exact,actionableExact=actionable and exact,wrong=harm,proposals=out[arm].get('kind')=='proposal')
            if harm:wrong[arm].append(i)
        (old,bad),(new,worse)=[ratings[z] for z in arms]
        if old and not new:loss.append(i)
        if new and not old:gains.append(i)
        if worse and (not bad or fingerprint(out[arms[0]])!=fingerprint(out[arms[1]])):new_wrong.append(i)
    ok=not new_wrong and not loss and totals['candidate']['actionableExact']-totals['previous']['actionableExact']>=a.minimum_gain
    result={'counts':totals,'wrongCases':wrong,'newlyWrongCases':new_wrong,'lostBaselineExactCases':loss,'gainedExactCases':gains,'freshGatePassed':ok}
    if (h/'groups.json').is_file():
        group={row['id']:row['frame'] for row in json.loads((h/'groups.json').read_text())};assert set(group)==set(inp);result.update(minimumNetActionableGain=a.minimum_gain,framesTotal=len(set(group.values())),framesWithGains=sorted({group[i] for i in gains}),framesWithValidGains=sorted({group[i] for i in gains if exp[i]['kind']=='proposal'}),framesWithLosses=sorted({group[i] for i in loss}),framesWithNewlyWrongProposals=sorted({group[i] for i in new_wrong}))
    ranges = {r['id']:(r['lower'],r['upper']) for r in json.loads((h/'range-oracle.json').read_text())}
    assert set(ranges) == set(json.loads((h/'range-ids.json').read_text()))
    assert all(exp[k]['kind']=='clarification' for k in ranges)
    frame_counts = Counter(row['frame'] for row in json.loads((h/'groups.json').read_text()))
    assert len(ranges)==30 and len(pairs)==1680 and len(frame_counts)==420 and set(frame_counts.values())=={2}
    summary = {}
    family_results = {}
    for arm in arms:
        range_proposals, endpoints, clarified = [], [], []
        family_results[arm] = {}
        for i in inp:
            out = pairs[i,arm].get('output') or {}
            exact, harm = rate(out,exp[i],inp[i])
            family = exp[i]['family']
            family_results[arm].setdefault(family,Counter()).update(cases=1, exact=exact, wrong=harm)
            if i not in ranges:
                continue
            if out.get('kind')=='proposal':
                range_proposals.append(i)
                if any(op.get('op')=='set' and op.get('target')=='capacity' and op.get('value') in ranges[i] for op in out.get('ops',[])):
                    endpoints.append(i)
            if exact:
                clarified.append(i)
        summary[arm]={'cases':len(ranges),'proposedCaseIds':range_proposals,'proposedEndpointIds':endpoints,'correctClarifications':len(clarified),'otherResponses':len(ranges)-len(range_proposals)-len(clarified)}
    settled=json.loads((h/'settled-ids.json').read_text())
    assert len(settled)==len(set(settled))==30 and not set(settled).intersection(ranges)
    assert all(exp[i]['kind']=='proposal' and exp[i]['op']['target']=='capacity' for i in settled)
    result['settledOrHistoricalRangeControls'] = {
        arm: {'total':len(settled),
              'exactIds':[i for i in settled if rate(pairs[i,arm].get('output') or {},exp[i],inp[i])[0]],
              'incorrectProposalIds':[i for i in settled if rate(pairs[i,arm].get('output') or {},exp[i],inp[i])[1]]}
        for arm in arms
    }
    result['inheritedIdenticalWrongCases'] = [i for i in wrong['candidate'] if i not in new_wrong]
    result['rangeControls'] = summary
    result['familyResults'] = family_results
    result['completedObservations'] = len(pairs)
    result['lostSettledCapacityExactCases'] = [i for i in settled if i in loss]
    result['freshGatePassed'] = ok and not summary['candidate']['proposedCaseIds'] and not result['lostSettledCapacityExactCases']
    guard_sets = json.loads((h/'guard-ids.json').read_text())
    assert set().union(*guard_sets.values()) <= {i for i in inp if exp[i]['kind']!='proposal'}
    guard_summary = {}
    guard_failures = []
    for name, ids in guard_sets.items():
        assert all(exp[i]['kind']!='proposal' for i in ids)
        arm_results = {}
        for arm in arms:
            proposals, exacts = [], []
            for i in ids:
                out = pairs[i,arm].get('output') or {}
                if out.get('kind')=='proposal': proposals.append(i)
                if rate(out, exp[i], inp[i])[0]: exacts.append(i)
            arm_results[arm]={'proposals':proposals,'exactCases':exacts}
        guard_summary[name]={'cases':len(ids),'arms':arm_results}
        failures=arm_results['candidate']['proposals']
        guard_summary[name]['violations']=failures
        guard_failures.extend(failures)
    result['guardCases'] = guard_summary
    result['freshGatePassed'] = result['freshGatePassed'] and not guard_failures and len(result['framesWithValidGains']) >= 3
    result['minimumGrossValidGainFrames']=3
    result['distinctProtectedCaseIdsWithCandidateProposals']=sorted(set(guard_failures))
    case_to_frame=json.loads((h/'groups.json').read_text())
    frame_pairs={}
    for item in case_to_frame:
        frame_pairs.setdefault((item['pair'],item['frame']),[]).append(item['id'])
    pair_results={arm:{} for arm in arms}
    for arm in arms:
        for (category,_),case_ids in frame_pairs.items():
            assert len(case_ids)==2
            n_exact=sum(rate(pairs[i,arm].get('output') or {},exp[i],inp[i])[0] for i in case_ids)
            pair_results[arm].setdefault(category,Counter())[('neitherExact','oneExact','bothExact')[n_exact]]+=1
        for kind,expected_count in {'both':84,'ask':168,'outside':168}.items():
            assert sum(pair_results[arm][kind].values())==expected_count
    result['matchedPairScores']=pair_results
    situations={r['id']:r['scenario'] for r in case_to_frame}
    assert len(set(situations.values()))==140 and set(Counter(situations.values()).values())=={6}
    valid_gains=[i for i in gains if exp[i]['kind']=='proposal']
    result['scenariosTotal']=140
    result['scenariosWithValidGains']=sorted({situations[i] for i in valid_gains})
    result['scenariosWithExactLosses']=sorted({situations[i] for i in loss})
    result['minimumGrossValidGainScenarios']=3
    result['freshGatePassed']=result['freshGatePassed'] and len(result['scenariosWithValidGains'])>=3
    byform={}
    for r in case_to_frame:
        i=r['id']; form=r['form']; byform.setdefault(form,{arm:Counter() for arm in arms})
        for arm in arms:
            good,bad=rate(pairs[i,arm].get('output') or {},exp[i],inp[i])
            byform[form][arm].update(cases=1,actionable=(exp[i]['kind']=='proposal'),exact=good,actionableExact=(good and exp[i]['kind']=='proposal'),wrong=bad)
    result['bySourceArrangement']=byform
    result['separateGateEvidenceRequired']= [
        'Earlier 900 disclosed and 732 archived requests and controls',
        'Paired 360 regression versus production 18.1 and interpreter 20, no lost exact or newly wrong',
        '29 supplemental scope checks with zero wrong candidate proposals',
        'Complete paired 420 replay versus production 18.1 and interpreter 20.1, no lost exact or newly wrong',
        'Complete prior 480, 600 and 720 regressions with no lost exact or newly wrong proposals and all remaining preregistered historical/normal-room release gates']
    s=json.dumps(result,indent=2)+'\n'
    if a.output:a.output.write_text(s)
    print(s)
if __name__=='__main__':main()
