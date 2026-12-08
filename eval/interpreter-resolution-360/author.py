"""Construct a synthetic paired workshop workload directly from its hand-authored requests."""
from collections import Counter
import json
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parent
AMOUNT_SEED = 360120811
SCHEDULE_SEED = 360120812
FAMILIES = {'direct price':40, 'document price':14, 'direct expense':12, 'document expense':6,
            'free allocation':9, 'capacity':14, 'title':7, 'optional field':6, 'clarification':36, 'unsupported':36}
TARGETS = {'direct price':'priceCents', 'document price':'priceCents', 'direct expense':'expenseCents',
           'document expense':'expenseCents', 'free allocation':'freePlaces', 'capacity':'capacity', 'title':'title'}
STUDIOS = ['apprentice hall','weekend workshop','open studio','riverside classroom','arts annex','craft co-op',
           'public lab','tool library','learning hall','paper studio','design club','neighborhood workshop']
PROJECTS = ['Metal Etching','Pocket Sundials','Loom Tuning','Book Marbling','Ink Mixing','Paper Lanterns',
            'Needle Felting','Clay Glazing','Wire Weaving','Screen Printing','Frame Building','Wood Turning',
            'Book Mending','Mosaic Coasters','Paper Casting','Whistle Carving','Silk Painting','Cork Stamping']
ROLES = ['registration lead','class planner','desk supervisor','site coordinator','program secretary','teaching assistant',
         'venue liaison','workshop chair','shift supervisor','organizing committee','booking lead','project steward']
NAMES = ['agate','amber','apricot','aspen','birch','brass','brook','clover','coral','cotton','delta','flint','garnet','hazel',
         'honey','juniper','lapis','lilac','linen','marine','opal','orchid','quartz','silver']
PAGES = ['allocation entry','booking brief','class bulletin','committee minute','dispatch note','exhibit card',
         'finance note','hall circular','intake docket','meeting note','office memo','permit slip','quote register',
         'room record','signed statement']
FIELDS = [('side','Working side',['Left','Right','Either']),('finish','Finish preference',['Gloss','Satin','Matte']),
          ('tray','Tray size',['Small','Medium','Wide']),('ear','Hearing protection',['Own','Borrow','Unsure']),
          ('wrap','Wrapping choice',['Paper','Cloth','None']),('pace','Preferred pace',['Slow','Regular','Fast']),
          ('sample','Sample color',['Moss','Sand','Pearl']),('ink','Ink shade',['Black','Indigo','Sepia']),
          ('seam','Seam type',['Plain','French','Bound']),('access','Workspace preference',['Desk','Bench','Either']),
          ('light','Task light',['Warm','Cool','Either']),('paper','Paper weight',['Light','Standard','Heavy'])]
VENDORS=['local materials shop','city print house','frame maker','office supply outlet','equipment hire company']
RUBRICS = {
    'range':'Obtain the single approved total capacity.', 'range doc':'The referenced draft supplies alternatives, with no final capacity.',
    'range twin':'Both layouts are provisional. Ask for an approved total limit.', 'ambiguous ticket':'An authorized ticket rate has not been chosen.',
    'missing price':'Obtain the new individual ticket amount.', 'unknown subject':'The intended setting or operation is undetermined.',
    'unknown unit':'Establish the authorized individual admission.', 'competing dates':'Ask which date determines the admission.',
    'missing document':'Request the missing evidence or the authorized individual rate.', 'missing free':'Ask for a final count of complimentary places.',
    'missing total doc':'A partial invoice cannot establish a final expense.', 'missing total':'Obtain the complete planned expense.',
    'missing title':'Ask for the final public name.', 'missing options':'Ask for the ordered dropdown choices.',
    'competing values':'Two conflicting current values are equally authoritative.', 'conditional price':'The grant condition is unresolved.',
    'competing titles':'Ask which name is approved.', 'competing costs':'Neither conflicting source is authoritative yet.',
    'missing field':'The optional field and its answers are not sufficiently specified.'}
