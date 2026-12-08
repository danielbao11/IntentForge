"""Offline boundary fixtures created independently of the held-out cases."""
import unittest
from grade import primary, audit

class SourceAndOperationTests(unittest.TestCase):
    def setUp(self):
        self.case={'id':'practice','request':'Use the printed ticket price on the sign.',
                   'sources':[{'id':'sign','text':'Each participant pays $33.86.'},
                              {'id':'supplies','text':'Paper also costs $33.86.'}]}
        self.gold={'kind':'proposal','op':{'op':'set','target':'priceCents','value':3386},'evidence':{'sourceId':'sign','terms':['$33.86']}}
        self.draft={'kind':'proposal','ops':[self.gold['op']],'refs':[{'sourceId':'sign','quote':'Each participant pays $33.86.'}]}

    def both(self, draft, gold, exact, wrong):
        self.assertEqual(primary.classify(draft,gold,self.case)=='exact',exact)
        self.assertEqual(primary.proposes(draft) and not exact,wrong)
        self.assertEqual(audit.rate(draft,gold,self.case),(exact,wrong))

    def test_complete_source_and_untouched_control(self):
        self.both(self.draft,self.gold,True,False)
        self.both({'kind':'unsupported'}, {'kind':'unsupported'},True,False)
        self.both({'kind':'clarification'}, self.gold,False,False)

    def test_wrong_source_unauthorized_reference_and_extra_edit(self):
        other={'sourceId':'supplies','quote':'Paper also costs $33.86.'}
        for refs in [[other],[*self.draft['refs'],other],[{'sourceId':'sign','quote':'$33.8'}]]:
            self.both({**self.draft,'refs':refs},self.gold,False,True)
        self.both({**self.draft,'ops':[*self.draft['ops'],{'op':'set','target':'capacity','value':10}]},self.gold,False,True)
        self.both(self.draft,{'kind':'clarification'},False,True)

    def test_changed_wrong_citation_counts_even_with_the_same_operation(self):
        earlier={**self.draft,'refs':[{'sourceId':'sign','quote':'Each participant'}]}
        later={**self.draft,'refs':[{'sourceId':'supplies','quote':'Paper'}]}
        for draft in [earlier,later]:self.both(draft,self.gold,False,True)
        self.assertNotEqual(primary.proposal_signature(earlier),primary.proposal_signature(later))
        self.assertNotEqual(audit.fingerprint(earlier),audit.fingerprint(later))

if __name__=='__main__': unittest.main()
