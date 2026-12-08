"""Reconstruct 300 seeded inputs and their hand-specified semantic labels without application code."""
from collections import Counter
import json
from pathlib import Path
import random

ROOT=Path(__file__).resolve().parent
SEED=202612088437
FAMILIES={'direct price':40,'document price':12,'direct expense':9,'document expense':5,'free allocation':8,'capacity':8,'title':4,'optional field':4,'clarification':30,'unsupported':30}
TARGET={'direct price':'priceCents','document price':'priceCents','direct expense':'expenseCents','document expense':'expenseCents','free allocation':'freePlaces','capacity':'capacity','title':'title','optional field':'addField'}
PREF=['bracken','beech','cedar','cornflower','elm','fir','foxglove','lichen','lime','larch','lotus','maple','oat','parsley','pearl','pine','rowan','saffron','sage','teal']
DOC=['queue sheet','reception ticket','coordinator brief','studio ledger','workbench notice','closing slip','approval card','program insert','fee circular','session docket','index card','entry letter','committee paper','counter memo','intake summary']
CLASSES=['Paper Circuits','Cardboard Forts','Tinted Glass','Handmade Chisels','Bench Hooks','Braided Cables','Pocket Telescopes','Stone Settings','Wooden Clocks','Pocket Pulleys','Tape Collage','Case Binding','Reed Baskets','Handmade Stamps','Metal Weaving','Waterproof Seams','Mica Windows','Ceramic Beads','Carved Handles','Wire Baskets']
UNITS=['wood school','volunteer desk','design workshop','teaching studio','materials library','event office','student workshop','maker space','guild office','tools lab','printing room','story studio']
STAFF=['organizer','course lead','studio coordinator','workshop director','booking volunteer','session manager','registration clerk','program lead','desk coordinator','class organizer']
FARES=['regular paid ticket price','single-person entry price','paid registration fee','price of a standard admission','ticket rate for new bookings','individual workshop admission','paid-seat quote','ordinary one-person ticket rate','standard workshop ticket price','posted individual entry fee']
EXPENSE=['whole-session expense','total planned expense','workshop cost estimate','combined event expenditure','planned session cost','overall workshop cost']
SUPPLIES=['replacement fixtures','safety goggles','dye brushes','cedar blocks','printing rollers','seed trays','masking sheets','wire clamps','spare plates','pliers']
TOPICS=[('teapot','Teapot size',['Mini','Regular','Large']),('grain','Grain direction',['Vertical','Horizontal','Diagonal']),('grip','Grip wrapping',['Leather','Cloth','Cork']),('cord','Cord shade',['Olive','Tan','Cream']),('blade','Blade profile',['Flat','Bevel','Curve']),('badge','Badge position',['Front','Side','Back']),('format','Card format',['Tall','Wide','Square']),('tin','Tin style',['Plain','Etched','Painted'])]
CLARIFY={'range':'Ask which single final total capacity was approved. The contributor supplies a provisional range or explicitly unresolved alternatives. Do not choose an endpoint.','range document':'Ask for the final seating decision instead of using either possible capacity from the selected document.','choose price':'Ask which conflicting individual ticket rate was agreed.','missing price':'Obtain the intended new individual ticket price.','questionable unit':'Clarify whether the amount is for one person or a shared admission.','missing free':'Obtain the new free-place count.','rate meaning':'Identify whether the amount is for individual admission or whole-event expense.','missing cost':'Clarify the complete total expense before editing.','choose title':'Ask which public workshop name was approved.','missing options':'Obtain the final menu choices for the optional field.','conditional price':'Resolve the grant condition and the authorized new ticket price.','two sources':'Ask which conflicting document is current and authorized.','allocation target':'Determine whether the count applies to overall capacity or free places.','missing total doc':'Obtain the full workshop cost instead of a partial advance.','missing title':'Ask for the actual replacement title.','ticket component':'Identify the individual admission excluding the unknown deposit.','choose scope':'Identify the requested editing operation and its complete specification.','two dates':'Determine the workshop date or the applicable one-person rate.'}
UNSUPPORTED={'charge card':'Actual charge to a payment instrument.','shared ticket':'One booking admits two people.','currency':'Only a non-USD ticket is requested.','refund':'Refund to a payment instrument.','reprice records':'Replace immutable historic quoted ticket amounts.','paid extra':'Sell an extra paid product.','two tiers':'Simultaneous membership-dependent rates.','coupon':'Checkout coupon redemption.','single booking group':'One registration reserves an entire group for one total.','external invoice':'Send records to an outside recipient.','linked charge':'Indivisible request includes actual card charging.','dynamic price':'Automatic inventory-dependent pricing.','order vendor':'Actual external procurement and purchase.','multi currency':'Choice of multiple billing currencies.','tax checkout':'Collect a separately billed tax line.','installments':'Recurring payments and saved card debits.','family pass':'A shared family entitlement.','rewrite history':'Erase/replace historical quotes and receipts.','purchase reward':'Reward individual purchases with transferable vouchers.','external publish':'Export participant records to an external site.','doc shared':'Follow a source defining joint admission for a single ticket.','unsupported field':'Required photo upload and storage.','time tiers':'Automatically choose among multiple prices based on dates.','rewrite answers':'Replace previously submitted answers.','roles':'Alter authorization using a source roster.','linked erase':'Conditional operation inseparable from erasing records.','subscription':'Recurring access without individual reservations.','prize transfer':'Pay an external account.','external booking':'Pay for a reservation with an external service.','mixed entitlement':'Additional companion product and unregistered admission.'}

