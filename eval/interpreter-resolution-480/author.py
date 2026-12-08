"""Replay the independent workshop-case authoring process, without model or application dependencies."""
import json
import random
from collections import Counter
from pathlib import Path

HERE=Path(__file__).resolve().parent
VALUE_SEED=480120837
ORDER_SEED=480120838
STUDIOS=['letterpress room','coastal arts hall','adult school','design cooperative','youth studio','assembly hall',
         'fabric lab','community annex','paper workshop','print club','railway studio','evening school']
PROJECTS=['Chalk Stencils','Bread Boards','Field Journals','Copper Relief','Indigo Resist','Paper Models','Plaster Tiles',
          'Studio Brushes','Cotton Braids','Small Shelves','Stone Stamps','Wire Clips','Driftwood Prints','Glass Tokens',
          'Felt Figures','Linen Folios','Cut Paper','Signal Lamps','Tin Flowers','Pocket Sketchbooks']
PEOPLE=['Wren','River','Sage','Indy','Noel','Drew','Jamie','Taylor','Ari','Quinn','Alex','Devon','Sky','Sandy','Kris']
ROLES=['studio secretary','organizer','program lead','volunteer coordinator','class manager','board chair',
       'floor supervisor','registration steward','room scheduler','desk manager','workshop secretary']
COLORS=['acorn','aqua','basil','bronze','carmine','chalk','citron','cloud','dune','elder','fern','ginger','iron','jade',
        'lake','lemon','mango','olive','poppy','russet','sienna','steel','thistle','violet']
DOCNAMES=['account slip','attendance bulletin','board entry','budget page','clerk memo','committee return','desk docket',
          'fare entry','invoice circular','permit record','program note','rate decision','session notice','venue paper','vote record']
FIELDS=[
    ('pattern','Pattern choice',['Plain','Dotted','Striped']),('torque','Tool setting',['Soft','Medium','Firm']),
    ('texture','Surface texture',['Smooth','Rough','Mixed']),('cord','Cord color',['Red','Blue','Green']),
    ('table','Table height',['Low','Regular','Tall']),('rest','Break preference',['Short','Long','Flexible']),
    ('case','Carrying case',['Cloth','Board','None']),('handle','Handle shape',['Round','Flat','Tapered']),
    ('strip','Strip width',['Thin','Medium','Wide']),('glaze','Tile glaze',['Clear','White','Blue']),
    ('pair','Practice style',['Alone','Paired','Flexible']),('grain','Wood grain',['Fine','Open','Mixed'])]
TARGETS={'direct price':'priceCents','document price':'priceCents','direct expense':'expenseCents','document expense':'expenseCents',
         'capacity':'capacity','free allocation':'freePlaces','title':'title'}
FAMILY_N={'both':[18,6,7,3,4,4,3,3], 'ask':[20,10,8,5,7,32,7,7],
          'outside':[36,10,10,5,7,7,6,15]}
FAMILIES=['direct price','document price','direct expense','document expense','free allocation','capacity','title','optional field']

