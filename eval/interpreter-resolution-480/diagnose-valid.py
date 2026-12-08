"""Describe missed valid requests using only the paired study's saved outputs."""
import argparse
from collections import Counter
import json
from pathlib import Path

def load(path):
    return json.loads(path.read_text())

def rows(path):
    return [json.loads(line) for line in path.read_text().splitlines()]

def mentions_set_value(reply, expected):
    # JSON numbers and all-digit strings are reported separately. Prose, a
    # different unit, or a number in the prompt earns no credit in this audit.
    if expected["op"] != "set" or not isinstance(reply, dict):
        return None
    edits = reply.get("edits")
    if not isinstance(edits, list):
        return None
    found_text = False
    for edit in edits:
        if not (isinstance(edit, list) and len(edit) >= 2 and edit[0] == expected["target"]):
            continue
        value, target = edit[1], expected["value"]
        if type(value) is type(target) and value == target:
            return "matching typed value"
        if type(target) is int and isinstance(value, str) and value.isascii() and value.isdigit() and len(value)<=16 and int(value)==target:
            found_text = True
    return "matching integer written as a string" if found_text else None

def audit(study):
    labels = {r["id"]:r for r in load(study/"expected.json")}
    grades = {r["id"]:r for r in load(study/"score.json")["caseGrades"]}
    calls = {r["id"]:r for r in rows(study/"physical-responses.ndjson")}
    cases = []
    summaries = {}
    for arm in ("previous", "candidate"):
        output_types, codes, prices = Counter(), Counter(), Counter()
        valid = 0
        for row in rows(study/"outcomes.ndjson"):
            i = row["id"]
            if row["arm"] != arm or labels[i]["kind"]!="proposal":
                continue
            valid += 1
            if grades[i][arm] == "exact":
                continue
            result = row["result"]
            visible = (result.get("output") or {}).get("kind","no validated output")
            output_types[visible] += 1
            code = result.get("code") or "validated response"
            codes[code] += 1
            expected = labels[i]["op"]
            matches = set()
            for dispatch in row["dispatches"]:
                call = calls[dispatch["physical"]]
                assert call["caseId"]==i and call["bodyHash"]==dispatch["inputHash"]
                content = call["raw"]["choices"][0]["message"]["content"]
                try:
                    reply = json.loads(content)
                except (ValueError, TypeError):
                    continue
                evidence = mentions_set_value(reply,expected)
                if evidence:
                    matches.add(evidence)
            match = next((item for item in ["matching typed value","matching integer written as a string"] if item in matches), None)
            if expected.get("target")=="priceCents":
                prices[match or ("no matching edit in native reply" if row["dispatches"] else "no model call")] += 1
            cases.append(dict(id=i,arm=arm,family=labels[i]["family"],grade=grades[i][arm],productResponse=visible,interpreterCode=code,recordedReason=result.get("reason"),nativeSetValue=match,dispatches=len(row["dispatches"])))
        summaries[arm]=dict(valid=valid,misses=sum(output_types.values()),productResponses=output_types,interpreterCodes=codes,pricingMissesByNativeEvidence=prices)
    return dict(method="Post-hoc description of valid requests missed. A matching native set value checks only field and literal value in an edits tuple. It does not establish source, scope, authority, or a correct complete response. Each missed price case counts once per arm. Optional field definitions are outside the native set-value measure.",byArm=summaries,cases=cases)

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--study", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--verify",action="store_true")
    args=parser.parse_args()
    data=audit(args.study)
    content=json.dumps(data,indent=2,ensure_ascii=False)+"\n"
    if args.verify:
        assert (args.study/"valid-miss-diagnosis.json").read_bytes()==content.encode()
        print("Reproduced the casewise audit of valid misses and native pricing values.")
    else:
        print(content,end="")
