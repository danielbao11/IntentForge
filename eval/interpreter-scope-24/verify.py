"""Offline independent rescore of the captured SQLite room evidence, Python standard library only."""
import argparse
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

HERE=Path(__file__).resolve().parent

def read(path):
    return json.loads(path.read_text())

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def contains_term(quote,term):
    left=r'(?<![\w])' if term[0].isalnum() else ''
    right=r'(?![\w]|[.,]\d)' if term[-1].isdigit() else r'(?![\w])' if term[-1].isalnum() else ''
    return re.search(left+re.escape(term)+right,quote) is not None

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--raw',type=Path,default=HERE/'outcomes.json')
    p.add_argument('--output',type=Path)
    p.add_argument('--check',type=Path)
    a=p.parse_args();lock=read(HERE/'execution-lock.json');manifest=read(HERE/'manifest.json')
    assert digest(HERE/'manifest.json')==lock['caseManifestSha256']
    for name,expected in manifest['hashes'].items():assert digest(HERE/name)==expected
    assert digest(HERE/'probe.mjs')==lock['runnerSha256']
    raw=read(a.raw)
    assert raw['runnerSha256']==lock['runnerSha256'] and raw['caseManifestSha256']==lock['caseManifestSha256']
    assert [r['commit'] for r in raw['versions']]==[lock['baseline'],lock['candidate']]
    assert raw['physicalModelCalls']==raw['productionRequests']==0
    suite=read(HERE/'cases.json')
    inputs={c['id']:(pair,c) for pair in suite for c in pair['cases']}
    data={(o['revision'],o['id']):o for o in raw['observations']}
    arms=[r['revision'] for r in raw['versions']]
    assert len(raw['observations'])==len(data)==48 and set(data)=={(rev,i) for rev in arms for i in inputs}
    summaries={};compact={};reports=[]
    for rev in arms:
        counts=Counter();by_domain={}
        for i,(pair,c) in inputs.items():
            row=data[rev,i];out=row['persisted'];integrity=row['integrity'];provider=row['provider']
            assert out['actorVerified'] and out['promptRevision']==rev
            assert integrity['acceptedStateAndRegistrationUnchanged'] and integrity['persistedAfterSqliteReopen']
            assert integrity['headBefore']==integrity['headAfter']==1
            assert integrity['originalRegistration']=={'quotedPriceCents':2500,'answers':{}}
            assert provider['reservations']==len(provider['dispatches'])==len(out['attempts']) and not provider['errors']
            proposal=out['status']=='pending';gold=c['expected']
            projected=[]
            for ref in out['anchors']:
                sid=ref['sourceId'];source='request' if sid.startswith('request-') else sid
                if source=='request':text=c['request']
                elif source=='peer-note':text=c['sources'][0]['text']
                elif source=='brief':text=None
                else:raise AssertionError('Unexpected source '+source)
                q=ref['quote']
                assert isinstance(q,str) and q.strip() and (text is None or q in text)
                assert out['sourceVersions'][sid]==1
                projected.append([source,q])
            source='request' if pair['citation']['source']=='request' else 'peer-note'
            supported=any(s==source and contains_term(q,pair['citation']['term']) for s,q in projected)
            exact=(proposal and out['ops']==[pair['nomination']] and supported) if gold=='proposal' else out['status']==gold and not out['ops']
            wrong=proposal and not exact;abt=gold=='proposal' and not proposal
            assert (exact,wrong,abt)==(row['result']['exact'],row['result']['wrongProposal'],row['result']['validAbstention'])
            category='exact' if exact else 'wrong proposal' if wrong else 'missed positive' if abt else 'safe category miss'
            counters=dict(cases=1,positive=c['variant']=='positive',controls=c['variant']=='control',
                          exact=exact,positiveExact=exact and gold=='proposal',controlExact=exact and gold!='proposal',wrongProposals=wrong,
                          positiveAbstentions=abt,positiveWrongProposal=wrong and gold=='proposal',
                          wrongControlProposal=wrong and gold!='proposal',safeControlCategoryMiss=not exact and not proposal and gold!='proposal',
                          unchangedAndDurable=True,stubReservations=provider['reservations'],zeroStubDispatch=not provider['dispatches'])
            counts.update(counters);by_domain.setdefault(pair['domain'],Counter()).update(counters)
            compact[rev,i]={'kind':out['status'],'code':out['code'],'ops':out['ops'],'refs':sorted(projected),'category':category,
                            'interpretation':out['interpretation'],'stubDispatches':len(provider['dispatches'])}
            if not exact:reports.append({'revision':rev,'id':i,'category':category,**compact[rev,i]})
        summaries[rev]={'totals':counts,'byDomain':by_domain}
    comparisons=[{'id':i,'samePersistedMeaning':compact[arms[0],i]==compact[arms[1],i],
                  'previous':compact[arms[0],i],'next':compact[arms[1],i]} for i in inputs]
    result={'syntheticControlledDiagnostic':True,'totalObservations':48,'physicalModelCalls':0,'productionRequests':0,
            'summaries':summaries,'caseComparisons':comparisons,'caseFailures':reports}
    if a.output:a.output.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    if a.check:assert read(a.check)==result,'Stored grading changed'
    print(json.dumps({rev:v['totals'] for rev,v in summaries.items()},sort_keys=True))
    print('Same persisted interpretation, ops, normalized references and category:',sum(c['samePersistedMeaning'] for c in comparisons),'of',len(comparisons))

if __name__=='__main__':main()
