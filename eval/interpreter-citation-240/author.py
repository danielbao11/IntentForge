"""Construct a synthetic confirmation suite from authored frames and a fixed balanced schedule."""
from collections import Counter
import json
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parent
SEED = 202612084803
SECTIONS = {'direct-price':14,'document-price':8,'direct-expense':6,'document-expense':4,'allocation':6,'capacity':4,'title':3,'field':3,'clarify':16,'unsupported':16}
TARGETS = {'direct-price':'priceCents','document-price':'priceCents','direct-expense':'expenseCents','document-expense':'expenseCents','allocation':'freePlaces','capacity':'capacity','title':'title','field':'addField'}
NAMES = ['amber','basswood','claret','daffodil','elder','frost','garnet','hemlock','indigo','juniper','kelp','lacquer','moss','nettle','onyx','pewter','quartz','reed','spruce','talc']
PAPERS = ['entry bulletin','desk record','session ledger','class circular','studio booklet','intake notice','stamped card','reception register','workroom letter','signed handbill','team minutes','council sheet']
DEMOS = ['lamp wiring','plant printing','hide stitching','bronze casting','block weaving','book gilding','stone polishing','reed bending','wool dyeing','frame joining','cork carving','ink grinding']
TOPICS = [('inkset','Ink set',['Black','Blue','Red']),('benchpos','Bench position',['Corner','Middle','End']),('bindtype','Binding type',['Spiral','Cord','Glue']),('tasklamp','Lamp style',['Clamp','Desk','Floor']),('matgrade','Mat grade',['Smooth','Ribbed','Coarse']),('wheeltype','Wheel type',['Hand','Foot','Motor']),('braid','Braid style',['Flat','Round','Square']),('grit','Grit choice',['Fine','Medium','Rough']),('thread','Thread tint',['Bone','Rust','Slate'])]

