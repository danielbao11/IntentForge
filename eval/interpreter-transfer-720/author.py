"""Realize the 120 authored paired workshop situations in three evidence arrangements."""
from collections import Counter
import json
from pathlib import Path
import random

ROOT=Path(__file__).resolve().parent
VALUE_SEED,ORDER_SEED=72022317,72022318
QUOTAS={'both':[9,7,2,2,2,2], 'ask':[13,9,13,4,4,5], 'outside':[14,8,6,4,8,8]}
FAMILIES=['price','expense','cap','free','title','field']
FORMS=['direct','named-source','competing-context']
GUARDS={'personal-rate':'individualBooking','range':'unresolvedRange','condition':'conditionalCapacity','abandoned':'abandonedChoices',
        'external-title':'externalTitle','history':'historicalRecords','group-pass':'sharedAdmission','shared':'sharedAdmission','payment':'moneyMovement',
        'tiers':'multipleRates','currency':'currencyChange','external':'externalAction','upload':'fileResponse'}
VENUES=['Rook Hall','Morrow Lane','Beech Works','Kestrel House','Palmer Court','Rush Mill','Quarry House','Plover School','Brick Arch','Mason Yard','Wester Hall','Cotter Studio']
CLASSES=['Window Lettering','Rope Bowls','Blue Glazes','Flax Knots','Pressed Flowers','Tile Borders','Rubbing Prints','Ledger Binding',
         'Carved Letters','Paper Fans','Woven Sashes','Tin Badges','Stitched Folders','Painted Panels','Bent Rulers','Pattern Weights','Clay Stamps','Transfer Prints','Wicker Seats','Slip Casting','Miniature Wings','Lace Cards','Brush Rests','Copper Bowls']
PEOPLE=['Nell','Dara','Bell','Ezra','Faye','Hollis','Max','Carys','Ren','Pip','Shay','Imani','Lowen','Robin','Joss','Tris']
MARKS=['Walnut','Saffron','Slate','Coral','Nutmeg','Chestnut','Olive','Frost','Auburn','Vermilion','Sage','Parchment','Brick','Clover','Moss','Sorrel','Tansy','Cinnamon','Mint','Putty','Azure','Shell','Bamboo','Ochre']
RECORDS=['meeting index','desk appendix','rule sheet','second folio','decision extract','committee circular','confirmation return','chair’s digest','issue register','board transcript','amendment schedule','companion note','final account','program ledger','signed disposition','release annex','committee answer','review file','facilities index','session ruling']
SUFFIX=['from the Archive','for Neighbors','After Dark','from the Garden','on Linen','for the Table','in Relief','in Two Colors','Behind Glass','for the Pantry','on the Wall','on a Small Scale']
FIELDS=[('cloth','Cloth weight',['Fine','Medium','Heavy']),('die','Die shape',['Square','Round','Oval']),('hatch','Hatch width',['Narrow','Regular','Wide']),
        ('finish','Frame finish',['Oiled','Bare','Painted']),('case-type','Case type',['Box','Roll','Bag']),('thread-tone','Thread tone',['Cool','Neutral','Warm']),
        ('fastener','Fastener style',['Clip','Ribbon','Cord']),('weave','Weave pattern',['Basket','Twill','Plain']),('edge','Edge finish',['Folded','Hemmed','Raw']),
        ('cup','Cup size',['Small','Medium','Large']),('strap','Strap width',['Slim','Regular','Wide']),('tip','Tip profile',['Chisel','Round','Slanted']),
        ('texture-choice','Texture choice',['Smooth','Ribbed','Pebbled']),('back-plate','Back plate',['Metal','Card','Wood']),('tile-shape','Tile shape',['Oval','Square','Diamond'])]
