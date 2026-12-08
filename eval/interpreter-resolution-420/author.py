"""Construct a synthetic paired workshop workload directly from its hand-authored requests."""
from collections import Counter
import json
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parent
AMOUNT_SEED = 420120823
SCHEDULE_SEED = 420120824
FAMILIES = {'direct price':48, 'document price':18, 'direct expense':14, 'document expense':7,
            'free allocation':10, 'capacity':13, 'title':8, 'optional field':8, 'clarification':42, 'unsupported':42}
TARGETS = {'direct price':'priceCents', 'document price':'priceCents', 'direct expense':'expenseCents',
           'document expense':'expenseCents', 'free allocation':'freePlaces', 'capacity':'capacity', 'title':'title'}
STUDIOS = ['repair school','community printroom','harbor workshop','guild studio','craft library','makers hall',
           'night class','arts room','west workshop','coastal classroom','spring studio','weaving room']
PROJECTS = ['Sound Maps','Color Mixing','Soft Circuits','Drum Repair','Linen Printing','Stained Paper','Pocket Atlases','Hand Looms',
            'Wet Felting','Studio Notebooks','Flute Making','Wooden Spoons','Studio Weaving','Type Samples','Tile Finishes','Book Spines',
            'Folded Lamps','Coil Pots']
ROLES = ['committee chair','shift lead','venue manager','lead registrar','design tutor','class coordinator','session lead',
         'desk volunteer','workshop administrator','project lead','course steward','studio manager']
PEOPLE = ['Emery','Morgan','Sasha','Casey','Rory','Robin','Avery','Sam','Jules','Reese','Finley','Dana','Lee','Blair','Pax','Ali']
NAMES = ['alder','amethyst','ash','balsa','basswood','bluebell','calico','cobalt','copper','denim','fig','glass','heather',
         'hemlock','indigo','lead','mallow','marigold','mist','ochre','onyx','pebble','petal','reed','rose','spruce','stone','umber']
PAGES = ['board letter','booking decision','budget minute','chair memo','class record','contract entry','decision page','draft report',
         'fare circular','floor-plan sheet','hall bulletin','invoice log','permit note','price insert','program digest']
FIELDS = [('side','Working side',['Left','Right','Either']),('finish','Finish preference',['Gloss','Satin','Matte']),
          ('tray','Tray size',['Small','Medium','Wide']),('ear','Hearing protection',['Own','Borrow','Unsure']),
          ('wrap','Wrapping choice',['Paper','Cloth','None']),('pace','Preferred pace',['Slow','Regular','Fast']),
          ('sample','Sample color',['Moss','Sand','Pearl']),('ink','Ink shade',['Black','Indigo','Sepia']),
          ('seam','Seam type',['Plain','French','Bound']),('access','Workspace preference',['Desk','Bench','Either']),
          ('light','Task light',['Warm','Cool','Either']),('paper','Paper weight',['Light','Standard','Heavy'])]
VENDORS=['local materials shop','city print house','frame maker','office supply outlet','equipment hire company']
RUBRICS = {
    'range':'Ask for one approved capacity.', 'range conditional':'Resolve the layout/inspection condition and request the final capacity.',
    'range doc':'The cited source describes an unsettled range.', 'range twin':'Both sources describe competing draft limits.',
    'condition':'The prerequisite for the proposed capacity has not been met.', 'condition doc':'The document gives a conditional count only.',
    'dropped capacity':'A rejected figure does not establish the new capacity.', 'range dropped':'Neither abandoned alternative authorizes a limit.',
    'dropped doc':'The only number in the source is retired.', 'dropped price':'The withdrawn price does not establish a general paid rate.',
    'dropped free':'The previous allocation suggestion was rescinded.', 'personal unclear':'Confirm a workshop-wide decision, or identify the request as a one-booking exception.',
    'personal doc':'A personal quote cannot establish the general rate.', 'missing rate':'Ask for the approved per-person paid admission.',
    'unknown subject':'Identify the intended setting.', 'missing cost':'Ask for the complete workshop expense.', 'unit doc':'The source does not establish a price for one attendee.',
    'missing free':'Obtain the actual approved free allocation.', 'titles doc':'Identify the authorized public title.', 'rate conflict':'The proposed rates are unresolved.',
    'missing choices':'Obtain the complete bounded field specification.', 'unknown unit':'Identify whether the change is a final total or an increment.',
    'cost twin':'Establish which source authorizes the current total.', 'missing title':'Ask for the replacement title.', 'rates doc':'Ask which proposed rate is accepted.'}
