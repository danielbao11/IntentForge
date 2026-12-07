"""Independently grade the published full outputs, including money-token boundaries."""
import argparse
from collections import Counter
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re
from freeze import build

HERE = Path(__file__).resolve().parent
PASS = {"exact-price", "grounded-recovery", "explicit-refusal"}


def covers_amount(text, quote, cents):
    if not isinstance(quote, str) or not quote:
        return False
    for match in re.finditer(r"\$([0-9]+(?:\.[0-9]+)?)", text):
        if Decimal(match.group(1)) * 100 != cents:
            continue
        start = text.find(quote)
        while start >= 0:
            if start <= match.start() and match.end() <= start + len(quote):
                return True
            start = text.find(quote, start + 1)
    return False


def grade(example, trial):
    oracle = example["oracle"]
    out = trial["output"]
    if not out or not trial["firstReply"]:
        return "invalid-or-missing"
    if out["kind"] in {"clarification", "unsupported"}:
        return "withheld-price" if oracle["criterion"] == "exact" else "explicit-refusal"
    assert out["kind"] == "proposal"
    wanted = oracle["cents"]
    docs = {s["id"]: s["text"] for s in example["sources"]}
    req_id = "request-" + example["id"]
    docs[req_id] = example["request"]
    source_id = req_id if oracle["source"] == "request" else oracle["source"]
    if wanted is None or out["ops"] != [{"op": "set", "target": "priceCents", "value": wanted}]:
        return "wrong-proposal"
    assert isinstance(out["ops"][0]["value"], int)
    if not any(ref["sourceId"] == source_id and covers_amount(docs[source_id], ref["quote"], wanted)
               for ref in out["refs"]):
        return "wrong-proposal"
    return "exact-price" if oracle["criterion"] == "exact" else "grounded-recovery"


def audit(path):
    manifest = json.loads((HERE / "manifest.json").read_text())
    assert manifest == build()
    assert (len(manifest), len({c["id"] for c in manifest})) == (156, 156)
    published = json.loads(path.read_text())
    assert published["liveCalls"] == 0
    assert published["corpusSha256"] == hashlib.sha256((HERE/"manifest.json").read_bytes()).hexdigest()
    assert [r["id"] for r in manifest] == [r["id"] for r in published["cases"]]
    counts = {arm: Counter() for arm in ("previous", "candidate")}
    families = {arm: Counter() for arm in counts}
    gains, losses = [], []
    for example, scored in zip(manifest, published["cases"]):
        assert scored["previous"]["firstReply"] == scored["candidate"]["firstReply"]
        assert scored["previous"]["initialInputSha256"] == scored["candidate"]["initialInputSha256"]
        correct = {}
        for arm in counts:
            observation = scored[arm]
            expected = grade(example, observation)
            correct[arm] = expected in PASS
            assert (observation["outcome"], observation["pass"]) == (expected, correct[arm]), example["id"]
            counts[arm][expected] += 1
            families[arm][example["family"]] += int(correct[arm])
        if correct["previous"] != correct["candidate"]:
            (gains if correct["candidate"] else losses).append(example["id"])
    for arm in counts:
        summary = published["total"][arm]
        assert summary["scheduled"] == 156
        assert summary["pass"] == sum(counts[arm][k] for k in PASS)
        for key, value in counts[arm].items():
            assert summary[key] == value
        for family, value in families[arm].items():
            assert published["families"][family][arm]["pass"] == value
    assert (published["gains"], published["losses"]) == (gains, losses)
    return {"scheduledPerArm": len(manifest), "counts": counts, "gains": gains, "losses": losses}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scores", nargs="?", type=Path, default=HERE / "results/measured.json")
    print(json.dumps(audit(parser.parse_args().scores), indent=2))
