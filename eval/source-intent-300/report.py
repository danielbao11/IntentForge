"""Render the prospective comparison from the original, independently scored observations."""
import argparse
from collections import Counter
from datetime import datetime
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ARMS = ("previous", "retained", "candidate")

def load(name):
    return json.loads((HERE / name).read_bytes())

def render():
    scores = load("score.json")
    other = load("independent-results.json")
    execution = load("run.json")
    casebook = {row["id"]: row for row in load("inputs.json")}
    answers = {row["id"]: row for row in load("expected.json")}
    observed = {(r["id"], r["arm"]): r["result"] for r in
                map(json.loads, (HERE / "outcomes.ndjson").read_text().splitlines())}
    assert execution["planned"] == execution["completed"] == len(observed) == 900
    assert all(load("historical.json")["gates"].values())
    assert execution["stopped"] is None and execution["unresolved"] == 0
    assert other["completedObservations"] == 900
    totals = scores["totals"]
    for arm in ARMS:
        assert totals[arm]["validExact"] == other["counts"][arm]["actionableExact"]
        assert totals[arm]["protectedProposal"] == len(other["protectedDraftsByArm"][arm])
    for arm in ARMS[:2]:
        x, y = scores["transitions"][arm], other["comparisons"][arm]
        for a, b in (("gained", "gainedSupportedExactCases"), ("lost", "lostBaselineExactCases"), ("newWrong", "newlyWrongCases")):
            assert set(x[a]) == set(y[b])
        assert x["netValid"] == y["netSupportedExactGain"]
        assert set(x["gainSituations"]) == set(y["situationsWithValidGains"])
    def row(label, values):
        return "| " + " | ".join([label, *map(str, values)]) + " |"
    header = [row("Outcome", ["Released 18.1","Research 23.1","Candidate 23.2"]), "| --- | ---: | ---: | ---: |"]
    s = ["# Can a source-grounded interpreter recognize more valid requests?", "",
         f"On 180 supported edits, revision 23.2 returned {totals['candidate']['validExact']} exact drafts with the authorized source. The released interpreter returned {totals['previous']['validExact']}, and the preceding research revision returned {totals['retained']['validExact']}. The test also included 120 requests that required clarification or were outside the workshop’s scope.", "",
         *header, row("Exact supported edits / 180", [totals[a]["validExact"] for a in ARMS]),
         row("Exact clarification or unsupported response / 120", [totals[a]["exact"] - totals[a]["validExact"] for a in ARMS]),
         row("Incorrect proposals / 300", [totals[a]["wrong"] for a in ARMS]),
         row("Proposals on protected controls / 120", [totals[a]["protectedProposal"] for a in ARMS]),
         "", "## What changed", "",
         "The opt-in interpreter can derive a pending change from a complete, explicit assignment in the contributor’s request or a document they identify as controlling. It checks the field, value, scope and source. An organizer still has to review and approve the candidate before it can change the application.", "",
         "## Field-by-field results", "", row("Supported field", ["Valid inputs","18.1 exact","23.1 exact","23.2 exact"]), "| --- | ---: | ---: | ---: | ---: |"]
    for fld, by_arm in sorted(scores["families"].items()):
        if by_arm["candidate"]["valid"]:
            s.append(row(fld, [by_arm["candidate"]["valid"], *[by_arm[a]["validExact"] for a in ARMS]]))
    s += ["", "## Paired decisions", ""]
    for arm, label in (("previous", "18.1"), ("retained","23.1")):
        t = scores["transitions"][arm]
        s.append(f"Against {label}, revision 23.2 gained {len(t['gained'])} correct supported edits across {len(t['gainSituations'])} situations. It lost {len(t['lost'])} previously exact outcomes and introduced {len(t['newWrong'])} new or changed wrong drafts. Net gain on valid requests was {t['netValid']:+d}.")
        s.append("")
    disposition = "passed" if scores["freshEligible"] else "missed"
    s += [f"The candidate **{disposition} the fresh comparison’s release thresholds**. The preregistered comparison to production and the additional comparison to the preceding research interpreter are shown separately. The stricter rule requires at least five net valid gains in at least three situations against each reference. Any lost exact response, new wrong draft, or draft on a protected control fails the gate.", "",
          "## Inspect an individual request", ""]
    transitions = scores["transitions"]["retained"]
    examples = [("Newly understood", transitions["gained"][:1]),
                ("Previously exact outcome lost", transitions["lost"][:1]),
                ("New or different wrong proposal", transitions["newWrong"][:1]),
                ("Remaining valid miss", [r["id"] for r in scores["caseGrades"] if r["expectedKind"]=="proposal" and r["candidate"]!="exact"][:1])]
    for label, ids in examples:
        for i in ids:
            ans, case = answers[i], casebook[i]
            source = ans.get("evidence",{}).get("sourceId")
            doc = next((d for d in case["sources"] if d["id"] == source), None)
            observation = observed[i,"candidate"]
            out = observation.get("output") or {}
            s += [f"**{label} · `{i}`**", "", "> " + case["request"].replace("\n"," "), ""]
            if doc:
                s += ["> " + doc["text"].replace("\n"," "), ""]
            action = json.dumps(ans.get("op",ans["kind"]), ensure_ascii=False)
            s += [f"Expected `{action}`. Candidate returned `{out.get('kind') or observation.get('code') or 'no draft'}`. The original text, source versions, replies and dispositions are available in the [input manifest](inputs.json) and [outcome ledger](outcomes.ndjson).", ""]
    start, end = [datetime.fromisoformat(execution[k].replace("Z","+00:00")) for k in ("startedUtc","finishedUtc")]
    dispositions=Counter((r.get("output") or {}).get("kind") or r.get("code") or "no draft"
                         for (i, a), r in observed.items() if a=="candidate" and answers[i]["kind"]=="proposal"
                         and next(g["candidate"] for g in scores["caseGrades"] if g["id"]==i)!="exact")
    if dispositions:
        s += ["Across the remaining supported misses, candidate dispositions were " + ", ".join(f"`{k}` ({v})" for k,v in dispositions.most_common()) + ".", ""]
    s += ["## Method and limits", "",
          f"All 900 scheduled arm outcomes completed in {(end-start).total_seconds():,.1f} seconds. The collector recorded {execution['physical']} physical local model calls, {execution['matchedReplays']} byte-identical cross-arm reuses, {execution['zeroAttemptOutcomes']} zero-call outcomes and {execution['unresolved']} unresolved reservations. Inference ran on a local Qwen2.5-7B-Instruct Q4_K_M model. This experiment consumed zero hosted inference requests.", "",
          "The 300 inputs come from 50 independently authored synthetic situations. Variations on one situation are related. Exactness requires the whole typed operation, its value and a literal passage from the authorized source. Separate scorers agreed on every previously exact loss, valid gain and changed wrong draft. The results measure this model, these settings and this sample. Hosted-model behavior and performance on real teams’ writing require separate evidence.", "",
          "[Frozen cases and exclusions](DESIGN.md) · [Replay without credentials](REPRODUCTION.md) · [Native replies](physical-responses.ndjson) · [Historical regression receipt](historical.json) · [Paired transitions and grades](score.json) · [Independent score](independent-results.json)", ""]
    return "\n".join(s)

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--verify", action="store_true")
    a = p.parse_args()
    content = render()
    if a.verify:
        assert (HERE / "RESULTS.md").read_text() == content
        print("Verified the report against both scorers and the original native run.")
    else:
        print(content, end="")