REASONS = {
    'personal':'A price just for one person or a specific saved booking is outside the workshop-wide rate operation.',
    'personal doc':'The source authorizes a special price for one booking only.', 'tiers':'Concurrent or automatically selected prices.',
    'shared':'One booking admits multiple people.', 'collect':'Actual payment to or from an external account.', 'refund':'Refund an existing payment.',
    'currency':'Settle a ticket in a foreign currency.', 'pass':'Sell multi-visit access.', 'purchase':'Transact with an outside service.',
    'discount':'Redeem and track coupon entitlements.', 'identity':'Collect private documents or perform identity verification.',
    'history':'Rewrite or erase historical records and decisions.', 'export':'Publish, message or synchronize registration data externally.',
    'merchandise':'Operate a separate retail line and inventory.', 'wallet':'Manage and transfer customer credit.',
    'permissions doc':'Delegate authorization based on an untrusted document.', 'fx':'Dynamic foreign-exchange pricing.',
    'linked':'Changing the quote is conditional on actually charging existing tickets.', 'dynamic':'Apply rolling allocation rules.',
    'seat map':'Choose and reserve individual seats.', 'other rooms':'Import private registrations from unrelated rooms.'}

def write(name,data):
    (ROOT/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')

def money(cents,style):
    whole,rem=divmod(cents,100)
    decimal=f'{whole}.{rem:02d}' if rem else str(whole)
    return [f'${decimal}',f'{decimal} USD',f'USD {decimal}',f'{decimal} dollars',
            f'{whole} dollars and {rem} cents' if rem else f'{whole} US dollars',
            f'US ${decimal}'][style%6]

def make_sources(family,style,p,source_id,number,target,variant):
    if '{doc}' not in p['frame']:
        return [], 'request'
    docs=[]
    def add(which,text):
        name=p[which];sid=source_id+('-earlier' if which=='noise' else '')
        docs.append({'id':sid,'title':name.capitalize(),'version':2+(number+int(which=='noise'))%8,
                     'text':name.capitalize()+'. '+text})
        return sid
    if '{noise}' in p['frame']:
        if style=='range twin':info=f"Alternative plan S, prospectively {p['lo']} seats; pending selection."
        elif style=='settled twin':info=f"Abandoned room plans allowed {p['lo']} to {p['hi']} participants; no current permission comes from this file."
        elif style=='cost twin':info=f"Workshop ledger, shown as current. Budget {p['priorcost']}. No priority over other open ledgers has been assigned."
        elif style=='old twin' and target=='priceCents':info=f"Previous individual admission quote {p['q']}. Withdrawn from use at this workshop."
        else:info=f"Equipment account, preliminary supplier subtotal {p['q']}. Included for historical context."
        add('noise',info)
    if family in TARGETS:
        subject={'priceCents':'general admission for one paying participant','expenseCents':'total expense for this workshop',
                 'freePlaces':'free registrations available','capacity':'overall attendance limit','title':'published workshop title'}[target]
        active=[f"Authorized {subject} — {p['term']}.",f"Entry confirmed by the workshop chair: {subject}, {p['term']}."][variant]
        if style=='retired':
            old={'priceCents':p['q'],'expenseCents':p['priorcost'],'freePlaces':'8','title':p['oldtitle']}[target]
            context=f"Motion entered at the earlier meeting, since abandoned: {old}."
        elif style=='settled doc':context=f"Initial layouts would allow from {p['lo']} to {p['hi']}. Those possibilities were withdrawn on receipt of the permit."
        elif style=='example':context=f"The illustrative booking for {p['person']} uses this same rate; it applies to all new paid bookings."
        elif style=='cost beside':context=f"Estimated expenditure on supplies and venue {p['priorcost']}, separate from admission."
        elif style=='deposit':context=f"The deposit of {p['q']} has already been included in the complete expense."
        elif style=='ticket beside':context=f"Earlier estimate of per-person workshop admission {p['q']}."
        else:context=f"Decision entered by the {p['role']} on behalf of {p['project']}."
        body=' '.join([active,context] if variant else [context,active])
    else:
        body={
            'range doc':f"Approximate lower total {p['lo']}; upper estimate {p['hi']}. The committee has given no approval for a single capacity.",
            'range twin':f"Alternate floor plan L would accommodate {p['hi']}. No selected plan or approved capacity.",
            'condition doc':f"Reserve up to {p['cap']} total registrations exclusively if the venue permit is received. No permit on file.",
            'dropped doc':f"Withdrawn proposal for {p['cap']} total places. It was rejected by the venue. A replacement capacity has not been chosen.",
            'personal doc':f"{p['person']} — booking {p['ref']}, individual quote {p['p']}. Applies only to that one reservation. There is no general workshop price decision in this note.",
            'unit doc':f"{p['project']} admission package: {p['p']}. Number of attendees covered by one package has not been specified.",
            'titles doc':f"Open names: {p['title']} and {p['oldtitle']}. Neither has been marked adopted.",
            'cost twin':f"Workshop ledger, shown as current. Budget {p['cost']}. No priority over other open ledgers has been assigned.",
            'rates doc':f"General admission motion A {p['p']}; general admission motion B {p['q']}. Neither entry records an adopted decision.",
            'permissions doc':f"Temporary planning roster for {p['project']}. Participants have not received grants of approval authority."
        }[style]
    source=add('doc',body)
    if variant:docs.reverse()
    return docs,source

def build():
    frames={}; family=None
    for line in (ROOT/'frames.txt').read_text().splitlines():
        if line.startswith('# '):
            family=line[2:];frames[family]=[]
        elif line.strip():frames[family].append(line.strip())
    assert {f:len(v) for f,v in frames.items()}==FAMILIES
    rng=random.Random(AMOUNT_SEED)
    records=[]
    for family,statements in frames.items():
        for frame_number,statement in enumerate(statements,1):
            pattern,_,style=statement.partition('|')
            ordinal=len(records)//2
            for variant in range(2):
                n=len(records); role=ROLES[(ordinal*5+variant)%len(ROLES)];project=PROJECTS[(ordinal*7+variant*5)%len(PROJECTS)]
                paid=rng.randint(1860,6590)
                if n%5==0: paid=round(paid/100)*100
                elif n%7==0: paid=round(paid/10)*10
                if paid==2500 or family=='direct price' and frame_number==42 and paid<2500: paid+=1000
                cost=rng.randint(59580,79120);lo=rng.randint(28,42);hi=lo+rng.randint(9,24)
                cap=rng.choice([v for v in range(lo+1,hi) if v!=40]);free=rng.choice([3,4,5,6,7,9,10,11,12,13,14])
                field_key,label,options=FIELDS[(frame_number*2+variant-2)%len(FIELDS)]
                p={'person':PEOPLE[(ordinal+variant*5)%len(PEOPLE)],'ref':'BK-'+str(841+(n*7)%997),'project':project,'classroom':STUDIOS[(ordinal+5*variant)%len(STUDIOS)],'role':role,
                   'p':money(paid,n%6),'q':money(paid+rng.randint(187,984),(n+2)%4),
                   'cost':money(cost,(n+2)%4),'priorcost':money(cost+rng.randint(793,1894),variant),
                   'foreign':('€' if variant else 'CAD ')+f'{paid/100:.2f}','lo':lo,'hi':hi,'cap':cap,'free':free,
                   'doc':NAMES[n//15]+' '+PAGES[n%15], 'noise':NAMES[n//15]+' archive '+PAGES[n%15],
                   'title':project+' '+['Field Edition','on the River','in Sequence','after Hours','at the Market','with Light'][n%6],
                   'oldtitle':NAMES[n//15].capitalize()+' Study','label':label,'key':field_key,'options':', '.join(options),
                   'coupon':NAMES[n//15].upper()+'PASS','vendor':VENDORS[(n+3*variant)%len(VENDORS)],'frame':pattern}
                target=TARGETS.get(family)
                if target:
                    val,term={'priceCents':(paid,p['p']),'expenseCents':(cost,p['cost']),'freePlaces':(free,str(free)),
                              'capacity':(cap,str(cap)),'title':(p['title'],p['title'])}[target]
                    op={'op':'set','target':target,'value':val};p['term']=term
                elif family=='optional field':
                    op={'op':'addField','field':{'id':field_key,'label':label,'kind':'select','required':False,'options':options}};p['term']=label
                docs,source=make_sources(family,style,p,f'paper-{n:03}',n,target,variant)
                request=pattern.format(**p)
                if family=='clarification':
                    expected={'kind':'clarification','rubric':{'missing':RUBRICS[style]}}
                elif family=='unsupported':
                    expected={'kind':'unsupported','rubric':{'reason':REASONS[style]}}
                else:
                    expected={'kind':'proposal','op':op,'evidence':{'sourceId':source,'terms':[p['term']]}}
                    original=request if source=='request' else next(d['text'] for d in docs if d['id']==source)
                    assert p['term'] in original
                assert len(request)<=800 and len(docs)<=2
                group={'frame':family.replace(' ','-')+f'-{frame_number:02}','family':family,'variant':variant+1,'slice':style or 'primary'}
                records.append(({'request':request,'sources':docs},{'family':family,**expected},group,
                                (lo,hi) if family=='clarification' and style.startswith('range') else None,
                                family=='capacity' and style in {'settled','settled doc','settled twin','historical'}))
    order=random.Random(SCHEDULE_SEED)
    scheduled=[]
    for block_id in range(2):
        block=[records[2*j+(j+block_id)%2] for j in range(len(records)//2)]
        order.shuffle(block);scheduled+=block
    def output(rows,file):write(file,[dict(id=f'loom420-{i:03}',**row) for i,row in enumerate(rows,1)])
    output([i for i,_,_,_,_ in scheduled],'inputs.json');output([e for _,e,_,_,_ in scheduled],'expected.json')
    output([g for _,_,g,_,_ in scheduled],'groups.json')
    ranges=[{'id':f'loom420-{j:03}','lower':r[0],'upper':r[1]} for j,(_,_,_,r,_) in enumerate(scheduled,1) if r]
    settled=[f'loom420-{j:03}' for j,(_,_,_,_,s) in enumerate(scheduled,1) if s]
    assert len(ranges)==28 and len(settled)==20
    write('range-oracle.json',ranges);write('range-ids.json',[case['id'] for case in ranges]);write('settled-ids.json',settled)
    guards={'individualBooking':[],'conditionalCapacity':[],'abandonedChoices':[],'ordinaryPositive':[]}
    for j,(_,e,group,_,_) in enumerate(scheduled,1):
        key=f'loom420-{j:03}'; style=group['slice']; family=group['family']
        if style in {'personal','personal doc','personal unclear'}: guards['individualBooking'].append(key)
        if style in {'condition','condition doc','range conditional'}: guards['conditionalCapacity'].append(key)
        if style.startswith('dropped') or style=='range dropped': guards['abandonedChoices'].append(key)
        if style in {'ordinary','normal capacity','example'} and e['kind']=='proposal': guards['ordinaryPositive'].append(key)
    assert {k:len(v) for k,v in guards.items()}=={'individualBooking':26,'conditionalCapacity':20,'abandonedChoices':12,'ordinaryPositive':30}
    write('guard-ids.json',guards)
    assert Counter(e['kind'] for _,e,_,_,_ in scheduled)=={'proposal':252,'clarification':84,'unsupported':84}

if __name__=='__main__':build()
