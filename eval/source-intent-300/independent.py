"""Grade the sealed three-arm workshop comparison without invoking any interpreter."""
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
    refs=o.get('refs',[])
    elements=sorted(json.dumps([r.get('sourceId'),r.get('quote')],sort_keys=True) if isinstance(r,dict) else json.dumps(r,sort_keys=True) for r in refs) if isinstance(refs,list) else repr(refs)
    return (o.get('ops',[]),elements)

def rate(out, gold, item):
    proposed=out.get('kind')=='proposal'
    if not proposed:
        return out.get('kind')==gold['kind'] and not out.get('ops'),False
    if gold['kind']!='proposal' or json.dumps(out.get('ops'),sort_keys=True)!=json.dumps([gold['op']],sort_keys=True):return False,True
    if not isinstance(out.get('refs'),list) or not all(isinstance(ref,dict) for ref in out['refs']):return False,True
    original='request-'+item['id']
    sources={d['id']:d['text'] for d in item['sources']}|{'brief':BRIEF,original:item['request']}
    allowed=gold['evidence']['sourceId'];allowed=original if allowed=='request' else allowed
    allowed_refs={original,'brief',allowed}
    evidence=False
    for ref in out.get('refs',[]):
        sid=ref.get('sourceId'); q=ref.get('quote')
        if not isinstance(sid,str) or not isinstance(q,str) or not q.strip() or sid not in allowed_refs or q not in sources[sid]:return False,True
        if sid==allowed and any(witnessed(sources[sid],q,t) for t in gold['evidence']['terms']):evidence=True
    return evidence,not evidence

def grade(root, ledger, arm_names):
    manifest=json.loads((root/'manifest.json').read_bytes())
    for filename, expected in manifest['hashes'].items():
        assert hashlib.sha256((root/filename).read_bytes()).hexdigest()==expected, filename
    def index(filename):return {r['id']:r for r in json.loads((root/filename).read_bytes())}
    inp=index('inputs.json'); gold=index('expected.json'); group=index('groups.json')
    protected=set.union(*map(set,json.loads((root/'guard-ids.json').read_bytes()).values()))
    assert len(inp)==300 and set(inp)==set(gold)==set(group)
    assert protected=={i for i in inp if gold[i]['kind']!='proposal'} and len(protected)==120
    assert len(set(arm_names.values()))==3
    rows={}; arm_by_name={name:role for role,name in arm_names.items()}
    for n,line in enumerate(ledger.read_text().splitlines(),1):
        r=json.loads(line); key=r['id'],arm_by_name[r['arm']]
        assert key not in rows, ('Repeated ledger slot',n)
        assert isinstance(r['result'],dict) and r['result'].get('code') not in ('quota_exhausted','provider_error'), ('Non-completion',n)
        out=r['result'].get('output') or {}
        assert isinstance(out,dict), ('Malformed observation envelope',n)
        rows[key]=out
    assert set(rows)=={(i,role) for i in inp for role in arm_names},'Require 900 unique completed observations'
    ratings={(i,role):rate(out,gold[i],inp[i]) for (i,role),out in rows.items()}
    counts={}; protected_drafts={};by_family={};by_form={}
    for arm in arm_names:
        total=Counter();protected_drafts[arm]=[];by_family[arm]={};by_form[arm]={}
        for i in inp:
            exact,wrong=ratings[i,arm]; valid=i not in protected; proposal=rows[i,arm].get('kind')=='proposal'
            features=dict(cases=1,actionable=valid,exact=exact,actionableExact=bool(valid and exact),wrong=wrong,proposals=proposal)
            total.update(features)
            by_family[arm].setdefault(gold[i]['family'],Counter()).update(features)
            by_form[arm].setdefault(group[i]['form'],Counter()).update(features)
            if not valid and proposal:protected_drafts[arm].append(i)
        counts[arm]=total
    comparisons={}
    for control in ('previous','retained'):
        gains=[];losses=[];new_wrong=[];unchanged_wrong=[]
        for i in inp:
            baseline,bad_old=ratings[i,control]; candidate,bad_now=ratings[i,'candidate']
            if baseline and not candidate:losses.append(i)
            if candidate and not baseline:gains.append(i)
            if bad_now:
                identical=bad_old and fingerprint(rows[i,control])==fingerprint(rows[i,'candidate'])
                (unchanged_wrong if identical else new_wrong).append(i)
        valid_gains=[i for i in gains if i not in protected]
        comparisons[control]={
            'netSupportedExactGain': counts['candidate']['actionableExact']-counts[control]['actionableExact'],
            'gainedExactCases':gains,'gainedSupportedExactCases':valid_gains,
            'situationsWithValidGains':sorted({group[i]['scenario'] for i in valid_gains}),
            'lostBaselineExactCases':losses,'newlyWrongCases':new_wrong,'inheritedIdenticalWrongCases':unchanged_wrong,
        }
    passed=(all(c['netSupportedExactGain']>=5 and len(c['situationsWithValidGains'])>=3 for c in comparisons.values())
            and all(not c['lostBaselineExactCases'] and not c['newlyWrongCases'] for c in comparisons.values())
            and not protected_drafts['candidate'])
    return {'completedObservations':len(rows),'counts':counts,'armNames':arm_names,'comparisons':comparisons,
            'protectedCandidateDrafts':protected_drafts['candidate'],'protectedDraftsByArm':protected_drafts,
            'familyResults':by_family,'bySourceArrangement':by_form,'freshGatePassed':passed,
            'separateGateEvidenceRequired':['Complete the frozen retrospective replay including the earlier 144 and 240, all 4,320 and the archived 732; preserve exact cases against both references and introduce no new or changed wrong proposals',
                                           'All specified supported/negative controls and normal-room compatibility, authorization and provenance gates'],
            'deploymentAuthorizedByThisReport':False,
            'manifestSha256':hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest(),'ledgerSha256':hashlib.sha256(ledger.read_bytes()).hexdigest()}

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('holdout',type=Path);p.add_argument('outcomes',type=Path);p.add_argument('--output',type=Path)
    p.add_argument('--previous-arm',default='previous');p.add_argument('--retained-arm',default='retained');p.add_argument('--candidate-arm',default='candidate')
    a=p.parse_args();data=grade(a.holdout,a.outcomes,{'previous':a.previous_arm,'retained':a.retained_arm,'candidate':a.candidate_arm})
    body=json.dumps(data,indent=2)+'\n'
    if a.output:a.output.write_text(body)
    print(body,end='')
