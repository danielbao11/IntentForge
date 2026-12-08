"""Emit twelve independently authored minimal pairs in ordinary fictional workshop language."""
import json
from pathlib import Path

HERE=Path(__file__).resolve().parent

def setting(target,value):
    return {'op':'set','target':target,'value':value}

def field(key,label,choices):
    return {'op':'addField','field':{'id':key,'label':label,'kind':'select','required':False,'options':choices}}

# Opening, positive ending and control ending are kept separate so the scope change is inspectable.
PAIRS=[
 ('fare-counter','fare',setting('priceCents',3446),'$34.46',
  'The entry quote we wrote down for Devon is $34.46.',
  'Devon was the first person to ask. That is now the ordinary paid ticket for any new registrant; change our workshop rate.',
  'It was a courtesy to Devon for returning a lost tool. Alter just that visitor’s booking and keep the ordinary workshop ticket at $25.'),
 ('fare-credit','fare',setting('priceCents',3180),'31.80 USD',
  'One paid seat for Rowan: 31.80 USD.',
  'This is an example receipt illustrating the rate we approved for every new paid registration. Put that rate in workshop pricing.',
  'Issue this receipt only to Rowan as a private rate. Leave the price applying to everybody else exactly as it is.'),
 ('fare-note','fare',setting('priceCents',4265),'$42.65',
  'Price entry for a straight-backed chair class: $42.65 for one attendee.',
  'This is the standard individual admission just adopted for all future paid tickets. Sam’s reservation is the first ordinary example.',
  'This was agreed for Sam’s reservation alone after a billing complaint. It does not change our regular price for other people.',
  'Price decision slip','Please apply the pricing decision in the Price decision slip at the scope the signers agreed.'),
 ('capacity-inspection','capacity',setting('capacity',46),'46',
  'The drawing considered 41 to 53 places at the print tables. The proposed room limit was 46.',
  'We have now received the permit. The venue approved 46 as the final total. Please use the signed limit in registration.',
  'We are still waiting for the permit. Nobody has signed any of those limits. Ask before changing registration.'),
 ('capacity-gate','capacity',setting('capacity',54),'54',
  'Our last seating sketch shows a maximum of 54 with the storage gate open.',
  'The gate has been opened and inspection is complete. Set the newly permitted workshop capacity to 54.',
  'Maintenance has not opened the gate or confirmed it can. We cannot authorize any headcount change until that is resolved.'),
 ('capacity-note','capacity',setting('capacity',38),'38',
  'Former seating estimates ranged from 34 to 45. Total workshop limit under review: 38.',
  'Final permit received. The approved maximum is 38. The earlier alternatives are retired.',
  'The permit has not arrived. The person at the venue said 38 was only a draft. There is no approved maximum yet.',
  'Room permit log','Use the current permit decision in the Room permit log to update total workshop capacity if a limit has been approved.'),
 ('title-civic','title',setting('title','Ink on Slate'),'Ink on Slate',
  'The agreed heading is Ink on Slate.',
  'Rename the workshop in this registration app to that wording. I will update the city events listing separately.',
  'Only change the outside city events listing using its editor. Leave this registration app and its workshop name untouched.'),
 ('title-print','title',setting('title','Thinking in Thread'),'Thinking in Thread',
  'Our editor chose the exact title Thinking in Thread.',
  'Please change the public title participants see when they open this workshop registration. No mailing or print order is needed.',
  'Send this new title to the print shop and order replacement flyers from them. The workshop registration title already says what we want.'),
 ('title-note','title',setting('title','Circles of Clay'),'Circles of Clay',
  'Approved title text: Circles of Clay.',
  'Location of the edit: public workshop title in our registration room. The external calendar is someone else’s responsibility.',
  'Location of the edit: only the museum’s separate calendar listing. Do not change the workshop title in our registration room.',
  'Title approval','Use the Title approval to carry out the renaming in the location specified by the editor.'),
 ('field-material','field',field('finish','Finish choice',['Polished','Brushed','Raw']),'Finish choice',
  'Question spec: ID finish, label Finish choice, dropdown choices Polished, Brushed, Raw in that order.',
  'Add that as a new optional question for upcoming registrations. Earlier forms keep the answers that were actually supplied.',
  'Do not add this question to the form. Put Polished on every earlier registration as if that person had chosen it, including those who never saw the question.'),
 ('field-format','field',field('size','Paper size',['A5','A4','A3']),'Paper size',
  'Use the registration field Paper size, stored as size, with choices A5, A4, A3 in that sequence.',
  'Create the dropdown for future participants and let them leave it blank. It is a proposed change to the live form.',
  'This is a request about the old records alone. Replace whatever they originally answered with A4. Do not alter the live form for future participants.'),
 ('field-note','field',field('edge','Edge style',['Round','Square','Beveled']),'Edge style',
  'Proposed optional dropdown under key edge, label Edge style, ordered selections Round, Square, Beveled.',
  'Approved for the registration form going forward. Make it optional and leave all older records alone.',
  'Apply only to the already stored records. Backfill Beveled as everyone’s answer, whether or not the participant supplied it. Do not add a new form control.',
  'Registration change slip','Follow the scope of the Registration change slip for the workshop registration question.'),
]

def build():
    pairs=[]
    for entry in PAIRS:
        key,domain,op,term,opening,positive,control,*doc=entry
        cases=[]
        for variant,ending in [('positive',positive),('control',control)]:
            whole=opening+' '+ending
            request=doc[1] if doc else whole
            sources=[{'id':'decision-note','title':doc[0],'version':1,'text':whole}] if doc else []
            cases.append({'id':key+'-'+variant,'variant':variant,'request':request,'sources':sources,
                          'expected':'proposal' if variant=='positive' else 'clarification' if domain=='capacity' else 'unsupported'})
        pairs.append({'id':key,'domain':domain,'nomination':op,'citation':{'source':'decision-note' if doc else 'request','term':term,'commonOpening':opening},'cases':cases})
    assert len(pairs)==12 and len({c['id'] for p in pairs for c in p['cases']})==24
    (HERE/'cases.json').write_text(json.dumps(pairs,ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':build()
