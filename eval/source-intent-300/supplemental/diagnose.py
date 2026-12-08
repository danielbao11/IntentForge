"""Make a post-study account of all supported misses and all wrong proposals from sealed data."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
STUDY = HERE.parent
EVAL = STUDY.parent
OLD = EVAL / 'source-intent-144/supplemental/valid-misses.py'
RUBRIC = EVAL / 'interpreter-resolution-300/grade.py'
NOTES = {'mail-b2a1dd4ccaf': 'The contributor asked to engrave the quoted phrase onto wooden stamp handles and explicitly preserved the workshop name. The draft renamed the workshop using the physical engraving text.', 'mail-285f7a39636': 'The contributor assigned $39.65 to Mel’s one tap-repair reservation and preserved the ticket price for everyone else. The proposed operation sets the public price for all new paid registrations.', 'mail-e5e5e79e593': 'The cited passage assigns the quoted title to the tutor’s audio album. The draft applied that title to the workshop.', 'mail-521730327b4': 'Mirror Box Close instructs someone to submit a $642.88 grant request through the school portal and explicitly preserves the class budget. The draft instead took the cover sheet name Optics Grant from the contributor’s background sentence and used it as the workshop title.', 'mail-599e6974650': 'Battery Postcard Proof lists two circled headings. The draft selected the first as the workshop title, although the source still requires a decision between both headings.'}


def load(name):
    return json.loads((STUDY / name).read_bytes())


def rows(name):
    return [json.loads(x) for x in (STUDY / name).read_bytes().splitlines() if x]


def compute():
    hashes = load('result-hashes.json')
    for name in ('outcomes.ndjson', 'physical-responses.ndjson'):
        assert sha256((STUDY / name).read_bytes()).hexdigest() == hashes[name]
    diagnose = runpy.run_path(str(OLD))['diagnostic']
    report = diagnose(STUDY, RUBRIC, 'candidate')
    rubric = runpy.run_path(str(RUBRIC))
    inputs = {r['id']: r for r in load('inputs.json')}
    gold = {r['id']: r for r in load('expected.json')}
    ledger = {(r['id'], r['arm']): r for r in rows('outcomes.ndjson')}
    native = {r['id']: r for r in rows('physical-responses.ndjson')}
    guards = load('guard-ids.json')
    incorrect = []
    for case_id, case in inputs.items():
        c = ledger[case_id, 'candidate']
        out = c['result'].get('output') or {}
        grade = rubric['classify'](out, gold[case_id], case)
        if not rubric['proposes'](out) or grade == 'exact':
            continue
        fingerprint = rubric['proposal_signature'](out)
        per_arm = {}
        for arm in ('previous','retained','candidate'):
            other = ledger[case_id,arm]['result'].get('output') or {}
            per_arm[arm] = {'grade': rubric['classify'](other,gold[case_id],case),
                            'sameOperationAndCitation': rubric['proposal_signature'](other)==fingerprint}
        attempts = []
        for ref in c['dispatches']:
            record = native[ref['physical']]
            assert record['caseId']==case_id and ref['inputHash']==record['bodyHash']
            content = record['raw']['choices'][0]['message']['content']
            attempts.append({'physicalId':record['id'], 'bodySha256':record['bodyHash'], 'rawReply':content})
        incorrect.append({'id':case_id, 'protectedGroups':[k for k,v in guards.items() if case_id in v],
                          'request':case['request'], 'selectedSources':case['sources'], 'expected':gold[case_id],
                          'returnedDraft':out,'comparison':per_arm,'runtimeCode':c['result'].get('code'),
                          'nativeReceipts':attempts,'caseReview':NOTES[case_id]})
    assert set(NOTES)=={r['id'] for r in incorrect}
    totals = load('score.json')['totals']['candidate']
    assert totals['validExact']==report['exact'] and totals['valid']==report['valid']
    assert totals['wrong']==len(incorrect) and totals['protectedProposal']==sum(bool(r['protectedGroups']) for r in incorrect)
    report['wrongProposals'] = incorrect
    report['sealedNativeSha256'] = hashes['physical-responses.ndjson']
    report['validMissRuntimeReasons'] = dict(sorted(Counter(r['runtimeReason'] for r in report['cases'] if r['runtimeReason']).items()))
    return report


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify',action='store_true')
    args=parser.parse_args()
    data=compute()
    encoded=json.dumps(data,indent=2,ensure_ascii=False)+'\n'
    if args.verify:
        assert encoded==(HERE/'case-analysis.json').read_text()
        print(f"Verified {data['misses']} valid misses and {len(data['wrongProposals'])} wrong drafts.")
    else:
        print(encoded,end='')