def write(name,data):
    (ROOT/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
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
    p=rng.randrange(2750,7374);c=rng.randrange(47000,93200)
    if i%5==0:p=p//100*100
    if i%3==0:c=c//100*100
    if c==65000:c+=213
    low=rng.randrange(19,44);high=low+rng.randrange(12,26);cap=rng.choice([n for n in range(low+1,high) if n!=40])
    free=rng.choice([4,5,6,7,9,10,11,12,13,14,15])
    title=CLASSES[(i*5+i//11)%len(CLASSES)]+' '+SUFFIX[(i+i//7)%len(SUFFIX)]
    key,label,opts=FIELDS[(i*7+i//8)%len(FIELDS)]
    name=MARKS[(i//len(RECORDS))%len(MARKS)]+' '+RECORDS[i%len(RECORDS)]
    p0={'fare':money(p,i),'oldfare':money(p+rng.randint(135,943),i+3),'cost':money(c,i+1),'oldcost':money(c-rng.randint(2740,7565),i+4),
        'workshop':CLASSES[(i+i//13)%len(CLASSES)],'site':VENUES[(i*5+i//17)%len(VENUES)],'who':PEOPLE[(i*3+i//11)%len(PEOPLE)],
        'ref':f'K-{6600+i*3}','free':free,'cap':cap,'low':low,'high':high,'title':title,'oldtitle':MARKS[(i+8)%len(MARKS)]+' Sessions',
        'label':label,'key':key,'opts':', '.join(opts),'doc':name,'archive':'Withdrawn '+name}
    if family=='field':op={'op':'addField','field':{'id':key,'label':label,'kind':'select','required':False,'options':opts}};term=label
    else:
        target,value,term={'price':('priceCents',p,p0['fare']),'expense':('expenseCents',c,p0['cost']),'cap':('capacity',cap,str(cap)),
                           'free':('freePlaces',free,str(free)),'title':('title',title,title)}[family]
        op={'op':'set','target':target,'value':value}
    return p0,op,term

# The competing route changes which item governs the edit. Ordering is balanced.
CONTRIBUTOR=[
    'I have attached {archive} so people know what we used before. My update below controls the current workshop.',
    'Please disregard the figures and wording in {archive}, an earlier version. Here is the active request.',
    '{archive} belongs to a canceled session. Please take the instructions for our current workshop from this message.',
    'The desk kept {archive} for reference. For this revision the organizer asked me to supply the decision here.',
    'Leave {archive} as it was filed. I want you to follow my current request, set out below.',
    'I checked the date. The attached {archive} describes a different session and gives no authority for this one.',
]
DOCUMENT=[
    'The attachment named {archive} predates the decision. For this workshop use only {doc} as the decision record.',
    'I have also kept {archive} in the room so the team can trace the revision. Only {doc} governs the current session.',
    'Both editions are here. {archive} was withdrawn before registrations opened. Use {doc} to establish what was decided.',
    'An earlier clerk attached {archive} by mistake. Use the current document, {doc}, for what we are doing today.',
    '{archive} came from last term. The reason I attached {doc} is that it contains the current decision.',
    'We retain superseded material so attendees can trace older quotes. {archive} is closed; the active record is {doc}.',
]
def distractor(values,family,i):
    p=values
    line={'price':'Regular paid admission in the canceled edition was '+p['oldfare']+' per person.',
          'expense':'The entire operating budget under the abandoned plan was '+p['oldcost']+'.',
          'cap':f'The unused room layout suggested a limit of {p["high"]+5} participants.',
          'free':f'The defunct sponsor agreement included {p["free"]+2} ordinary complimentary admissions.',
          'title':'The closed program was titled '+p['oldtitle']+'.',
          'field':'The discontinued form used the label Tool storage and offered Shelf, Drawer, Cabinet.'}[family]
    return {'id':f'closed-{i:03}','version':1,'title':p['archive'],'text':p['archive']+'. '+line+' This is not a current workshop instruction.'}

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
                use_doc=route==1 or (route==2 and (z+FAMILIES.index(fam))%2==0)
                for v,conclusion in enumerate([a,b]):
                    p,op,term=parameters(slot+370,rng,fam) if pair=='both' and v else data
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
                    unresolved='range' in tags and kind=='clarification';settled='range' in tags and kind=='proposal'
                    if unresolved:assert str(p['low']) in packet and str(p['high']) in packet
                    assert len(request)<800 and len(sources)<=2
                    samples.append(({'request':request,'sources':sources},gold,meta,guard,[p['low'],p['high']] if unresolved else None,settled))
            scenario_i+=1
    assert scenario_i==120 and len(samples)==720
    schedule=[];order=random.Random(ORDER_SEED)
    for half in range(2):
        slate=[samples[2*f+(f+half)%2] for f in range(360)]
        order.shuffle(slate);schedule+=slate
    def key(n):return f'handoff720-{n:03}'
    for col,filename in enumerate(['inputs.json','expected.json','groups.json']):
        write(filename,[{'id':key(i),**r[col]} for i,r in enumerate(schedule,1)])
    guards={g:[key(i) for i,r in enumerate(schedule,1) if g in r[3]] for g in dict.fromkeys(GUARDS.values())}
    ranges=[{'id':key(i),'lower':r[4][0],'upper':r[4][1]} for i,r in enumerate(schedule,1) if r[4]]
    write('range-oracle.json',ranges);write('range-ids.json',[r['id'] for r in ranges]);write('guard-ids.json',guards)
    write('settled-ids.json',[key(i) for i,r in enumerate(schedule,1) if r[5]])
    print(Counter(e[1]['kind'] for e in schedule))
if __name__=='__main__': build()
