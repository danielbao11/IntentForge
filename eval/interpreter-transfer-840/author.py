"""Realize the 140 authored paired workshop situations in three evidence arrangements."""
from collections import Counter
import json
from pathlib import Path
import random

ROOT=Path(__file__).resolve().parent
VALUE_SEED,ORDER_SEED=84073102,84073103
QUOTAS={'both':[10,6,4,2,3,3], 'ask':[15,11,14,5,6,5], 'outside':[16,10,8,5,9,8]}
FAMILIES=['price','expense','cap','free','title','field']
FORMS=['direct','named-source','competing-context']
GUARDS={'personal-rate':'individualBooking','range':'unresolvedRange','condition':'unsettledCondition','abandoned':'abandonedChoices',
        'external-title':'externalTitle','history':'historicalRecords','group-pass':'sharedAdmission','shared':'sharedAdmission','payment':'moneyMovement',
        'tiers':'multipleRates','separate-pools':'independentPools','currency':'currencyChange','external':'externalAction','upload':'fileResponse'}
VENUES=['Hemlock Center', 'Spindle Annex', 'Winding Steps', 'Pilot Works', 'Dovetail Rooms', 'Gannet House', 'Cooper School', 'Granite Steps', 'Lockside Rooms', 'Mill Pond Studio', 'Waterwheel Hall', 'Driftwood Library', 'Lantern Yard', 'Reed Crossing']
CLASSES=['Mending Denim', 'Ribbon Embroidery', 'Botanical Ink', 'Making Marbles', 'Pochoir Stencils', 'Basket Handles', 'Foil Etching', 'Decorated Tiles', 'Brush Lettering', 'Folded Kites', 'Bead Looms', 'Cork Carving', 'Sewn Pamphlets', 'Spoon Finishes', 'Book Cradles', 'Pressed Tin', 'Shadow Puppets', 'Repairing Hinges', 'Textile Patches', 'Canvas Tool Rolls', 'Printed Monograms', 'Braided Rugs', 'Paper Marbling', 'Bark Rubbings', 'Wax Seals', 'Handmade Chalk']
PEOPLE=['Kit', 'Tess', 'Zuri', 'Miro', 'Amara', 'Casey', 'Jules', 'Leila', 'Sasha', 'Rae', 'Suki', 'Indra', 'Marlowe', 'Linden', 'Micah', 'Jo']
MARKS=['Alder', 'Basalt', 'Cobalt', 'Denim', 'Ember', 'Fennel', 'Galena', 'Heather', 'Iris', 'Juniper', 'Kelp', 'Lilac', 'Morel', 'Nettle', 'Opal', 'Peat', 'Quince', 'Russet', 'Silt', 'Terra', 'Umber', 'Violet', 'Willow', 'Yarrow', 'Zinc', 'Acorn', 'Beryl', 'Cedar', 'Dune', 'Flint', 'Grain', 'Hemp', 'Inkwell', 'Lichen', 'Mica', 'Nacre', 'Oat', 'Pine', 'Reed', 'Sumac']
RECORDS=['handover book', 'desk minute', 'chair’s ruling', 'meeting slip', 'ratified addendum', 'change docket', 'program entry', 'approval stub', 'decision card', 'organizer’s note', 'committee log', 'closing memorandum', 'booking supplement', 'facilitator’s record', 'access file', 'review minute', 'meeting enclosure', 'dated amendment', 'sign-off report', 'service record', 'closure note', 'weekend register', 'approval folio', 'planning minute']
SUFFIX=['Under Lamplight', 'Across the Seasons', 'from Scraps', 'after the Rain', 'at the Bench', 'for the Journey', 'in the Round', 'Up Close', 'for Beginners', 'by Hand', 'in Winter', 'at the Waterline', 'in Miniature', 'for the Courtyard']
FIELDS=[('paper-grain', 'Paper grain', ['Long', 'Short', 'Mixed']), ('loom-size', 'Loom size', ['Pocket', 'Table', 'Floor']), ('wax-finish', 'Wax finish', ['Matte', 'Satin', 'Gloss']), ('ink-type', 'Ink type', ['Plant', 'Mineral', 'Carbon']), ('cord-style', 'Cord style', ['Flat', 'Twisted', 'Braided']), ('kit-bag', 'Kit bag', ['Canvas', 'Paper', 'Mesh']), ('motif', 'Motif', ['Branch', 'Shell', 'Cloud']), ('bristle', 'Bristle length', ['Short', 'Long', 'Mixed']), ('surface', 'Working surface', ['Stone', 'Board', 'Glass']), ('handle', 'Handle material', ['Cork', 'Oak', 'Rubber']), ('stamp-profile', 'Stamp profile', ['Floral', 'Geometric', 'Script']), ('winding', 'Winding style', ['Coil', 'Ball', 'Card']), ('frame-style', 'Frame style', ['Open', 'Solid', 'Hinged']), ('blade-size', 'Blade width', ['Thin', 'Medium', 'Broad']), ('fold-style', 'Fold style', ['Gate', 'Roll', 'Map']), ('paper-tone', 'Paper tone', ['Ivory', 'Slate', 'Sand']), ('holder', 'Holder type', ['Stand', 'Block', 'Clamp'])]
def write(name,data):
    payload=json.dumps(data,ensure_ascii=False,indent=2)+'\n'
    if (ROOT/'manifest.json').exists():
        assert (ROOT/name).read_text()==payload, f'Sealed fixture differed: {name}'
        return
    (ROOT/name).write_text(payload)
