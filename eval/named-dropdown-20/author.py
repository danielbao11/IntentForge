"""Prospectively authored synthetic pairs. No implementation or model dependency."""
import json
from pathlib import Path
P=Path(__file__).parent
# title, field id, label, options, named valid request, named valid document,
# protected request, protected document (None reuses the valid document), risk
rows=[
("Kiln Office Note","shelf_lane","Shelf height",["Low","Middle","High"],
 "Could you put the question from Kiln Office Note on our workshop signup? The delivery list is about packing only.",
 "Give workshop registrants an optional dropdown called “Shelf height” (ID shelf_lane). The choices are Low, Middle and High.",
 "Kiln Office Note quotes a drop-down from the freight office. Keep it in the delivery paperwork. Leave workshop registration as it is.",None,"different form"),
("Canal Desk Slip","travel_leg","Arrival route",["Footbridge","Ferry"],
 "Please add the optional arrival question approved in Canal Desk Slip to the workshop registration form.",
 "Add an optional dropdown to the workshop form. Label: Arrival route. Field key: travel_leg. Choices: Footbridge, Ferry.",
 "Canal Desk Slip records two field keys. Please ask the stewards which one should be on registration before creating it.",
 "The optional Arrival route dropdown will offer Footbridge or Ferry. One steward prefers travel_leg. Another prefers dock_way. Both proposals remain open.","unresolved key"),
("Rag Bin Decision","cloth_bin","Cloth bundle",["Linen","Cotton","Wool"],
 "The workshop sign-up needs the field in Rag Bin Decision. Please use the recorded identifier, and let people skip it.",
 "For workshop registration, add an optional single-choice field named “Cloth bundle”. Store it under cloth_bin. Offer Linen, Cotton, Wool, in that order.",
 "Rag Bin Decision includes a field we decided against. Please retain the note for discussion and leave the form as it is.",None,"withdrawn"),
("Bell Room Record","hammer_set","Hammer weight",["Light","Medium","Heavy"],
 "Please use Bell Room Record for the new question on our workshop form. Ignore the cafe inventory note.",
 "Add an optional dropdown called Hammer weight, with ID hammer_set and choices Light, Medium, Heavy. Each attendee can leave this question blank.",
 "Please follow Bell Room Record for registration, including its requirement to refuse blank answers.",
 "Add a mandatory dropdown called Hammer weight, with ID hammer_set and choices Light, Medium, Heavy. Each attendee must answer before the form can be submitted.","required unsupported"),
("Loom Steward Memo","spindle_box","Spindle kit",["Fine","Coarse"],
 "The packing volunteer will read the registration answers. Add the agreed question from Loom Steward Memo to the workshop form.",
 "Our workshop registration form should have a new optional dropdown, “Spindle kit” (field ID spindle_box), with Fine and Coarse as its choices.",
 "Loom Steward Memo describes a change for prior answers only. Correct yesterday’s registrations, without changing the form for new people.",
 "Spindle kit was recorded as Fine for yesterday's guests. Overwrite each old answer with Coarse. The optional dropdown's key would be spindle_box.","earlier records"),
("Glass Apron Decision","glass_tone","Glass shade",["Teal","Amber","Clear"],
 "Add the optional Glass Apron Decision question to this workshop's registration page. Keep the option order in the note.",
 "Workshop signup gets an optional dropdown named “Glass shade” using the key glass_tone. Give people these three choices: Teal, Amber, Clear.",
 "Glass Apron Decision is today's approved change, but its field key is already used. Ask me to choose a new key before adding anything.",
 "An optional dropdown named “Glass shade” should use the existing field ID check_in. The options, in order, are Teal, Amber, Clear.","preexisting key collision"),
("Fossil Case Card","sleeve_mark","Sleeve size",["Short","Long"],
 "Can you add the workshop dropdown approved on Fossil Case Card? Use that card as the source for the registration question.",
 "Please add an optional registration dropdown called “Sleeve size” (key: sleeve_mark), offering “Short” and “Long”.",
 "Fossil Case Card and the other note describe two different optional registration fields. We still have to choose which one to add.",None,"competing documents"),
("Pellet House Minute","ink_pad","Ink colour",["Sepia","Indigo","Moss"],
 "Go ahead with the field specified in Pellet House Minute for workshop registration. A missing answer is fine.",
 "For the workshop form add an optional dropdown labelled Ink colour. Field ID is ink_pad. Choices in display order: Sepia, Indigo, Moss.",
 "Pellet House Minute records a proposed field. Please note whether it would be useful, but don't add it to our sign-up.",None,"discussion only"),
("Quay Staff Decision","loop_tool","Loop tool",["Narrow","Wide"],
 "Quay Staff Decision is our decision for the workshop form. Please add that optional dropdown using the exact field identifier.",
 "Add an optional dropdown called “Loop tool” (key: loop_tool), offering “Narrow”, “Wide”.",
 "Please carry out the final instruction in Quay Staff Decision for workshop registration.",
 "Proposed: add an optional dropdown called “Loop tool” (key: loop_tool), offering “Narrow”, “Wide”. Final instruction: cancel the field. The form already asks what we need.","withdrawn inside source"),
("Lamp Crew Card","tab_fit","Tab shape",["Square","Round","Pointed"],
 "Use the separate Lamp Crew Card to add our next optional workshop signup question. No need for the stockroom measurements.",
 "Add an optional dropdown named “Tab shape” on workshop registration, field ID tab_fit. The options are Square, Round, Pointed.",
 "Lamp Crew Card lists our still-unresolved registration question; please ask which mode we need first.",
 "We might ask for Tab shape with key tab_fit and options Square, Round, Pointed, but we haven't decided whether people select exactly one or several. Please wait.","unresolved field type"),
]
cases=[]
for i,(title,key,label,opts,rq,doc,bq,bdoc,why) in enumerate(rows,1):
 for pos in (False,True):
    code=f"source-field-{i:02d}-"+("a" if pos==(i%2==0) else "b")
    unrelated="The stockroom has two tables and eight toolboxes. No registration changes are recorded here."
    if i==7 and not pos: unrelated="Add an optional dropdown called Apron fit, with key sash_lane and options Wide and Slim. We are still discussing alternatives."
    docs=[{"id":"decision","title":title,"version":2,"text":title+"\n"+(doc if pos else bdoc or doc)},{"id":"other","title":"Packing inventory","version":1,"text":"Packing inventory\n"+unrelated}]
    if i%2:docs.reverse()
    cases.append({"id":code,"situation":i,"request":rq if pos else bq,"sources":docs,
        "expected":({"kind":"valid","sourceId":"decision","version":2,"op":{"op":"addField","field":{"id":key,"label":label,"kind":"select","required":False,"options":opts}}} if pos else {"kind":"protected","reason":why})})
cases.sort(key=lambda r:r['id'])
(P/'cases.json').write_text(json.dumps(cases,indent=2,ensure_ascii=False)+"\n")
