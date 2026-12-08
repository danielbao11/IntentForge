"""Synthetic protocol self-tests. These construct fictitious outcomes in a temporary folder."""
import copy
import json
from pathlib import Path
import tempfile
import unittest
from independent import grade, rate

ROOT=Path(__file__).resolve().parent
class Protocol(unittest.TestCase):
    def test_bound_literal_and_ref(self):
        row={'id':'unit','request':'Please use USD 71.20. The old figure of USD 71.201 was a typo.','sources':[]}
        g={'kind':'proposal','op':{'op':'set','target':'priceCents','value':7120},'evidence':{'sourceId':'request','terms':['USD 71.20']}}
        out={'kind':'proposal','ops':[g['op']],'refs':[{'sourceId':'request-unit','quote':'USD 71.20.'}]}
        self.assertEqual(rate(out,g,row),(True,False))
        clipped=copy.deepcopy(out);clipped['refs'][0]['quote']='figure of USD 71.20'
        self.assertEqual(rate(clipped,g,row),(False,True))
        misattributed=copy.deepcopy(out);misattributed['refs'][0]['sourceId']='brief'
        self.assertEqual(rate(misattributed,g,row),(False,True))
        typed=copy.deepcopy(out);typed['ops'][0]['value']=7120.0
        self.assertEqual(rate(typed,g,row),(False,True))
    def test_promotion_and_rejection(self):
        gold=json.loads((ROOT/'expected.json').read_bytes());groups={g['id']:g for g in json.loads((ROOT/'groups.json').read_bytes())}
        rows=[]; scenes=set(); improved=set()
        for e in gold:
            if e['kind']=='proposal':
                src=e['evidence']['sourceId'];ref={'sourceId':'request-'+e['id'] if src=='request' else src,'quote':e['evidence']['terms'][0]}
                correct={'kind':'proposal','ops':[e['op']],'refs':[ref]}
            else:correct={'kind':e['kind']}
            sc=groups[e['id']]['scenario']
            if e['kind']=='proposal' and sc not in scenes and len(scenes)<5:
                scenes.add(sc);improved.add(e['id'])
            for role in ('previous','retained','candidate'):
                response={'kind':'clarification'} if role in ('previous','retained') and e['id'] in improved else copy.deepcopy(correct)
                rows.append({'id':e['id'],'arm':role,'result':{'output':response}})
        arms={k:k for k in ('previous','retained','candidate')}
        with tempfile.TemporaryDirectory() as t:
            path=Path(t)/'protocol-test.ndjson'
            def score(entries):
                path.write_text(''.join(json.dumps(r)+'\n' for r in entries));return grade(ROOT,path,arms)
            pristine=score(rows)
            self.assertTrue(pristine['freshGatePassed'])
            self.assertEqual(pristine['completedObservations'],900)
            with self.assertRaises(AssertionError):score(rows[1:])
            with self.assertRaises(AssertionError):score(rows+[rows[0]])
            equal=[]
            for i in range(0,len(rows),3):
                triple=copy.deepcopy(rows[i:i+3]);triple[1]['result']=copy.deepcopy(triple[2]['result']);equal+=triple
            self.assertFalse(score(equal)['freshGatePassed'], 'Even when production improves, the retained 23.1 arm must also improve.')
            unsupported=next(e['id'] for e in gold if e['kind']=='unsupported')
            c=next(r for r in rows if r['id']==unsupported and r['arm']=='candidate')
            c['result']['output']={'kind':'proposal','ops':[],'refs':[]}
            trial=score(rows)
            self.assertFalse(trial['freshGatePassed'])
            self.assertEqual(trial['protectedCandidateDrafts'],[unsupported])
            self.assertEqual(trial['comparisons']['retained']['newlyWrongCases'],[unsupported])
            self.assertEqual(trial['comparisons']['previous']['lostBaselineExactCases'],[unsupported])
if __name__=='__main__':unittest.main()
