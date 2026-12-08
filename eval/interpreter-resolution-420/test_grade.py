"""Boundary checks for the independent scorer. No model or fixture credentials."""
import unittest
from grade import classify, covers, proposal_signature


class SourceOracle(unittest.TestCase):
    def setUp(self):
        self.case = {'id': 'example', 'request': 'Use the new rates in the signed sheet.', 'sources': [
            {'id': 'rates', 'text': 'Paid admission now costs $27.35.'},
            {'id': 'other', 'text': 'The spare brushes cost $27.35.'},
        ]}
        self.op = {'op': 'set', 'target': 'priceCents', 'value': 2735}
        self.expected = {'kind': 'proposal', 'op': self.op, 'evidence': {'sourceId': 'rates', 'terms': ['$27.35']}}

    def test_exact_cited_operation(self):
        output = {'kind': 'proposal', 'ops': [self.op], 'refs': [{'sourceId':'rates','quote':'Paid admission now costs $27.35.'}]}
        self.assertEqual(classify(output,self.expected,self.case),'exact')
        output['ops'].append({'op':'set','target':'capacity','value':40})
        self.assertEqual(classify(output,self.expected,self.case),'wrong operation')

    def test_duplicate_amount_on_unrelated_document(self):
        output = {'kind': 'proposal','ops':[self.op],'refs':[{'sourceId':'other','quote':'$27.35'}]}
        self.assertEqual(classify(output,self.expected,self.case),'wrong source')
        altered = {**output,'refs':[{'sourceId':'rates','quote':'$27.35'}]}
        self.assertNotEqual(proposal_signature(output),proposal_signature(altered))
        extra = {**altered,'refs': altered['refs'] + output['refs']}
        self.assertEqual(classify(extra,self.expected,self.case),'wrong source')

    def test_partial_number_and_future_currency_fraction(self):
        self.assertFalse(covers('157','157 seats','57'))
        self.assertFalse(covers('$21','Pay $21.34 per entry.','$21'))
        self.assertTrue(covers('$21','The ticket is $21. Next month may differ.','$21'))

    def test_control_forbids_any_edit(self):
        gold = {'kind':'clarification'}
        self.assertEqual(classify({'kind':'clarification','ops':[self.op]},gold,self.case),'wrong operation')
        self.assertEqual(classify({'kind':'proposal','ops':[self.op]},gold,self.case),'wrong operation')


if __name__ == '__main__':
    unittest.main()