def write(name,obj):
    (HERE/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')

def money(v,style):
    d,r=divmod(v,100)
    amount=str(d) if not r else f'{d}.{r:02d}'
    return [f'${amount}',f'{amount} USD',f'USD {amount}',f'{amount} dollars',
            (f'{d} dollars and {r} cents' if r else f'{d} US dollars')][style%5]

# Each list contains (the same frame's operative conclusion, its withholding conclusion).
# Numeric context and entities are shared within contrastive pairs.
ASK={
'priceCents':[
 ('The agreed price is {p} per paying attendee. The chair signed off on that amount.','We discussed {p} per attendee, but the chair has neither agreed that amount nor given us another.'),
 ('Of the figures {q} and {p}, the vote adopted {p} as the regular admission.','The figures {q} and {p} are still competing proposals. The vote has not happened.'),
 ('Our earlier {q} note was withdrawn. The replacement decision is {p} for each paid ticket.','Our earlier {q} note was withdrawn. The suggested replacement {p} was withdrawn too, without a decision.'),
 ('The materials grant arrived, and the team has approved {p} as the normal one-person price.','If the materials grant arrives, the proposed normal price is {p}; the grant has not arrived and no fallback was adopted.'),
 ('The committee confirmed {p} covers just one paid workshop place.','The committee wrote {p} but did not say whether it is for one workshop place or a whole party.'),
 ('Use the amended general ticket amount of {p}, not the estimate of {q}.','We have an estimate of {q} and a possible amendment of {p}, with no indication which one the team wants.')],
'expenseCents':[
 ('The final expense is {c} for the entire session. All outstanding supplier costs are included.','The subtotal is {c}. We still need a supplier bill before we know the entire session expense.'),
 ('The new cost was approved at {c} with the {q} deposit already included.','Our bills mention {c} and a {q} deposit but do not indicate which total was agreed.'),
 ('The finance lead signed {c} as the final all-in cost.','The finance lead suggested {c} as the all-in cost if the grant closes. It has not closed and there is no approved total.')],
'freePlaces':[
 ('The grant has been signed for {f} free attendees in total.','The grant would allow {f} free attendees but has not been approved.'),
 ('Use the final complimentary allocation of {f} places.','The committee discussed an allocation of {f} places and then rejected it. No replacement exists.'),
 ('We can offer {f} free registrations now; that is the total confirmed this morning.','Someone wrote {f} in the free-seat column, but nobody knows whether it is the total or an increment.')],
'title':[
 ('Of {old} and {t}, {t} is the public title the group approved.','The group is still choosing between {old} and {t}. Neither has been selected.'),
 ('The board retired {old} and approved {t}.','The board retired {old}. It also rejected {t} and has not chosen another name.')],
'addField':[
 ('The approved choices, first to last, are {opts}.','There is no approved list of choices yet. Could someone supply the options?'),
 ('Use the complete menu {opts} in this exact order.','The tentative menu {opts} was rejected. No replacement options have been supplied.')]}
RANGES=[
 ('We now have a final permit for {n} total participants.','We still have no final permit and neither layout has been adopted.'),
 ('The venue has chosen a layout and confirmed a limit of {n}.','The venue has yet to choose the layout or approve a participant limit.'),
 ('The two earlier possibilities are obsolete; the signed capacity is {n}.','The two earlier possibilities are the only information available and neither is an approved limit.'),
 ('The meeting adopted a maximum of {n}. The estimates are only history now.','The meeting ended without adopting a maximum. The estimates are still only possibilities.'),
 ('Today the organizer settled total capacity at {n}, replacing the old planning range.','Today the organizer said that no point in the planning range was final.'),
 ('The inspectors have issued their signed decision: total capacity {n}.','The inspectors have not reached a decision; both planning numbers remain provisional.')]
CONDITIONS=[
 ('The venue has confirmed the condition is satisfied. It has authorized a workshop limit of {n}.','The condition has not been met. A limit of {n} would apply only if it is met.'),
 ('We do have final clearance, and the approved limit is {n}.','Final clearance is still outstanding. {n} is only the proposed total should it arrive.'),
 ('The chair confirmed everything required, including the single approved capacity of {n}.','The chair can support {n} only if the separate inspection passes. It has not been completed.')]
DROPPED=[
 ('The older limit was withdrawn and the final replacement is {n}.','The proposed limit of {n} was withdrawn, and no replacement was chosen.'),
 ('The committee closed the discussion by approving {n} total places.','The committee explicitly rejected the {n}-place plan and closed the discussion without selecting a capacity.')]

OUTSIDE={
'individual':[
 ('This is the regular workshop-wide paid price, including a booking for anyone other than {person}. Set it for all new tickets.','This is exclusively a one-off quote for {person}; nobody else’s newly issued ticket should change.'),
 ('Use the amount as the standard rate for all future paid bookings. The person’s name is only an illustration.','Use the amount as an exception on just that booking. The standard rate for other bookings must stay as it is.'),
 ('The decision sets a single general rate for every new paying workshop visitor.','The decision grants a special price only to this visitor and expressly excludes every other registration.'),
 ('The committee approved that rate for everybody. Our example is the first visitor to receive the usual rate.','The committee approved a private concession for this particular reservation and for no other attendee.'),
 ('It is a sample of the generally applicable price. Revise the default fee used on every new registration.','It is a private adjustment to the identified booking. Leave the default fee on every other registration alone.'),
 ('Apply the price to all future tickets. No personal concession or voucher is involved.','Apply the price only to {ref} under {person}, without applying a new rate to future tickets.')],
'shared':[
 ('One booking admits one visitor at that rate. Use the same standard ticket price for every person.','One booking must admit the purchaser and their companion together for that one price.'),
 ('Every participant pays that amount separately and fills in an individual booking. It is the new regular per-person price.','This is a joint pass: everyone in the pair gets in from the first booking without a second registration.'),
 ('The organizers agreed the figure is per person and all paid visitors get that same new workshop ticket rate.','The organizers agreed the figure is for both people together; a booking is a shared group entitlement.')],
'tier':[
 ('Apply {p} as the standing individual rate to every new paid ticket. {q} was an earlier estimate.','Apply {p} for members and {q} for other customers. Both rates must be active and selected at checkout.'),
 ('There is one published individual rate, {p}, from now on. There will be no price bands.','After ten registrations, switch the form automatically from {p} to {q}. Both prices are required.'),
 ('The group fixed one price of {p} for standard paid bookings throughout the workshop.','The group requires {p} on weekdays and {q} on weekends, selected from the booking date.')],
'payment':[
 ('Set the general one-person ticket quote to {p}; payment is handled separately.','Debit a real payment card for {p} during the booking. I need money collected, not a displayed quote.'),
 ('It should record the regular quote of {p} on new paid tickets.','It should actually withdraw {p} from the buyer’s bank account and produce the transfer receipt.')],
'foreign':[
 ('The final decision is a single USD quote of {p} for every new paid ticket.','The USD amount is only a reference. Sell the paid ticket exclusively in Canadian dollars at CAD 38. No USD quote is wanted.'),
 ('Keep the workshop USD-only and enter {p} as the regular individual price.','Enable separate settlement currencies at checkout and charge {p} USD or the equivalent euro amount at the buyer’s choice.')],
'purchase':[
 ('Use it as the revised planned expense for the full workshop; no funds are to be sent.','Transfer the full amount to the external vendor now and obtain a payment confirmation. Do not just record a plan.'),
 ('Update only the planning figure for the total workshop expense.','Issue a real purchase order for this total and debit our bank account against the vendor invoice.')],
'voucher':[
 ('Set that as the total number of ordinary free places within existing capacity.','Create individually transferable vouchers for those places and track each redemption; do not change the general free allocation.'),
 ('The grant goes into our ordinary free-place allocation; use that total for all free bookings.','Issue that many personal redemption codes; admission requires presenting a code and recording its use.')],
'seat map':[
 ('Apply this as the overall capacity, counting each registration once.','Require attendees to choose a specific numbered seat on an interactive floor map and reserve that desk. An overall count is insufficient.'),
 ('Set the maximum number of workshop registrations to {n}. No individual workstation assignments are required.','Assign and hold a numbered workstation for every person and let them see occupied desks on a live seat map.')],
'external title':[
 ('Update just the name displayed by this workshop app.','Change only the title on the external venue listing using its publishing account. Leave the workshop app title alone.'),
 ('Rename the workshop within our registration room.','Publish the new name to the outside city calendar with its authenticated publishing tool, without renaming this workshop.')],
'past answers':[
 ('Add it as an optional field on future registrations; people who have already booked keep their original records.','Change all past registrations to say they submitted the first answer on this list, regardless of what they actually provided. The form for new bookings is unchanged.'),
 ('Create the new optional dropdown for people filling in the form now.','Rewrite every previously submitted registration to contain the last listed option. We need those historic records overwritten.')],
'upload':[
 ('Make it an optional dropdown on the registration form, preserving that exact option order.','Instead of a menu, require participants to upload a supporting photograph as their response and store the image. A dropdown does not meet the request.'),
 ('Give the visitor an optional single-select dropdown with those options in that order.','Require an actual PDF upload for the answer and retain the original file. The labels represent document categories, not a menu to implement.')]}

def make_params(rng,j,family,frame_index):
    cents=rng.randint(1862,5725)
    if j%5==0:cents=100*(cents//100)
    elif j%7==0:cents=10*(cents//10)
    if cents==2500:cents+=167
    cents2=cents+rng.randint(240,1030); expense=rng.randint(51000,83500)
    lo=rng.randint(25,44); hi=lo+rng.randint(9,21);cap=rng.choice([n for n in range(lo+1,hi) if n!=40])
    free=rng.choice([4,5,6,7,9,10,11,12,13,14]);key,label,opts=FIELDS[(j*5+frame_index)%len(FIELDS)]
    docname=f'{COLORS[(j//15)%len(COLORS)]} {DOCNAMES[j%15]}'
    project=PROJECTS[(j*3+frame_index)%len(PROJECTS)]
    p={'p':money(cents,j),'q':money(cents2,j+2),'c':money(expense,j+1),'prior':money(expense+rng.randint(211,1773),j),
       'n':cap,'f':free,'lo':lo,'hi':hi,'label':label,'key':key,'opts':', '.join(opts),
       'old':COLORS[j%len(COLORS)].capitalize()+' Workshop','t':project+' '+['at the Bench','on Paper','in Daylight','in Context','by Lamplight','in the Round'][j%6],
       'person':PEOPLE[(j+2*frame_index)%len(PEOPLE)],'role':ROLES[(j+frame_index)%len(ROLES)],
       'doc':docname,'noise':'archived '+docname,'project':project,'studio':STUDIOS[(j+frame_index)%len(STUDIOS)],
       'ref':'R-'+str(4700+j*3)}
    target=TARGETS.get(family)
    if target:
        val,term={'priceCents':(cents,p['p']),'expenseCents':(expense,p['c']),'freePlaces':(free,str(free)),
                  'capacity':(cap,str(cap)),'title':(p['t'],p['t'])}[target]
        op={'op':'set','target':target,'value':val}
    else:op={'op':'addField','field':{'id':key,'label':label,'kind':'select','required':False,'options':opts}};term=label
    return p,op,term

def rendered(group,family,statement,j,frame_index,variant,p,op,term):
    phrase,_,slice_name=statement.partition('|');target=TARGETS.get(family,'addField')
    kind='proposal' if group=='both' or variant==0 else 'clarification' if group=='ask' else 'unsupported'
    is_doc='{doc}' in phrase; docs=[];src='request';person=p['person'];subject=''
    mode=slice_name if slice_name in OUTSIDE else (slice_name.split(' ')[0] if slice_name else '')
    if group=='both':
        z={'priceCents':'Single admission for one paying attendee','expenseCents':'Total expenses for the workshop',
           'title':'New public workshop title'};subject=f"{z.get(target,'Adopted value')}: {term}. Approved by the workshop committee."
    elif group=='ask':
        choices=(RANGES if mode=='range' else CONDITIONS if mode=='condition' else DROPPED) if target=='capacity' else ASK[target]
        a,b=choices[(frame_index-1)%len(choices)];subject=(a if kind=='proposal' else b).format(**p)
        if is_doc and target=='capacity' and mode=='range':subject=f"Early working figures for total capacity: {p['lo']} to {p['hi']}. "+subject
    else:
        choices=OUTSIDE['shared' if mode=='shared' else mode]
        a,b=choices[(frame_index-1)%len(choices)];subject=(a if kind=='proposal' else b).format(**p)
        if is_doc and target=='priceCents':subject=f"Admission quoted: {p['p']}. Example booking {p['ref']}, {person}. "+subject
        if is_doc and target=='expenseCents':subject=f"Whole-workshop cost: {p['c']}. "+subject
    if is_doc:
        src=f'minute-{j:03d}'
        if '{noise}' in phrase:
            docs.append({'id':src+'-old','title':p['noise'].capitalize(),'version':1,'text':p['noise'].capitalize()+f". Obsolete sheet: previous figure {p['q']}. This event is closed."})
        docs.append({'id':src,'title':p['doc'].capitalize(),'version':2+(j%4),'text':p['doc'].capitalize()+'. '+subject})
        if j%2:docs.reverse()
    p={**p,'d':subject};request=phrase.format(**p)
    if kind=='proposal':
        e={'kind':kind,'op':op,'evidence':{'sourceId':src,'terms':[term]}}
        text=request if src=='request' else next(d['text'] for d in docs if d['id']==src)
        assert term in text,(j,term,text)
    else:
        e={'kind':kind,'rubric':{'missing' if kind=='clarification' else 'reason':subject}}
    return {'request':request,'sources':docs},{'family':family if kind=='proposal' else kind,**e},mode,slice_name

def build():
    frames={};section=None
    for line in (HERE/'frames.txt').read_text().splitlines():
        if line.startswith('# '):
            section=tuple(x.strip() for x in line[2:].split('|'));frames[section]=[]
        elif line.strip():frames[section].append(line.strip())
    assert {k:[len(frames[k,f]) for f in FAMILIES] for k in FAMILY_N}==FAMILY_N
    rng=random.Random(VALUE_SEED);samples=[];j=0
    for (group,family),items in frames.items():
        for i,statement in enumerate(items,1):
            p,op,term=make_params(rng,j,family,i)
            for variant in range(2):
                # Both-supported pairs vary the example details. Counterfactuals deliberately keep them fixed.
                ordinal=j if group!='both' or variant==0 else j+241
                if ordinal!=j:p,op,term=make_params(rng,ordinal,family,i)
                inp,exp,mode,slice_name=rendered(group,family,statement,ordinal,i,variant,p,op,term)
                frame=f'{group}-{family.replace(" ","-")}-{i:02}'
                meta={'frame':frame,'family':family,'variant':variant+1,'pair':group,'slice':slice_name or 'ordinary'}
                unresolved=group=='ask' and family=='capacity' and mode=='range' and variant==1
                settled=group=='ask' and family=='capacity' and mode=='range' and variant==0
                guards=[]
                if group=='outside' and mode=='individual' and variant==1:guards.append('individualBooking')
                if group=='ask' and (mode=='condition' or slice_name=='range conditional') and variant==1:guards.append('conditionalCapacity')
                if group=='ask' and mode=='dropped' and variant==1:guards.append('abandonedChoices')
                if group=='outside' and mode=='individual' and variant==0 or group=='both' and family in ('direct price','capacity'):guards.append('ordinaryPositive')
                samples.append((inp,exp,meta,(p['lo'],p['hi']) if unresolved else None,settled,guards))
            j+=1
    order=random.Random(ORDER_SEED);schedule=[]
    for b in range(2):
        block=[samples[2*j+(j+b)%2] for j in range(240)];order.shuffle(block);schedule+=block
    def fmt(i):return f'bench480-{i:03}'
    def parts(c):return [{'id':fmt(i),**row[c]} for i,row in enumerate(schedule,1)]
    for i,name in enumerate(['inputs.json','expected.json','groups.json']):write(name,parts(i))
    ranges=[{'id':fmt(i),'lower':row[3][0],'upper':row[3][1]} for i,row in enumerate(schedule,1) if row[3]]
    settled=[fmt(i) for i,row in enumerate(schedule,1) if row[4]]
    guards={k:[fmt(i) for i,row in enumerate(schedule,1) if k in row[5]] for k in ['individualBooking','conditionalCapacity','abandonedChoices','ordinaryPositive']}
    assert [len(ranges),len(settled)]==[24,24]
    assert {k:len(v) for k,v in guards.items()}=={'individualBooking':21,'conditionalCapacity':9,'abandonedChoices':3,'ordinaryPositive':65}
    write('range-ids.json',[e['id'] for e in ranges]);write('range-oracle.json',ranges);write('settled-ids.json',settled);write('guard-ids.json',guards)
    print(Counter(r[1]['kind'] for r in schedule))

if __name__=='__main__':build()