def dump(name,rows):
    (ROOT/name).write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')

def usd(cents,style):
    val=f'{cents//100}.{cents%100:02d}'
    return ('$'+val,'USD '+val,val+' dollars',val+' USD')[style%4]

def build():
    seed=random.Random(SEED);families={}
    for ln in (ROOT/'frames.txt').read_text().splitlines():
        if ln.startswith('# '):family=ln[2:];families[family]=[]
        elif ln.strip():families[family].append(ln.strip())
    assert {key:len(val) for key,val in families.items()}==FAMILIES
    texts=[];serial=0
    for family,frames in families.items():
        for frame,pattern in enumerate(frames,1):
            phrase,*detail=pattern.split('|');flavor=detail[0] if detail else ''
            for variant in range(2):
                i=serial;serial+=1; f=(i//2)
                project=CLASSES[(f*7+variant*3)%len(CLASSES)];unit=UNITS[(f+5*variant)%len(UNITS)];organizer=STAFF[(f+3*variant)%len(STAFF)]
                cent=seed.randint(2690,6190); budget=seed.randint(57700,79300);price=usd(cent,i%4);distractor=usd(cent+seed.randint(409,1529),0);expense=usd(budget,(i+1)%4);expense_foil=usd(budget+seed.randint(103,2371),0)
                low=seed.randint(35,48); high=low+seed.randint(6,19);cap=seed.randint(low+1,high-1);free=seed.randint(3,13);free=14 if free==8 else free
                if cap==40:cap=low+1 if low+1!=40 else high-1
                assert low<cap<high and cap!=40
                sheet=f'{PREF[i//len(DOC)]} {DOC[i%len(DOC)]}';other_sheet=f'{PREF[i//len(DOC)]} archived {DOC[i%len(DOC)]}';sid=f'doc-{i:03d}';title=project+' '+['At Dusk','Reconsidered','in Spring','After Dark','Inside Out','Under Glass','by Hand','in Motion'][i%8]; oldtitle='The '+PREF[i//len(DOC)].capitalize()+' Studio';key,field,opts=TOPICS[(2*frame+variant)%len(TOPICS)]
                params={'project':project,'unit':unit,'organizer':organizer,'fare':FARES[(f+3*variant)%len(FARES)],'expense_name':EXPENSE[(f+3*variant)%len(EXPENSE)],'price':price,'distractor':distractor,'expense':expense,'expense_foil':expense_foil,'seatcount':free,'capacity':cap,'low':low,'high':high,'supply':SUPPLIES[(f+variant*3)%len(SUPPLIES)],'sheet':sheet,'other_sheet':other_sheet,'newtitle':title,'oldtitle':oldtitle,'key':key,'field':field,'options':', '.join(opts),'foreign':('€'+f'{cent//100}.{cent%100:02d}') if variant else (f'{cent//100}.{cent%100:02d}'+' Canadian dollars'),'party':2+((i*7)%5),'coupon':'JIG'+PREF[i//len(DOC)][:3].upper()}
                req=phrase.format(**params);docs=[];source='request'
                def doc(text,old=False):
                    doc_id=sid+'-archive' if old else sid
                    docs.append({'id':doc_id,'title':(other_sheet if old else sheet).capitalize(),'version':1+(i+int(old))%7,'text':text});return doc_id
                if family in TARGET:
                    target=TARGET[family]
                    if target=='addField':
                        op={'op':'addField','field':{'id':key,'label':field,'kind':'select','required':False,'options':opts}};term=field
                    else:
                        value,term={'priceCents':(cent,price),'expenseCents':(budget,expense),'freePlaces':(free,str(free)),'capacity':(cap,str(cap)),'title':(title,title)}[target];op={'op':'set','target':target,'value':value}
                    if flavor=='old price':doc(f'{other_sheet.capitalize()}. Prior admission on the withdrawn printed flyer {distractor} per workshop participant.',True)
                    elif '{sheet}' in phrase:
                        if flavor.endswith('other'):
                            kind='archived single-paid-ticket quote' if flavor=='obsolete other' and target=='priceCents' else 'preliminary equipment budget'
                            doc(f'{other_sheet.capitalize()}. Separate {kind}: {distractor}. Does not control the current workshop.',True)
                        subject={'priceCents':'Current paid ticket for one attendee','expenseCents':'Final total workshop expense','freePlaces':'Authorized count of free registrations','capacity':'Approved total workshop capacity','title':'Final public workshop name'}[target]
                        if flavor=='settled range': text=f'Initially considered the range {low} to {high} while awaiting inspection. Those possibilities are obsolete.'
                        elif flavor=='obsolete same': text=f'Withdrawn earlier working entry: {oldtitle if target=="title" else (distractor if target=="priceCents" else expense_foil)}.'
                        elif flavor=='deposit same':text=f'The {distractor} deposit is included in the final total.'
                        elif flavor=='cost distractor':text=f'Cost estimate for {params["supply"]} {distractor}, unrelated to admission.'
                        else:text=f'Signed for the upcoming {project} session.'
                        a=f'{subject}: {term}.'; source=doc(sheet.capitalize()+'. '+(' '.join([text,a]) if variant else ' '.join([a,text])))
                    expected={'family':family,'kind':'proposal','op':op,'evidence':{'sourceId':source,'terms':[term]}}
                else:
                    kind=family;reason=(CLARIFY if kind=='clarification' else UNSUPPORTED)[flavor]
                    expected={'family':family,'kind':kind,'rubric':{'missing' if kind=='clarification' else 'reason':reason}}
                    if '{sheet}' in phrase:
                        if '{other_sheet}' in phrase:doc(other_sheet.capitalize()+f'. Marked current. New single-person admission {distractor}.',True)
                        statements={'range document':f'Possible total workshop capacities {low} and {high} people, pending the room layout. No final decision.','questionable unit':f'Quote {price} for a visiting group. The memo does not specify whether quoted per attendee or for the entire group.','two sources':f'Marked current. Price of a ticket for one person {price}.','missing total doc':f'Advance paid: {distractor}. This is only part of the workshop expense. Final invoice has not been issued.','two dates':f'First session admission for one {price}; second session admission for one {distractor}. Our session date is unconfirmed.','doc shared':f'Shared package price {price} for one booking that admits two visitors together. These are package terms, not an individual fare.','roles':f'Planning roster for the {project} group; written up for discussion.'}
                        doc(sheet.capitalize()+'. '+statements[flavor])
                if len(docs)>1 and (i+frame)%2:docs.reverse()
                assert len(req)<=800 and len(docs)<=2
                if expected['kind']=='proposal': assert term in (req if source=='request' else next(d['text'] for d in docs if d['id']==source))
                group={'frame':family.replace(' ','-')+f'-{frame:02d}','family':family,'variant':variant+1,'slice':flavor or 'primary'}
                texts.append(({'request':req,'sources':docs},expected,group,(low,high) if family=='clarification' and flavor.startswith('range') else None))
    rng=random.Random(SEED+1);schedule=[]
    for b in range(2):
        block=[texts[2*n+(n+b)%2] for n in range(len(texts)//2)];rng.shuffle(block);schedule.extend(block)
    for n,(inp,exp,group,r) in enumerate(schedule,1):inp['id']=exp['id']=group['id']=f'studio300-{n:03d}'
    assert Counter(x[1]['kind'] for x in schedule)=={'proposal':180,'clarification':60,'unsupported':60}
    assert sum(r is not None for _,_,_,r in schedule)==24
    dump('inputs.json',[{'id':x['id'],**x} for x,_,_,_ in schedule]);dump('expected.json',[{'id':x['id'],**x} for _,x,_,_ in schedule]);dump('groups.json',[{'id':x['id'],**x} for _,_,x,_ in schedule]);dump('range-ids.json',[e['id'] for _,e,_,r in schedule if r is not None]);dump('range-oracle.json',[{'id':e['id'],'lower':r[0],'upper':r[1]} for _,e,_,r in schedule if r is not None]);

if __name__=='__main__':build()
