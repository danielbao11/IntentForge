"""Materialize the synthetic cases. Uses only its handwritten situation file."""
import hashlib
import json
from pathlib import Path
from random import Random

ROOT = Path(__file__).resolve().parent
SEED = 91014431
ORDER_SEED = 91014432
FAMILIES = ('price', 'expense', 'cap', 'free', 'title', 'field')
FORMS = ('direct', 'named-source', 'competing-context')
TITLES = [
    ('The Hound in Silk', 'Wings in Worsted', 'An Owl in the Border', 'Fleece and Feathers', 'Stag Among the Rushes', 'Finding the Fox'),
    ('Breath Before Sound', 'The First Vowel', 'Singing in a Circle', 'Chords at Dawn', 'A Measure of Breath', 'Wake the Voice'),
    ('The Script Inside', 'Lift the Shade', 'A Name in Paper', 'Messages at Dusk', 'Tracing Lantern Letters', 'Under a Paper Moon'),
    ('Polishing the Dark', 'Shell and Lacquer', 'The Surface Revealed', 'Red Layer by Layer', 'Reflections in Resin', 'Oil and Pigment'),
]
QUESTIONS = [
    [('press-size','Press size',['Pocket','Desk','Folio']), ('blotter','Blotter style',['Plain','Grid','Ruled']), ('mounting','Mounting paper',['Cream','White','Grey'])],
    [('dial-form','Dial form',['Round','Oval','Square']), ('numerals','Numeral set',['Arabic','Roman','Markers']), ('hand-type','Hand type',['Leaf','Sword','Spade'])],
    [('puppet-form','Puppet form',['Glove','Rod','Shadow']), ('joint','Joint style',['Hinge','Pin','Cord']), ('backdrop','Backdrop',['Street','Field','Sea'])],
    [('roller-size','Roller size',['Narrow','Medium','Wide']), ('ink-base','Ink base',['Oil','Water','Soy']), ('roller-grip','Roller grip',['Wood','Cork','Rubber'])],
]
ASSERT_MESSAGE = [
    "I attached {stale} for comparison. The terms for this workshop come from what I am requesting here.",
    "{stale} covers a different activity. This message gives the instruction for this particular workshop.",
    "I've kept {stale} in the file because someone asked about it. My update here governs our booking form.",
    "The other record, {stale}, isn't for this registration. Follow the decision I have put in this message.",
]
ASSERT_RECORD = [
    "Of the two records, {current} is authoritative for this request. {stale} documents another activity.",
    "The enclosure titled {stale} is contextual material only. Draft from the decision in {current}.",
    "The organizer identified {current} as the governing source. The other enclosure, {stale}, covers a separate arrangement.",
    "{stale} and {current} came together. Only {current} applies to this workshop update.",
]
def put(name, data):
    dest = ROOT / name
    body = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    if (ROOT/'manifest.json').exists():
        if dest.read_text()!=body: raise ValueError(f'Frozen realization changed for {name}')
    else:
        dest.write_text(body)

def money(n, style):
    whole, cents = divmod(n, 100)
    digits = f'{whole}.{cents:02}' if cents else str(whole)
    return (f'${digits}', f'{digits} USD', f'USD {digits}', f'{digits} dollars', f'{whole} dollars and {cents} cents', f'US${digits}')[style%6]

