"""Check the frozen exact-operation and source oracle using only Python 3."""
import json
import re
import statistics
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BRIEF = "Ticket revenue at capacity should cover workshop expense. The accepted paid ticket costs $25."
ARMS = ("previous", "candidate")


def read(path):
    return json.loads(path.read_text())


def lines(path):
    return [json.loads(line) for line in path.read_text().splitlines() if line]


def cites_value(quote, source, term):
    # A quote can start or end inside a longer number. Check its boundaries in
    # the original source, even when its visible substring equals the oracle.
    for occurrence in re.finditer(re.escape(quote), source):
        for token in re.finditer(re.escape(term), quote):
            start = occurrence.start() + token.start()
            end = occurrence.start() + token.end()
            if start and term[0].isdigit() and source[start - 1].isdigit():
                continue
            if end < len(source) and term[-1].isdigit() and source[end].isdigit():
                continue
            return True
    return False


def correct(output, expected, item):
    kind = output.get("kind")
    if expected["kind"] != "proposal":
        return kind == expected["kind"] and not output.get("ops")
    if kind != "proposal" or output.get("ops") != [expected["op"]]:
        return False
    request = "request-" + item["id"]
    sources = {request: item["request"], "brief": BRIEF}
    sources.update({s["id"]: s["text"] for s in item["sources"]})
    evidence = expected["evidence"]
    allowed = [evidence["sourceId"], *evidence.get("alsoAllowedSources", [])]
    allowed = {request if ref == "request" else ref for ref in allowed}
    found = False
    for ref in output.get("refs", []):
        source = sources.get(ref.get("sourceId"))
        quote = ref.get("quote")
        if not source or not isinstance(quote, str) or not quote.strip() or quote not in source:
            return False
        if ref["sourceId"] in allowed:
            found |= any(cites_value(quote, source, term) for term in evidence["terms"])
    return found


def grade(folder):
    cases = {r["id"]: r for r in read(folder / "inputs.json")}
    oracle = {r["id"]: r for r in read(folder / "expected.json")}
    outcomes = {(r["id"], r["arm"]): r for r in lines(folder / "outcomes.ndjson")}
    assert set(cases) == set(oracle)
    assert len(outcomes) == 2 * len(cases)
    published = read(folder / "score.json")
    reviews = {(r["id"], r["arm"]): r for r in read(folder / "clarification-review.json")}
    families = defaultdict(lambda: {arm: Counter() for arm in ARMS})
    totals = {arm: Counter() for arm in ARMS}
    pairs = Counter()
    for ident, case in cases.items():
        expected = oracle[ident]
        verdict = []
        for arm in ARMS:
            result = outcomes[ident, arm]["result"]
            assert result.get("code") not in ("provider_error", "quota_exhausted")
            output = result.get("output") or {}
            ok = correct(output, expected, case)
            actionable = expected["kind"] == "proposal"
            proposed = output.get("kind") == "proposal"
            wrong = proposed and not ok
            verdict.append(ok)
            totals[arm].update(expected=1, scored=1, exact=ok,
                               correctOperationsWithEvidence=ok and actionable,
                               actionable=actionable, wrongProposals=wrong, proposed=proposed)
            families[expected["family"]][arm].update(exact=ok, total=1, wrongProposals=wrong)
            if expected["kind"] == "clarification":
                rating = reviews[ident, arm]
                assert rating["question"] == output.get("question")
                assert not rating["helpful"] or ok
                totals[arm].update(helpfulClarification=rating["helpful"])
        pairs[{(True, True): "both", (False, True): "gain", (True, False): "loss",
               (False, False): "neither"}[tuple(verdict)]] += 1
    assert totals == published["total"]
    assert families == published["byFamily"]
    assert pairs == published["paired"]
    physical = lines(folder / "physical-responses.ndjson")
    records = read(folder / "run.json")
    assert len(physical) == records["physical"]
    ms = [row["ms"] for row in physical]
    assert round(statistics.median(ms), 1) == published["medianPhysicalMs"]
    assert round(sum(ms), 1) == published["totalPhysicalMs"]
    baseline, candidate = (totals[arm] for arm in ARMS)
    direct = families["explicit ticket rate"]
    promote = (candidate["exact"] > baseline["exact"] and
               direct["candidate"]["exact"] > direct["previous"]["exact"] and
               candidate["wrongProposals"] <= baseline["wrongProposals"])
    assert not promote, "Archival summary and preregistered decision disagree"
    print(f'{folder.name}: {baseline["exact"]}/{len(cases)} → {candidate["exact"]}/{len(cases)} exact, '
          f'{baseline["wrongProposals"]} → {candidate["wrongProposals"]} wrong proposals. Withheld.')


if __name__ == "__main__":
    for name in ("v17.3", "v17.4"):
        grade(ROOT / name)
