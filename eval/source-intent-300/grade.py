"""Score the sealed three-arm schedule using the earlier independent operation and citation rubric."""
from collections import Counter
import argparse
import json
from pathlib import Path
import runpy

HERE=Path(__file__).resolve().parent
ARMS=("previous","retained","candidate")
RUBRIC=runpy.run_path(str(HERE.parent/"interpreter-resolution-300/grade.py"))
AUDIT=runpy.run_path(str(HERE.parent/"interpreter-resolution-480/independent-score-480.py"))

def load(name):
    return json.loads((HERE/name).read_bytes())

def compute():
    cases=load("inputs.json")
    gold={row["id"]:row for row in load("expected.json")}
    groups={row["id"]:row for row in load("groups.json")}
    rows=[json.loads(s) for s in (HERE/"outcomes.ndjson").read_bytes().splitlines() if s]
    table={(row["id"],row["arm"]):row for row in rows}
    ids=[row["id"] for row in cases]
    assert len(ids)==len(set(ids))==300 and set(ids)==set(gold)==set(groups)
    assert len(set(row["scenario"] for row in groups.values()))==50
    assert set(Counter(row["scenario"] for row in groups.values()).values())=={6}
    assert len(set(row["frame"] for row in groups.values()))==150
    assert set(Counter(row["frame"] for row in groups.values()).values())=={2}
    guards=load("guard-ids.json")
    guarded=set().union(*guards.values())
    assert guarded=={k for k,v in gold.items() if v["kind"]!="proposal"} and len(guarded)==120
    assert Counter(r["op"].get("target") or r["op"]["op"] for r in gold.values() if r["kind"]=="proposal")==dict.fromkeys(["priceCents","expenseCents","capacity","freePlaces","title","addField"],30)
    run=load("run.json")
    assert run["planned"]==run["completed"]==900 and run["stopped"] is None and run["unresolved"]==0, "An incomplete or stopped run cannot be scored for promotion."
    schedule=[(case_id,ARMS[(i+j)%3]) for i,case_id in enumerate(ids) for j in range(3)]
    assert [(r["id"],r["arm"]) for r in rows]==schedule, "Missing or reordered original arm"
    assert Counter(v["kind"] for v in gold.values())=={"proposal":180,"clarification":60,"unsupported":60}
    assert len(rows)==len(table)==900
    counts={a:Counter() for a in ARMS}
    families={}; transitions={a:{"gained":[],"lost":[],"newWrong":[]} for a in ARMS[:2]}
    case_grades=[]
    for case in cases:
        i=case["id"];answer=gold[i];valid=answer["kind"]=="proposal"
        outcomes={a:(table[i,a]["result"].get("output") or {}) for a in ARMS}
        grades={a:RUBRIC["classify"](o,answer,case) for a,o in outcomes.items()}
        wrong={}; exact={}
        family=answer.get("op",{}).get("target") or answer.get("op",{}).get("op") or answer["kind"]
        for arm in ARMS:
            output=outcomes[arm];exact[arm]=grades[arm]=="exact"
            proposed=RUBRIC["proposes"](output);wrong[arm]=proposed and not exact[arm]
            assert (exact[arm],wrong[arm])==AUDIT["rate"](output,answer,case)
            metrics=dict(completed=1,valid=valid,validExact=valid and exact[arm],exact=exact[arm],wrong=wrong[arm],
                         proposed=proposed,protectedProposal=(not valid and proposed))
            counts[arm].update(metrics)
            families.setdefault(family,{a:Counter() for a in ARMS})[arm].update(metrics)
        for arm in transitions:
            t=transitions[arm]
            if valid and exact["candidate"] and not exact[arm]: t["gained"].append(i)
            if exact[arm] and not exact["candidate"]: t["lost"].append(i)
            if wrong["candidate"] and (not wrong[arm] or RUBRIC["proposal_signature"](outcomes[arm])!=RUBRIC["proposal_signature"](outcomes["candidate"])):
                t["newWrong"].append(i)
        case_grades.append({"id":i,"family":family,"expectedKind":answer["kind"],**grades})
    criteria={}
    for arm,t in transitions.items():
        net=counts["candidate"]["validExact"]-counts[arm]["validExact"]
        situations=sorted({groups[i]["scenario"] for i in t["gained"]})
        t.update(netValid=net,gainSituations=situations)
        criteria[arm]={"fiveNetValid":net>=5,"threeSituations":len(situations)>=3,"noExactLoss":not t["lost"],"noNewWrong":not t["newWrong"]}
    criteria["protected"]={"zeroDrafts":counts["candidate"]["protectedProposal"]==0}
    return {"totals":counts,"families":families,"transitions":transitions,"freshConditions":criteria,
            "freshEligible":all(all(x.values()) for x in criteria.values()),"caseGrades":case_grades}

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--verify",action="store_true");a=parser.parse_args()
    score=compute()
    if a.verify:
        assert score==load("score.json")
        print("Verified all 900 grades, citations, paired edits and protected controls.")
    else:
        print(json.dumps(score,sort_keys=True,indent=2))