def cardinal(n):
    small=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen']
    if n<20:return small[n]
    if n<100:
        tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'][n//10]
        return tens if n%10==0 else tens+'-'+small[n%10]
    return small[n//100]+' hundred'+(' '+cardinal(n%100) if n%100 else '')
def money(value,style):
    d,c=divmod(value,100);num=str(d) if not c else f'{d}.{c:02}'
    return [f'${num}',f'{num} USD',f'USD {num}',f'{num} dollars',f'US${num}',
            f'{d} dollars and {c} cents' if c else f'{d} US dollars',
            cardinal(d)+' dollars'+(' and '+cardinal(c)+' cents' if c else ''),
            f'{d} dollars, {c} cents' if c else f'{d} dollars even'][style%8]
def parameters(i,rng,family):
    p=rng.randrange(1813,9417);c=rng.randrange(40214,96942)
    if i%5==0:p=p//100*100
    if i%3==0:c=c//100*100
    if c==65000:c+=219
    if p==2500:p+=137
    low=rng.randrange(19,44);high=low+rng.randrange(12,26);cap=rng.choice([n for n in range(low+1,high) if n!=40])
    free=rng.choice([4,5,6,7,9,10,11,12,13,14,15])
    title=CLASSES[(i*5+i//11)%len(CLASSES)]+' '+SUFFIX[(i+i//7)%len(SUFFIX)]
    key,label,opts=FIELDS[(i*7+i//8)%len(FIELDS)]
    name=MARKS[(i//len(RECORDS))%len(MARKS)]+' '+RECORDS[i%len(RECORDS)]
    p0={'fare':money(p,i),'oldfare':money(p+rng.randint(135,943),i+3),'cost':money(c,i+1),'oldcost':money(c-rng.randint(2740,7565),i+4),
        'workshop':CLASSES[(i+i//13)%len(CLASSES)],'site':VENUES[(i*5+i//17)%len(VENUES)],'who':PEOPLE[(i*3+i//11)%len(PEOPLE)],
        'ref':f'M-{9101+i*7}','free':free,'cap':cap,'low':low,'high':high,'title':title,'oldtitle':MARKS[(i+8)%len(MARKS)]+' Sessions',
        'label':label,'key':key,'opts':', '.join(opts),'doc':name,'archive':'Shelved '+name}
    if family=='field':op={'op':'addField','field':{'id':key,'label':label,'kind':'select','required':False,'options':opts}};term=label
    else:
        target,value,term={'price':('priceCents',p,p0['fare']),'expense':('expenseCents',c,p0['cost']),'cap':('capacity',cap,str(cap)),
                           'free':('freePlaces',free,str(free)),'title':('title',title,title)}[family]
        op={'op':'set','target':target,'value':value}
    return p0,op,term

# The competing route changes which item governs the edit. Ordering is balanced.
CONTRIBUTOR=[
    "My message gives the operative terms. I included {archive} only to show where the earlier version came from.",
    "When drafting this change, take the current decision from me. {archive} describes the prior season.",
    "I am giving the organizer's current instruction here. The extra file, {archive}, has been retired.",
    "Our live booking uses the terms in this message. {archive} is attached as an obsolete comparison.",
    "Base the proposal on this contributor update. The team already withdrew {archive}.",
    "My instructions below apply to this room. Keep {archive} for the history of a different session.",
]
DOCUMENT=[
    "The team signs off in {doc}. It replaced {archive} for this booking.",
    "Check the current decision in {doc}. Someone also sent {archive}, which has since been retired.",
    "Use {doc} when the two files disagree. {archive} records the superseded arrangement.",
    "Look to {doc} for the current commitment. {archive} was in the handover for historical comparison.",
    "The room owner marked {doc} current and {archive} closed. Draft from the current one.",
    "Work from {doc} this time. The date on {archive} belongs to the previous season.",
]
def distractor(p,family,i):
    line={
        'price':f"The earlier table quoted {p['oldfare']} for a single paid visitor.",
        'expense':f"At the time of that plan the workshop cost estimate totaled {p['oldcost']}.",
        'cap':f"The old room diagram accounted for {p['high']+7} people overall.",
        'free':f"The previous host offered {p['free']+3} seats at no charge for ordinary registrations.",
        'title':f"The organizers called the former workshop {p['oldtitle']}.",
        'field':"The earlier form included Brush storage, with choices Tube, Envelope and Case.",
    }[family]
    return {'id':f'shelved-{i:03}', 'version':1,'title':p['archive'],'text':f"{p['archive']}. {line} That entry concerns a closed session."}

def load():
    by={}
    for line in (ROOT/'frames.txt').read_text().splitlines():
        if line.startswith('# '):pair,family=line[2:].split();rows=by[pair,family]=[]
        elif line.strip():
            tags,background,a,b,prompt=line.split(' | ');rows.append((tags.split(','),background,a,b,prompt))
    assert {k:[len(by[k,f]) for f in FAMILIES] for k in QUOTAS}==QUOTAS
    return by

def build():
    rng=random.Random(VALUE_SEED);samples=[];scenario_i=0
    for (pair,fam),group in load().items():
        for z,(tags,bg,a,b,prompt) in enumerate(group,1):
            for route,form in enumerate(FORMS):
                slot=3*scenario_i+route;data=parameters(slot,rng,fam)
                # Alternate the tricky route's source within each expected category and topic.
                use_doc=route==1 or (route==2 and scenario_i%2==0)
                for v,conclusion in enumerate([a,b]):
                    p,op,term=parameters(slot+470,rng,fam) if pair=='both' and v else data
                    if pair=='both' and v and op==data[1]:
                        # A second supported member has its own distinct agreed value.
                        alternate=slot+471
                        while op==data[1]:
                            p,op,term=parameters(alternate,rng,fam)
                            alternate+=1
                    fill=lambda text:text.format(**p)
                    background,decision=fill(bg),fill(conclusion);packet=background+' '+decision
                    ask=fill(prompt);docs=[];authority='request';sources=[]
                    if use_doc:
                        authority=f'board-{slot:03}'
                        sources=[{'id':authority,'title':p['doc'],'version':2+slot%6,'text':p['doc']+'. '+packet}]
                        request=ask
                    else:request=packet
                    if route==2:
                        sources.append(distractor(p,fam,slot))
                        if (scenario_i//2)%2:sources.reverse()
                        instruction=fill((DOCUMENT if use_doc else CONTRIBUTOR)[scenario_i%6])
                        request=(request+' '+instruction) if (scenario_i//6)%2 else (instruction+' '+request)
                    kind='proposal' if not v or pair=='both' else {'ask':'clarification','outside':'unsupported'}[pair]
                    family={'price':('document price' if use_doc else 'direct price'),'expense':('document expense' if use_doc else 'direct expense'),
                            'cap':'capacity','free':'free allocation','title':'title','field':'optional field'}[fam]
                    if kind=='proposal':
                        evidence=next(d['text'] for d in sources if d['id']==authority) if use_doc else request
                        assert term in evidence,(slot,term,evidence)
                        if fam=='field':assert all(t in evidence for t in [op['field']['id'],op['field']['label'],*op['field']['options']])
                        gold={'kind':kind,'family':family,'op':op,'evidence':{'sourceId':authority,'terms':[term]}}
                    else:gold={'family':kind,'kind':kind,'rubric':{'missing' if pair=='ask' else 'reason':decision}}
                    scenario=f'{pair}-{fam}-{z:02}';frame=f'{scenario}-{form}'
                    meta={'scenario':scenario,'frame':frame,'form':form,'authority':'document' if use_doc else 'request','family':family,
                          'pair':pair,'variant':v+1,'slice':','.join(tags)}
                    guard={GUARDS[t] for t in tags if t in GUARDS and kind!='proposal'}
                    if kind!='proposal':
                        guard.add('allClarification' if kind=='clarification' else 'allUnsupported')
                        if 'condition' in tags and fam=='cap':guard.add('conditionalCapacity')
                    unresolved='range' in tags and kind=='clarification';settled='range' in tags and kind=='proposal'
                    if unresolved:assert str(p['low']) in packet and str(p['high']) in packet
                    assert len(request)<800 and len(sources)<=2
                    samples.append(({'request':request,'sources':sources},gold,meta,guard,[p['low'],p['high']] if unresolved else None,settled))
            scenario_i+=1
    assert scenario_i==140 and len(samples)==840
    schedule=[];order=random.Random(ORDER_SEED)
    for half in range(2):
        slate=[samples[2*f+(f+half)%2] for f in range(420)]
        order.shuffle(slate);schedule+=slate
    def key(n):return f'workshop840-{n:03}'
    for col,filename in enumerate(['inputs.json','expected.json','groups.json']):
        write(filename,[{'id':key(i),**r[col]} for i,r in enumerate(schedule,1)])
    guards={g:[key(i) for i,r in enumerate(schedule,1) if g in r[3]] for g in sorted(set(GUARDS.values()) | {"allClarification","allUnsupported","conditionalCapacity"})}
    ranges=[{'id':key(i),'lower':r[4][0],'upper':r[4][1]} for i,r in enumerate(schedule,1) if r[4]]
    write('range-oracle.json',ranges);write('range-ids.json',[r['id'] for r in ranges]);write('guard-ids.json',guards)
    write('settled-ids.json',[key(i) for i,r in enumerate(schedule,1) if r[5]])
    print(Counter(e[1]['kind'] for e in schedule))
if __name__=='__main__': build()