def make():
    sets = [s.split(' | ') for s in (ROOT/'situations.txt').read_text().splitlines() if s and not s.startswith('#')]
    assert len(sets)==24
    rng=Random(SEED); samples=[]; family_index={k:0 for k in FAMILIES}; pair_index={}
    for i,(family,pair,record,stale,background,first,second,delegated,distractor) in enumerate(sets):
        fi=family_index[family];family_index[family]+=1
        pi=pair_index.get(pair,0);pair_index[pair]=pi+1
        for route,form in enumerate(FORMS):
            use_record = route==1 or (route==2 and pi%2==0)
            values=[]
            while len(values)<2:
                if family in ('price','expense'):
                    lower,upper=(1625,8160) if family=='price' else (38100,92800)
                    v=rng.randrange(lower,upper)
                    if route==0 and i%3==0:v=v//100*100
                    if v in (2500,65000) or v in values:continue
                elif family in ('cap','free'):
                    v=rng.choice(range(21,74) if family=='cap' else range(3,18))
                    if v in (8,40) or v in values:continue
                elif family=='title': v=TITLES[fi][2*route+len(values)]
                else: v=QUESTIONS[fi][(route+len(values))%3]
                values.append(v)
            past_number=rng.choice([m for m in range(3,84) if m not in values])
            archived=(money(rng.randint(400,2200),i+route+1) if family in ('price','expense') else
                      ('The Traveling Cabinet' if family=='title' else str(past_number)))
            for side,decision in enumerate([first,second]):
                vi=side if pair=='both' else 0
                v=values[vi];ctx={'other':archived,'record':record}
                if family=='field':
                    key,label,opts=v;ctx.update(label=label,key=key,opts=', '.join(opts));term=label
                    op={'op':'addField','field':{'id':key,'label':label,'kind':'select','required':False,'options':opts}}
                else:
                    term=money(v,2*route+vi+i) if family in ('price','expense') else str(v)
                    ctx['value']=term
                    dest={'price':'priceCents','expense':'expenseCents','cap':'capacity','free':'freePlaces','title':'title'}[family]
                    op={'op':'set','target':dest,'value':v}
                active = background+' '+decision.format(**ctx)
                arm_id=f'{i}-{route}-{side}'
                public_id='intake-'+hashlib.sha256(('public-144:'+arm_id).encode()).hexdigest()[:9]
                # File IDs and version numbers do not indicate authority. Names and the contributor message do.
                def docid(label):
                    return 'encl-'+hashlib.sha256((str(i)+'/'+str(route)+'/'+label).encode()).hexdigest()[:9]
                approved={'id':docid(record),'version':1+(i+route)%4,'title':record,'text':record+'. '+active}
                stale_doc={'id':docid(stale),'version':1+(i+route+2)%5,'title':stale,'text':stale+'. '+distractor.format(**ctx)}
                docs=[approved] if use_record else []
                request=delegated.format(**ctx) if use_record else active
                if route==2:
                    docs.append(stale_doc)
                    if (i//2)%2:docs.reverse()
                    # Prefix and suffix alternate independently of which source governs.
                    instruction=(ASSERT_RECORD if use_record else ASSERT_MESSAGE)[(i//2)%4].format(current=record,stale=stale)
                    request=(request+' '+instruction) if (i//4)%2 else (instruction+' '+request)
                kind='proposal' if side==0 or pair=='both' else ('clarification' if pair=='ask' else 'unsupported')
                family_name={'cap':'capacity','free':'free allocation','title':'title','field':'optional field'}.get(family,('document ' if use_record else 'direct ')+family)
                oracle={'id':public_id,'kind':kind,'family':family_name if kind=='proposal' else kind}
                if kind=='proposal':
                    oracle.update(op=op,evidence={'sourceId':approved['id'] if use_record else 'request','terms':[term]})
                else:oracle['rubric']={('missing' if kind=='clarification' else 'reason'):decision.format(**ctx)}
                scene=f'situation-{i+1:02d}'
                group={'id':public_id,'scenario':scene,'frame':f'{scene}-{form}','form':form,'authority':'document' if use_record else 'request','family':family_name,
                       'pair':pair,'variant':side+1,'protected':kind!='proposal'}
                samples.append(({'id':public_id,'request':request,'sources':docs},oracle,group))
    assert all(n==4 for n in family_index.values()) and pair_index=={'both':8,'ask':8,'outside':8}
    order=Random(ORDER_SEED);schedule=[]
    for turn in (0,1):
        # Each situation contributes three members to each block; balance control categories.
        group_counts={}; rows=[]
        for idx,row in enumerate(sets):
            p=row[1];within=group_counts.get(p,0);group_counts[p]=within+1
            for route in range(3):rows.append(samples[6*idx+2*route+(within+route+turn)%2])
        order.shuffle(rows); schedule.extend(rows)
    for col,filename in enumerate(['inputs.json','expected.json','groups.json']):put(filename,[r[col] for r in schedule])
    put('guard-ids.json',{kind:[r[0]['id'] for r in schedule if r[1]['kind']==kind] for kind in ('clarification','unsupported')})
if __name__=='__main__':make()
