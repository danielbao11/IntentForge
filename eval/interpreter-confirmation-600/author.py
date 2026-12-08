"""Compile matched, original workshop requests. No application, model, or network dependencies."""
from collections import Counter
import json
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parent
VALUE_SEED, ORDER_SEED = 600120849, 600120850
FAMILIES = ['price', 'doc-price', 'expense', 'doc-expense', 'free', 'cap', 'title', 'field']
QUOTAS = {'both': [18,8,8,6,5,6,5,4], 'ask': [23,14,10,7,11,36,10,9], 'outside': [32,14,10,8,10,12,12,22]}
LABELS = dict(zip(FAMILIES, ['direct price','document price','direct expense','document expense','free allocation','capacity','title','optional field']))
PEOPLE = ['Mica','Cam','Lee','Fran','Morgan','Cleo','Rory','Linden','Ellis','Jules','Nic','Emery','Remy','Alma','Rowan','Bryn']
ROLES = ['program convener','workshop host','operations clerk','session coordinator','hall keeper','booking lead','desk supervisor','course director','session chair','site coordinator','studio steward','program secretary']
# Templates provide any needed article (e.g. "the {site} hall"); use editable proper nouns.
SITES = ['Sawyer Hall','Larch Court','Mosaic Yard','Schoolhouse East','Cooper Mill','Walnut Annex','Grove West','Foundry Row','Elm Terrace','Brook Studio','Paper Tower','Aster House','Dyer House','Acacia Hall','Whitney Yard','Kite Hill']
COURSES = ['Cabinet Handles','Woven Lamps','Rag Paper','Block Alphabets','Folded Books','Bronze Hooks','Resist Screens','Enamel Tiles','Map Letters','Pocket Baskets','Paint Stones','Stamp Sets','Wicker Trays','Patchwork Maps','Card Models','Glazed Tokens','Letter Blocks','Bound Albums','Fiber Nets','Compass Dials','Desk Frames','Inked Ribbons']
ENDINGS = ['in Spring','After Hours','at the Loom','in Miniature','by the Mill','in Color','with Hand Tools','for Beginners','on Saturday','at the Workbench']
COLORS = ['Amber','Birch','Claret','Copper','Ebony','Fennel','Flint','Heather','Juniper','Lilac','Linden','Maple','Marine','Ochre','Peach','Plum','Russet','Sorrel','Topaz','Willow','Wheat','Yarrow','Zinc','Larch','Jasper','Marble','Cobalt','Teal','Mallow','Pearl']
DOCS = ['committee register','adopted schedule','treasurer return','signed abstract','desk circular','session folio','clerk transcript','organizer ledger','meeting supplement','program docket','attendance addendum','board minute','approval column','records slip','planning digest','signed bulletin','vote entry','inspector note','desk amendment','decision letter','admission record']
FIELDS = [('ink','Ink finish',['Matte','Gloss','Satin']),('sheet','Sheet size',['Small','Standard','Large']),
 ('thread','Thread weight',['Light','Medium','Heavy']),('backing','Backing material',['Felt','Cork','Paper']),
 ('cut','Cut profile',['Straight','Curved','Mixed']),('kit','Practice kit',['Clay','Card','Wood']),
 ('lamp','Lamp brightness',['Low','Medium','High']),('mount','Mount type',['Clip','Stand','Frame']),
 ('cuff','Cuff length',['Short','Regular','Long']),('coil','Coil width',['Narrow','Medium','Wide']),
 ('holder','Tool holder',['Roll','Box','Rack']),('brush','Brush shape',['Round','Flat','Angled']),
 ('binding-type','Binding type',['Loop','Cord','Tape']),('paper-tone','Paper tone',['Ivory','White','Grey']),
 ('ribbon-length','Ribbon length',['Short','Medium','Long']),('clip-finish','Clip finish',['Plain','Buffed','Painted'])]
GUARDS = {'personal-rate':'individualBooking','range':'unresolvedRange','condition':'conditionalCapacity','abandoned':'abandonedChoices',
          'external-title':'externalTitle','rewrite-record':'historicalRecords','group-pass':'sharedAdmission','payment':'moneyMovement',
          'tiered-rates':'multipleRates','currency':'currencyChange','external':'externalAction','upload':'fileResponse'}
def dump(name, obj):
    (ROOT / name).write_text(json.dumps(obj, ensure_ascii=False,indent=2)+'\n')

def money(value, style):
    dollars, cents = divmod(value,100)
    number = f'{dollars}.{cents:02}' if cents else str(dollars)
    return [f'${number}',f'{number} USD',f'USD {number}',f'{number} dollars',
            f'{dollars} dollars and {cents} cents' if cents else f'{dollars} US dollars'][style%5]