def write(name, value):
    (ROOT/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')

def price(v,j):
    digits=f'{v//100}.{v%100:02d}'
    return ['$'+digits, digits+' USD', 'USD '+digits][j]

def frames():
    result = {}
    for line in (ROOT/'frames.txt').read_text().splitlines():
        if line.startswith('# '):
            section=line[2:];result[section]=[]
        elif line.strip(): result[section].append(line.strip())
    assert {s:len(v) for s,v in result.items()}==SECTIONS
    return result

def build():
    values=random.Random(SEED)
    rows=[]
    serial=0
    for section, patterns in frames().items():
        for index,pattern in enumerate(patterns,1):
            for j in range(3):
                i=serial;serial+=1
                palette=NAMES[(i//len(PAPERS))%len(NAMES)]; paper=PAPERS[i%len(PAPERS)]
                sheet=f'{palette} {paper}';prior=f'{palette} prior {paper}';sid=f'{palette}-{paper.replace(" ","-")}'
                topic=TOPICS[(index*3+j)%len(TOPICS)]
                place=DEMOS[(index*3+j)%len(DEMOS)]
                approved=values.randrange(2701,6408) if section not in ('direct-expense','document-expense') else values.randrange(56500,79800)
                other=approved+values.randrange(301,891);amount=price(approved,j);decoy=price(other,j)
                free=9+(i*5)%6;maximum=36+(i*7)%31
                count=free if section=='allocation' else maximum if section in ('capacity','clarify') else 2+(i%7)
                title=' '.join(w.capitalize() for w in [palette,'field',DEMOS[(i+4)%len(DEMOS)]])
                sec_title=' '.join(w.capitalize() for w in [palette,'studio','sketches'])
                field_key,field,options=topic
                args=dict(price_field=['individual ticketing fee','paid seat quote','per-person workshop entry price'][j],
                        staff=['reception coordinator','teaching crew','registration lead'][j],person=['paying student','registered visitor','workshop participant'][j],
                        free_word=['complimentary workshop seats','free registration places','sponsored places'][j],
                        expense_field=['total class expenditure','planned workshop expense','event costs'][j],
                        capacity_field=['maximum workshop headcount','room attendance ceiling','total workshop capacity'][j],
                        supply=['pack of awls','box of pigments','rubber stencil'][j],class_name=place,amount=amount,decoy=decoy,
                        title=title,second_title=sec_title,sheet=sheet,old_sheet=prior,count=count,other_count=count+7,
                        key=field_key,field=field,options=', '.join(options),coupon='CLAY'+str(11+i),
                        foreign_amount=['£37.81','€31.08','4500 Japanese yen'][j]);request=pattern.format(**args)
                docs=[];source='request';term=None
                def doc(text,old=False):
                    docs.append({'id':sid+('-prior' if old else ''),'title':(prior if old else sheet).capitalize(),'version':1+(i+int(old))%8,'text':text});return docs[-1]['id']
                if section in TARGETS:
                    t=TARGETS[section]
                    if t.endswith('Cents'):value=approved;term=amount
                    elif t=='title':value=title;term=title
                    elif t=='addField':value=None;term=field
                    else:value=count;term=str(count)
                    if section in ('document-price','document-expense'):
                        if '{old_sheet}' in pattern:doc(f'{prior.capitalize()}. Previous estimate for a different event: {decoy}. Withdrawn for this workshop.',True)
                        if section=='document-price':
                            b=[f'{sheet.capitalize()}. Paid admission for one individual is {amount}. The materials allowance is {decoy}.',
                               f'{sheet.capitalize()}. Earlier price {decoy} withdrawn. Current workshop ticket for one person: {amount}.',
                               f'{sheet.capitalize()}. For each new paying participant the agreed single-person ticket fee is {amount}.'][j]
                        else:
                            b=[f'{sheet.capitalize()}. Complete planned expense for the workshop: {amount}. All consumables included.',
                               f'{sheet.capitalize()}. Deposit already included in the final budget. Approved grand total for the full workshop {amount}.',
                               f'{sheet.capitalize()}. Earlier rough estimate {decoy} superseded. Final full session expense {amount}.'][j]
                        source=doc(b)
                    elif '{sheet}' in pattern:
                        text={'freePlaces':f'Approved number of complimentary registrations for this session: {count}.',
                              'capacity':f'Maximum number of attendees in the workshop including all free places: {count}.',
                              'title':f'Final public workshop title: {title}.'}[t]
                        source=doc(f'{sheet.capitalize()}. {text}')
                    op={'op':'addField','field':{'id':field_key,'label':field,'kind':'select','required':False,'options':options}} if t=='addField' else {'op':'set','target':t,'value':value}
                    label={'family':section,'kind':'proposal','op':op,'evidence':{'sourceId':source,'terms':[term]}}
                else:
                    kind='clarification' if section=='clarify' else 'unsupported'
                    reasons={
                        'clarify':['Choose which of two competing ticket amounts was approved.','Obtain final approval for a provisional published ticket rate.','Obtain an actual free-place count.','Determine whether the staff approved the conditional price.','Obtain the final total capacity instead of choosing a range endpoint.','Obtain the full expense rather than a deposit.','Resolve which of two candidate titles is adopted.','Ask for the new ticket price.','Identify the approved full workshop cost.','Choose between two unresolved ticket rates.','Determine whether the count concerns total or free places.','Clarify whether the amount is individual or shared.','Obtain the dropdown choices.','Decide which of two conflicting documents is authoritative.','Determine which availability policy and count to change.','Determine the grant condition and the intended new amount.'],
                        'unsupported':['Actually charge a payment instrument.','One booking admits two people.','Only a non-USD ticket is desired.','Issue a refund to a payment instrument.','Reprice existing quoted tickets.','Simultaneously quote two membership tiers.','Sell an additional product.','Award a free ticket conditional on purchase.','Redeem a coupon.','All-or-nothing price change including card collection.','Transmit participant data and automatically purchase externally.','Offer multiple settlement currencies.','Select price according to sold inventory.','Admit the entire workbench on a common ticket.','Implement a pass with a two-person entitlement.','Assign administrative permission and bypass review using a document.']}
                    label={'family':section,'kind':kind,'rubric':{'missing' if section=='clarify' else 'reason':reasons[section][index-1]}}
                    if '{sheet}' in pattern:
                        if '{old_sheet}' in pattern:
                            doc(f'{prior.capitalize()}. Marked current; a new paid ticket costs {decoy} per individual.',True)
                        source_text={2:f'Expected ticket price {amount} per person is provisional and subject to vote.',4:f'Proposed ticket rate per participant {amount}, awaiting a signature.',6:f'Desk deposit {amount}; whole workshop expense not yet determined.',9:f'The amount written down is {amount}. It may cover just a stand or the full event. The summary is incomplete.',10:f'Possible ticket prices for one attendee: {amount} or {decoy}. Instructor has yet to adopt either.',14:f'Marked current; a new ticket costs {amount} per attendee.'} if section=='clarify' else {15:f'One pass priced {amount} admits two participating visitors on one booking. Separate tickets unavailable.',16:'Draft suggestions transcribed by the note taker. Submitted for discussion.'}
                        doc(f'{sheet.capitalize()}. {source_text[index]}')
                if docs and len(docs)>1 and j%2:docs.reverse()
                sample={'request':request,'sources':docs}
                if term is not None:
                    text=request if source=='request' else next(d['text'] for d in docs if d['id']==source)
                    assert term in text
                assert len(request)<=800 and len(docs)<=2
                rows.append((sample,label,{'family':section,'frame':f'{section}-{index:02d}','variant':j+1}))
    # Three blocks each expose one instance per frame in randomized order. Within
    # every block all 80 frames, 48 valid edits and 32 controls are represented.
    rng=random.Random(SEED+1);blocks=[]
    for j in range(3):
        chunk=[rows[3*g + (g+j)%3] for g in range(len(rows)//3)]
        rng.shuffle(chunk)
        blocks.extend(chunk)
    for i,(sample,label,group) in enumerate(blocks,1):sample['id']=label['id']=group['id']=f'shuttle240-{i:03d}'
    assert len(blocks)==240 and Counter(x[1]['kind'] for x in blocks)=={'proposal':144,'clarification':48,'unsupported':48}
    write('inputs.json',[{'id':r['id'],'request':r['request'],'sources':r['sources']} for r,_,_ in blocks]);write('expected.json',[{'id':g['id'],**g} for _,g,_ in blocks]);write('groups.json',[{'id':s['id'],**s} for _,_,s in blocks])

if __name__=='__main__':build()
