"""Check diagnostic categories on constructed examples before opening a measured ledger."""
import json
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys

spec = spec_from_file_location('miss_descriptions', Path(__file__).with_name('valid-misses.py'))
d = module_from_spec(spec)
spec.loader.exec_module(d)
rubric = d.load_module(Path(sys.argv[1]))
source = 'The new price is $32.80.'
case = {'id':'constructed', 'request':'Use the decision to change the ticket price.',
        'sources':[{'id':'decision','text':source}, {'id':'archive','text':source}]}
gold = {'op':{'op':'set','target':'priceCents','value':3280},
        'evidence':{'sourceId':'decision','terms':['$32.80']}}
body = {'messages':[{'content':json.dumps({'passages':{'P1':['decision',1,source],
              'P2':['archive',1,source], 'P3':['decision',1,'The new price']}})}]}
examples = [
 ({'edits':[['priceCents',3280,'P1']]}, 'matching target, value, authoritative source and literal'),
 ({'edits':[['price','$32.80','P2']]}, 'matching target and value; authoritative source absent'),
 ({'edits':[['priceCents','3280','P3']]}, 'matching target and value; authoritative quote lacks the required literal'),
 ({'edits':[['priceCents',3280]]}, 'matching target and value; no evidence cited'),
 ({'edits':[['priceCents',3280,['P1','P0']]]}, 'matching target and value; extra or unresolved evidence reference'),
 ({'edits':[['priceCents',3280,'P1'],['title','Change','P1']]}, 'matching grounded edit mixed with extra output'),
 ({'edits':[['priceCents',32801,'P1']]}, 'target named; expected value missing, different or unresolved'),
 ({'edits':[['expenseCents',3280,'P1']]}, 'no edit with the expected target'),
 ({'ask':'How much?'}, 'model asked for clarification'),
 ({'outside':'Cannot change an invoice.'}, 'model declined request'),
]
for answer, expected in examples:
    call = {'id':1, 'bodyHash':'fixture','body':body,'raw':{'choices':[{'message':{'content':json.dumps(answer)}}]}}
    assert d.inspect_native(call,case,gold,rubric)['classification'] == expected
print(f'{len(examples)} constructed diagnostic checks passed.')
