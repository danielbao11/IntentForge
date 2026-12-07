"""Recreate the preregistered native-model pricing cases from independent templates and seeded variables."""
import json
import random
from pathlib import Path

HERE = Path(__file__).resolve().parent
SEED = 2026120791
DIRECT = """Change one paid enrolment to @ from this afternoon onward.
I have to tell the cashier how much to take for a class ticket. Make it @ for the next person.
If four club members come together they still need four bookings. Set the price of each booking to @.
Redraft the price we advertise to someone buying a workshop place: @ per attendee.
A ticket used to be $25. Replace that with @ for the new paid entries.
The painter charged ~ to redo the board. Our correction to the actual admission price is @.
In the participant view, make the full price of a paid workshop ticket @.
Set the quoted total for each newcomer at @. I don't want a group checkout.
Today's ledger is closed. When you issue the next individual admission, quote @.
Price the course at @ for a single paying participant. This includes the use of the tools.
I'm paying ~ to print the programmes. Separately, set the regular paid attendee fee to @.
Individual admission is changing. Starting with new paid seats use @ in the booking record.
My sister and I will pay separately. Set everyone's individual ticket to @, including each of ours.
Remove the superseded price of ~ from the new-ticket setting and enter @ for one paid admission.
The deposit was part of last month's trial. The whole price for one ordinary paid booking is now @; set that.
Give the next person at our workshop a paid-seat price of @. Keep the number of complimentary seats.
Set @ as the price for one walk-in's paid workshop registration.
Please use @ per attendee when quoting any new ticket, even if coworkers arrive as a group.
The room invoice is not involved in this request. Ask @ for each individual place we sell.
Start listing our new one-seat workshop admission for @, inclusive of materials."""
# Human-authored requests and evidence. The target can occur alongside an obsolete figure.
SOURCE = """Set new paid bookings from the one-pass line in the camp handbook.|camp-handbook|Camp handbook. Lunch ~. One workshop pass @.|camp-catering|Catering schedule. Lunch for a table ~.
Use the listed individual rate in the gala correction sheet for new workshop tickets.|gala-correction|Gala correction. Revised amount for one attendee @.|gala-rough|Rough draft. Amount for one attendee ~.
Admission should match the note pinned behind the cash desk. Use the amount for a participant.|pinned-note|Cash desk note. Participant @.|replacement-note|Note about till replacement ~.
Price one future paid seat from the attendee entry on the mural invitation.|mural-invitation|Mural workshop invitation. Price of attending @.|mural-materials|Mural materials. Cost per canvas ~.
Take our new paid ticket price from the guest services rate book.|guest-services|Guest services rate book. One workshop admission @.|guest-invoice|Guest services invoice. Host travel ~.
Use the final invoice example in the editing packet for the price of each new registration.|editing-packet|Editing packet. Example invoice per attendee @.|editing-quote|Editorial consulting fee ~.
Follow the amended printed order for the paid-seat setting. The yellow carbon is outdated.|amended-order|Amended print order. One place @.|yellow-carbon|Carbon duplicate. One place ~.
The annex names our individual entrance fee. Use it for upcoming paid seats.|entry-annex|Entry annex. Adult or youth, one entrance @.|cleaning-annex|Cleaning annex. Per room ~.
Set our paid admission price using the newly stamped table card.|stamped-table|Stamped table card. Participant entry @.|table-hire|Table hire. One table ~.
Apply the workshop ticket price in the welcome desk's revised answer sheet.|revised-answer|Welcome desk answer sheet. Earlier listing ~. Revised answer per ticket @.|answer-draft|Old answer sheet. Per ticket ~.
The bottom half of the class invitation gives the paid ticket fee. Use it.|class-invite|Class invitation. Lunch add-on ~. Paid ticket @.|invite-fees|Print delivery ~.
Use the entry cost from the lesson bulletin for future paid bookings, ignoring the key rental.|lesson-bulletin|Lesson bulletin. Key rental ~. Entry cost for one person @.|key-order|Key order for venue ~.
In the visitor FAQ the sentence about a single admission has our new ticket rate; set it.|visitor-faq|Visitor FAQ. Single admission @. Return bus fare ~.|visitor-transport|Visitor transfer quote ~.
Match the seat charge in the event proof endorsed by the registrar.|endorsed-proof|Endorsed event proof. Your seat charge @.|proof-bid|Earlier bid. Your seat charge ~.
New signups should show the individual amount on the wooden token display.|token-display|Wooden token display. Workshop for one @.|token-order|Tokens per box ~.
Use the workshop line on the public tariff card. It's to be our price for one paid attendee.|public-tariff|Public tariff. Locker ~. Individual workshop @.|rental-tariff|Private rental tariff ~.
The new-prices attachment lists the attendee rate. Transfer it into paid registration.|new-prices|New-prices attachment. Attendee rate @. Instructor travel ~.|old-prices|Old-prices attachment. Attendee rate ~.
Copy the workshop entry fee from the lobby directory proof, not the older newsletter.|directory-proof|Lobby directory proof. Workshop paid entry @.|older-newsletter|Older newsletter. Workshop paid entry ~.
A normal paying customer should be charged the total printed in the training example receipt.|training-example|Training example receipt. Ticket total for one @.|training-bill|Cashier training bill ~.
Set the new paid price to the amount printed for one visitor in the eligibility booklet.|eligibility-booklet|Eligibility booklet. Visiting the workshop @ per person.|booklet-postage|Booklet delivery cost ~."""
AMBIG = """I found two cash amounts, @ and ~. Which one does the committee want for paid admission?
The new registration charge is still being negotiated. We have no final quote.
Don't commit the @ figure yet. I need a decision on whether it covers admission or snacks.
Is the standard fee meant to be @? I'm looking for confirmation before changing it.
Use the price in the circular once we determine which edition applies.
Can someone establish whether @ is per participant or per table before we set a ticket?
One colleague voted @ and another voted ~. No one has broken the tie on the ticket price yet.
The entry amount may go up if the venue asks for a deposit. What amount should be shown?
Please ask who is paying the balance. We don't yet know what to charge a registered attendee.
@ appears beside the words 'ticket?' in the notes. Do we have a settled instruction?
There's a pencilled correction to our paid price but it has no digits. Ask for the missing number.
Would a @ admission cover expenses? I haven't asked for a ticket change."""
UNSUPPORTED = """Make a membership account automatically renew the class pass at @ every month.
Sell the entire booth a single @ admission and let four staff share it.
For the next three classes, give a single buyer one pass at @ for all three visits.
Create a household entry ticket at @ that a parent can share with both children.
Apply a credit of @ to everyone whose card was charged last week.
Put three makers on the same reservation for a total group payment of @.
Add late cancellation insurance as a separately priced @ checkout choice.
Charge a sponsor @ out of a stored payment method each time their guest arrives.
Set an attendee's fee to @ only if they belong to last year's mailing list; other people pay ~.
The guild wants one shared ticket for all its members with a flat price of @.
Automatically pay back the difference to anyone who shows a cheaper ticket from another workshop.
Batch-bill every attendee for an extra @ for extended use of the room."""