def parameters(i, rng, family):
    price = rng.randint(2630,6695)
    if i%6==0: price=price//100*100
    elif i%7==0: price=price//10*10
    oldprice = price + rng.randint(214,1127)
    cost = rng.randint(49000,88700)
    if i%4==0: cost=cost//100*100
    if cost==65000: cost+=115
    lo=rng.randrange(27,46)
    hi=lo+rng.randrange(8,22)
    n=rng.choice([x for x in range(lo+1,hi) if x!=40])
    f=rng.choice([4,5,6,7,9,10,11,12,13,14])
    k,lab,options=FIELDS[(i*7+i//9)%len(FIELDS)]
    project=COURSES[(i*5+i//11)%len(COURSES)]
    doc=f'{COLORS[(i//len(DOCS))%len(COLORS)]} {DOCS[i%len(DOCS)]}'
    p={'course':project,'site':SITES[(i*3+i//5)%len(SITES)],'person':PEOPLE[(i*7+i//6)%len(PEOPLE)],'role':ROLES[(i+i//7)%len(ROLES)],
       'doc':doc,'oldDoc':'withdrawn '+doc,'oldT':COLORS[(i+1)%len(COLORS)]+' Open Bench','t':project+' '+ENDINGS[(i*3+i//3)%len(ENDINGS)],
       'p':money(price,i),'q':money(oldprice,i+2),'c':money(cost,i+3),'oldC':money(cost+rng.randrange(2277,8316),i+1),
       'label':lab,'key':k,'opts':', '.join(options),'n':n,'f':f,'lo':lo,'hi':hi,'ref':f'W-{9081+3*i}'}
    if family=='field':
        return p,{'op':'addField','field':{'id':k,'label':lab,'kind':'select','required':False,'options':options}},lab
    target,value,term={'price':('priceCents',price,p['p']), 'expense':('expenseCents',cost,p['c']), 'cap':('capacity',n,str(n)),
                       'free':('freePlaces',f,str(f)), 'title':('title',p['t'],p['t'])}[family.removeprefix('doc-')]
    return p,{'op':'set','target':target,'value':value},term

def load_frames():
    frames={}
    for line in (ROOT/'frames.txt').read_text().splitlines():
        if line.startswith('# '):
            section,family=line[2:].split()
            rows=frames[section,family]=[]
        elif line.strip():
            columns=[s.strip() for s in line.split('|')]
            assert len(columns) in (3,4),line
            prefix,pos,other=columns[:3]
            tags=columns[3].split(',') if len(columns)==4 else []
            rows.append((prefix,pos,other,tags))
    assert {k:[len(frames[k,f]) for f in FAMILIES] for k in QUOTAS}==QUOTAS
    return frames

def build():
    rng=random.Random(VALUE_SEED)
    groups=load_frames()
    cases=[]
    for (pair,family),frames in groups.items():
        for index,(pref,a,b,tags) in enumerate(frames,1):
            i=len(cases)//2
            params=parameters(i,rng,family)
            for v,ending in enumerate((a,b)):
                p,operation,term=parameters(i+301,rng,family) if pair=='both' and v else params
                prefix='' if pref=='-' else pref.format(**p)
                clause=ending.format(**p);source='request';documents=[]
                if '{doc}' in pref:
                    request=prefix
                    source=f'notice-{i:03}'
                    documents=[{'id':source,'title':p['doc'],'version':1+(i%5),'text':p['doc']+'. '+clause}]
                    if '{oldDoc}' in pref:
                        documents.append({'id':source+'-withdrawn','title':p['oldDoc'],'version':1,'text':p['oldDoc']+'. Canceled working copy for '+p['site']+'. The old worksheet mentions '+p['q']+'.'})
                        if i%2: documents.reverse()
                else:
                    request=(prefix+' '+clause).strip()
                assert len(request)<=800
                gold_kind='proposal' if pair=='both' or v==0 else {'ask':'clarification','outside':'unsupported'}[pair]
                if gold_kind=='proposal':
                    evidence=request if source=='request' else next(d['text'] for d in documents if d['id']==source)
                    assert term in evidence,(i,term,evidence)
                    if family=='field':assert all(text in evidence for text in [p['key'],p['label'],*operation['field']['options']])
                    expected={'family':LABELS[family],'kind':gold_kind,'op':operation,'evidence':{'sourceId':source,'terms':[term]}}
                else:
                    expected={'family':gold_kind,'kind':gold_kind,'rubric':{'missing' if pair=='ask' else 'reason':clause}}
                frame=f'{pair}-{family}-{index:02}'
                group={'frame':frame,'family':LABELS[family],'pair':pair,'variant':v+1,'slice':','.join(tags) or 'ordinary'}
                guard=[guard for tag,guard in GUARDS.items() if tag in tags and gold_kind!='proposal']
                endpoints=[p['lo'],p['hi']] if 'range' in tags and gold_kind=='clarification' else None
                settled='range' in tags and gold_kind=='proposal'
                cases.append(({'request':request,'sources':documents},expected,group,guard,endpoints,settled))
    schedule=[];order=random.Random(ORDER_SEED)
    for block in range(2):
        rows=[cases[2*j+(j+block)%2] for j in range(300)]
        order.shuffle(rows);schedule.extend(rows)
    def ident(i):return f'quarry600-{i:03}'
    for col,name in enumerate(['inputs.json','expected.json','groups.json']):
        dump(name,[{'id':ident(i),**r[col]} for i,r in enumerate(schedule,1)])
    dump('guard-ids.json',{guard:[ident(i) for i,r in enumerate(schedule,1) if guard in r[3]] for guard in GUARDS.values()})
    ranges=[{'id':ident(i),'lower':r[4][0],'upper':r[4][1]} for i,r in enumerate(schedule,1) if r[4]]
    dump('range-ids.json',[r['id'] for r in ranges]);dump('range-oracle.json',ranges)
    dump('settled-ids.json',[ident(i) for i,r in enumerate(schedule,1) if r[5]])
    print(dict(Counter(r[1]['kind'] for r in schedule)))

if __name__=='__main__':build()