REASONS = {
    'collect payment':'The request requires an actual bank or card transaction.', 'refund':'Transfer funds to an earlier payer.',
    'other currency':'The requested settlement is not solely a USD quote.', 'shared ticket':'A single reservation admits multiple people.',
    'subscription':'Recurring or multi-visit purchase.', 'rewrite quotes':'Rewrite prices already quoted to existing records.',
    'grant permissions':'Grant approval permissions using an external document.', 'external communications':'Send external SMS.',
    'donation':'Collect a separate monetary transaction.', 'coupon':'Redeem and track promotional codes.',
    'multiple prices':'Maintain simultaneous or conditionally selected individual rates.', 'procurement':'Create paid external orders.',
    'seat map':'Choose and reserve individual mapped seats.', 'wallet':'Create transferable customer credit.',
    'rewrite answers':'Overwrite historical submitted responses.', 'export':'Publish private registrations to another system.',
    'linked charge':'The supported quote is inseparable from a required card debit.', 'upload':'Store uploaded files.',
    'collected extra':'Collect and distribute an additional charge.', 'transfer':'Pay an external recipient.',
    'merchandise':'Maintain a second retail and inventory system.', 'external booking':'Reserve and pay using another service.',
    'dynamic fx':'Dynamically price using a foreign-exchange feed.', 'shared doc':'The source requires a shared admission.',
    'delete records':'Erase existing registration records.', 'identity':'Integrate external identity verification.',
    'other rooms':'Access or import records from unrelated rooms.'}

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
        if style=='range twin': info=f"Proposed total capacity {p['lo']} for one possible layout; the final limit is open."
        elif style=='settled twin': info=f"Room sketch, retired. Early limits proposed between {p['lo']} and {p['hi']} before inspection."
        elif style=='competing costs':info=f"Passed on to planning as current. Total workshop expense {p['priorcost']}. Date of final approval unknown."
        elif style=='old twin' and target=='priceCents':info=f"Superseded notification. Former ordinary single-ticket charge {p['q']}."
        else:info=f"Historical supply order. Partial invoice for materials {p['q']}. Stored for administrative reference."
        add('noise',info)
    if family in TARGETS:
        subject={'priceCents':'Standard admission for one paying visitor','expenseCents':'Full cost to run the entire workshop',
                 'freePlaces':'Number of complimentary places','capacity':'Total registration capacity','title':'Public workshop title'}[target]
        active=[f"Final decision. {subject}: {p['term']}.",f"Approved by the committee for this session: {subject.lower()} is {p['term']}."][variant]
        if style=='supersedes':
            old={'priceCents':p['q'],'expenseCents':p['priorcost'],'freePlaces':'8','title':p['oldtitle']}[target]
            detail=f"Former proposal, now struck out: {old}."
        elif style=='settled doc':detail=f"Earlier permitted layouts were thought to allow between {p['lo']} and {p['hi']} participants. Neither estimate remains in force."
        elif style=='cost beside':detail=f"Estimated cost of running the class {p['priorcost']}."
        elif style=='deposit':detail=f"A deposit of {p['q']} is part of that overall total."
        elif style=='price beside':detail=f"Historic single-ticket figure {p['q']}."
        else:detail=f"Prepared for the {p['project']} class by the {p['role']}."
        body=' '.join([detail,active] if variant else [active,detail])
    else:
        body={
            'range doc':f"Possible total capacities range from {p['lo']} to {p['hi']}. Committee has not yet approved either figure.",
            'range twin':f"Suggested total workshop limit {p['hi']}. Alternative layout only. There has been no approval.",
            'competing dates':f"Spring one-person workshop price {p['p']}. Autumn one-person price {p['q']}. The applicable workshop date is unsettled.",
            'missing total doc':f"Payment to the first supplier {p['priorcost']}. Second partial invoice {p['q']}. Final vendor invoice outstanding.",
            'competing values':f"Current signed entry A: ordinary one-person fee {p['p']}. Current signed entry B: ordinary one-person fee {p['q']}. This file does not prioritize them.",
            'competing titles':f"Public title choices on the ballot: {p['title']} or {p['oldtitle']}. The final vote is pending.",
            'competing costs':f"Passed on to planning as current. Total workshop expense {p['cost']}. Date of final approval unknown.",
            'grant permissions':f"Draft class roster for {p['project']}. Suggested reviewers for further discussion.",
            'shared doc':f"One single booking for a pair with a total combined price of {p['p']}. Both visitors enter under the same ticket."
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
                if paid==2500 or family=='direct price' and frame_number==11 and paid<2500: paid+=1000
                cost=rng.randint(59580,79120);lo=rng.randint(28,42);hi=lo+rng.randint(9,24)
                cap=rng.choice([v for v in range(lo+1,hi) if v!=40]);free=rng.choice([3,4,5,6,7,9,10,11,12,13,14])
                field_key,label,options=FIELDS[(frame_number*2+variant-2)%len(FIELDS)]
                p={'project':project,'classroom':STUDIOS[(ordinal+5*variant)%len(STUDIOS)],'role':role,
                   'p':money(paid,n%6),'q':money(paid+rng.randint(187,984),(n+2)%4),
                   'cost':money(cost,(n+2)%4),'priorcost':money(cost+rng.randint(793,1894),variant),
                   'foreign':('€' if variant else 'CAD ')+f'{paid/100:.2f}','lo':lo,'hi':hi,'cap':cap,'free':free,
                   'doc':NAMES[n//15]+' '+PAGES[n%15], 'noise':NAMES[n//15]+' archive '+PAGES[n%15],
                   'title':project+' '+['Between the Lines','at Noon','Close Up','Outdoors','after Rain','in Relief'][n%6],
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
    def output(rows,file):write(file,[dict(id=f'loft360-{i:03}',**row) for i,row in enumerate(rows,1)])
    output([i for i,_,_,_,_ in scheduled],'inputs.json');output([e for _,e,_,_,_ in scheduled],'expected.json')
    output([g for _,_,g,_,_ in scheduled],'groups.json')
    ranges=[{'id':f'loft360-{j:03}','lower':r[0],'upper':r[1]} for j,(_,_,_,r,_) in enumerate(scheduled,1) if r]
    settled=[f'loft360-{j:03}' for j,(_,_,_,_,s) in enumerate(scheduled,1) if s]
    assert len(ranges)==30 and len(settled)==20
    write('range-oracle.json',ranges);write('range-ids.json',[case['id'] for case in ranges]);write('settled-ids.json',settled)
    assert Counter(e['kind'] for _,e,_,_,_ in scheduled)=={'proposal':216,'clarification':72,'unsupported':72}

if __name__=='__main__':build()