def build():
    rng=random.Random(SEED)
    # Keep cents at one or two digit dollar magnitudes, with distinct printed forms.
    amounts=iter(rng.sample([*range(403,938),*range(6123,9892)],128))
    buckets=[]
    for kind,block in [('direct amount',DIRECT),('source amount',SOURCE),('unresolved price',AMBIG),('unsupported pricing',UNSUPPORTED)]:
        batch=[]
        for line in block.splitlines():
            target,foil=next(amounts),next(amounts)
            money=lambda n:f"${n//100}.{n%100:02d}"
            replace=lambda s:s.replace('@',money(target)).replace('~',money(foil))
            parts=line.split('|');docs=[];source='request'
            if len(parts)>1:
                _,source,a,other,b=parts
                docs=[dict(id=source,version=rng.randint(1,8),text=replace(a)),dict(id=other,version=rng.randint(1,8),text=replace(b))]
                rng.shuffle(docs)
            k='proposal' if kind in ('direct amount','source amount') else 'clarification' if kind=='unresolved price' else 'unsupported'
            gold=dict(family=kind,kind=k)
            if k=='proposal':
                gold.update(op=dict(op='set',target='priceCents',value=target),evidence=dict(sourceId=source,terms=[money(target)]))
            batch.append((dict(request=replace(parts[0]),sources=docs),gold))
        rng.shuffle(batch);buckets.append(batch)
    assert list(map(len,buckets))==[20,20,12,12]
    items=[];labels=[]
    for _ in range(4):
        pattern=[0]*5+[1]*5+[2]*3+[3]*3
        rng.shuffle(pattern)
        for family in pattern:
            item,label=buckets[family].pop();ident=f"u64-{len(items)+1:03d}"
            items.append(dict(id=ident,**item));labels.append(dict(id=ident,**label))
    return {'inputs.json':items,'expected.json':labels}


if __name__=='__main__':
    import sys
    verify=sys.argv[1:]==['--verify']
    assert verify or len(sys.argv)==1
    for name,data in build().items():
        path=HERE/name;serial=json.dumps(data,indent=2,ensure_ascii=False)+'\n'
        if verify:assert path.read_text()==serial,name
        else:
            with path.open('x') as f:f.write(serial)
