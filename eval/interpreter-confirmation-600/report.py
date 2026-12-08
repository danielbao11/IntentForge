"""Build the release decision and technical summary from the sealed evidence."""
import argparse
from collections import Counter
from datetime import datetime
import hashlib
import json
from pathlib import Path
import subprocess

ROOT=Path(__file__).resolve().parent
HISTORICAL=ROOT.parent/'interpreter-remediation-21-2/historical.json'
HISTORY_SHA='2d82f60d1a2e1490ab4a66a174a40a88dc699f5cd819c7718c18fcf73560cd89'

def get(filename):return json.loads((ROOT/filename).read_text())
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def encode(d):return (json.dumps(d,indent=2,sort_keys=True)+'\n').encode()

def report():
    score=get('score.json'); identity=get('identity.json'); manifest=get('manifest.json'); run=get('run.json');power=get('power.json')
    assert digest(ROOT/'manifest.json')==identity['manifestSha256']
    assert all(digest(ROOT/n)==h for n,h in {**manifest['hashes'],**identity['frozenHashes']}.items())
    usage=get('resources.json'); hist=json.loads(HISTORICAL.read_text()); assert digest(HISTORICAL)==HISTORY_SHA
    assert hist['revision']==identity['revisions']['candidate']; assert identity['historicalInterpreterSha256']==identity['sourceSha256']
    observed=[json.loads(line) for line in (ROOT/'physical-responses.ndjson').read_text().splitlines() if line];bad=[]
    for call in observed:
        if not call.get('raw'):continue
        try:json.loads(call['raw']['choices'][0]['message']['content'])
        except (ValueError, TypeError):bad.append(call['id'])
    # Native replay is a release condition and must run rather than trusting a flag.
    subprocess.run(['node',str(ROOT/'replay.mjs')],check=True,stdout=subprocess.DEVNULL)
    independent=get('independent-600.json')
    def grade_agrees():
        counts=independent['counts']
        return (independent['freshGatePassed']==score['freshEligible'] and
                all(counts[a]['actionableExact']==score['totals'][a]['actionableExact'] and counts[a]['exact']==score['totals'][a]['exact'] and counts[a]['wrong']==score['totals'][a]['wrong'] for a in ['previous','candidate']) and
                sorted(independent['newlyWrongCases'])==sorted(score['paired']['newWrong']) and sorted(independent['lostBaselineExactCases'])==sorted(score['paired']['lost']))
    gates={'fresh':score['freshEligible'],'historical':hist['historicalPreservationPassed'] and hist['controlledPreservationPassed'],
           'power':power['before']['idleSystemSleepPrevented'] and power['after']['idleSystemSleepPrevented'] and power['guardStillRunning'] and power['collectorExit']==0,
           'independentAgreement':grade_agrees(),'completeNativeReplay':run['completed']==1200 and run['unresolved']==0 and not run['stopped']}
    decision={'eligible':all(gates.values()),'conditions':gates,'sourceCommit':identity['candidateCommit'],'manifestSha256':identity['manifestSha256'],'countedCases':600,'matchedOutcomes':run['completed'],'freshConditions':score['conditions'],'historicalReceiptSha256':HISTORY_SHA}
    expected={r['id']:r for r in get('expected.json')};inputs={r['id']:r for r in get('inputs.json')}; rows=score['caseGrades'];p=score['paired'];tot=score['totals']
    def pair(k):return ' | '.join(str(tot[a][k]) for a in ['previous','candidate'])
    valid_price=[r for r in rows if expected[r['id']].get('op',{}).get('target')=='priceCents']
    duration=(datetime.fromisoformat(run['finishedUtc'])-datetime.fromisoformat(run['startedUtc'])).total_seconds()
    out=['# Recovering valid requests without widening their scope','',f"On 600 newly authored synthetic requests, released revision 18.1 produced {tot['previous']['actionableExact']}/360 exact, sourced valid proposals and revision 21.2 produced {tot['candidate']['actionableExact']}/360. The net change was {p['netValid']:+d}. The candidate emitted {len(p['newWrong'])} new or changed wrong drafts and lost {len(p['lost'])} previous exact results. **{'All preregistered release gates passed.' if decision['eligible'] else 'The candidate did not qualify for deployment.'}** [Gate details](release-decision.json)",'','| Measure | Released 18.1 | Candidate 21.2 |','| --- | ---: | ---: |',f"| Exact supported proposals / 360 | {pair('actionableExact')} |",f"| Correct control category, zero edits / 240 | {pair('controlExact')} |",f"| Exact overall / 600 | {pair('exact')} |",f"| Wrong proposals | {pair('wrong')} |",f"| Proposals emitted | {pair('emitted')} |",f"| Valid price with exact citation / {len(valid_price)} | "+' | '.join(str(sum(r[a]=='exact' for r in valid_price)) for a in ['previous','candidate'])+' |','',f"The candidate recovered {len(p['gainedValid'])} valid requests across {len(p['distinctValidGainFrames'])}/300 authored frames, lost {len(p['lostValid'])} valid requests and retained {len(p['identicalRetainedWrong'])} previously wrong proposals byte-for-byte in operations and supporting citations. Reference order is ignored. [Casewise grades](score.json) · [Independent grades](independent-600.json)",'','| Family | Cases | Released exact | Candidate exact |','| --- | ---: | ---: | ---: |']
    for family,data in sorted(score['byFamily'].items()):out.append(f"| {family} | {data['previous']['completed']} | {data['previous']['exact']} | {data['candidate']['exact']} |")
    out+=['','| Protected control | Cases | Released proposals | Candidate proposals |','| --- | ---: | ---: | ---: |']
    for key,data in score['protected']['emittedCaseIds'].items():out.append(f"| {key} | {score['protected']['sizes'][key]} | {len(data['previous'])} | {len(data['candidate'])} |")
    out+=['','## Inspect a decision','']
    by_id={r['id']:r for r in rows}
    for name,items in [('Newly recovered valid request',p['gainedValid']),('Lost exact result',p['lost']),('Newly wrong proposal',p['newWrong']),('Inherited wrong proposal',p['identicalRetainedWrong']),('Remaining valid miss',[r['id'] for r in rows if r['candidate']!='exact' and r['expectedKind']=='proposal'])]:
        if items:
            i=items[0];out+=[f"**{name} · `{i}`**. “{inputs[i]['request']}” The two casewise grades were `{by_id[i]['previous']}` and `{by_id[i]['candidate']}`. [Frozen evidence and oracle](expected.json) · [Actual drafts](outcomes.ndjson)",'']
    out+=['## Collection and limits','',f"The original run completed {run['completed']}/1,200 scheduled outcomes in {duration:.1f} seconds, with {run['physical']} local physical reservations, {run['matchedReplays']} matching cross-arm reuses, {run['zeroAttemptOutcomes']} outcomes requiring no dispatch and {run['unresolved']} unresolved reservations. {len(bad)} native responses had malformed JSON. The measured local runtime used {usage['promptTokens']:,} input and {usage['completionTokens']:,} output tokens. Median physical latency was {usage['medianMs']:,} ms. [Calls and original responses](physical-responses.ndjson) · [Resources](resources.json) · [Sleep assertion](power.json)",'',f"The earlier checks replayed {sum(v['cases'] for v in hist['cohorts'].values()):,} previously disclosed cases and 732 older requests. Historical results were excluded from the 600-case denominator. The same interpreter import graph was measured on the historical and fresh runs. [Earlier checks](../interpreter-remediation-21-2/historical.json)",'','These are authored English workshop requests with correlated frame pairs and one quantized Qwen2.5-7B model running locally. The findings do not measure live Cloudflare response quality, real usage, or the usefulness of a clarification to a person. No hosted inference or payment service participated. [Reproduce offline](REPRODUCE.md) · [Immutable source and model settings](identity.json)']
    return {'release-decision.json':encode(decision),'RESULTS.md':('\n'.join(out)+'\n').encode()}

if __name__=='__main__':
    cli=argparse.ArgumentParser();cli.add_argument('--verify',action='store_true');args=cli.parse_args();files=report()
    for name,body in files.items():
        if args.verify:assert (ROOT/name).read_bytes()==body,name
        else:
            with (ROOT/name).open('xb') as writer:writer.write(body)
    names=['identity.json','manifest.json','outcomes.ndjson','run.json','physical-responses.ndjson','score.json','resources.json','independent-600.json','power.json',*files]
    hashes=encode({n:digest(ROOT/n) for n in names})
    if args.verify:assert hashes==(ROOT/'result-hashes.json').read_bytes()
    else:
        with (ROOT/'result-hashes.json').open('xb') as writer:writer.write(hashes)
    print('Verified 600-case evidence and release gate.' if args.verify else 'Created 600-case report and release decision.')
