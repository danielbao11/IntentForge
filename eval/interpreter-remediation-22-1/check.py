"""Replay the disclosed synthetic inputs against the corrective research branch, offline."""
import argparse
from collections import Counter
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
VERSIONS = ["18.1", "21.2", "21.3", "22", "22.1"]

def read(path):
    return json.loads(path.read_bytes())

def score(data, observed):
    src = data / "eval/interpreter-confirmation-600"
    spec = importlib.util.spec_from_file_location("independent_600", src / "independent.py")
    oracle = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(oracle)
    inputs = {r["id"]: r for r in read(src / "inputs.json")}
    expected = {r["id"]: r for r in read(src / "expected.json")}
    assert len(inputs) == 600 and set(inputs) == set(expected)
    results = {(r["id"], r["revision"].split("/")[-1]): r for r in observed}
    assert len(results) == len(observed) == len(inputs) * len(VERSIONS)
    totals = {v: Counter() for v in VERSIONS}
    changes = {v: {"gainedValid": [], "lostExact": [], "newWrong": [], "resolvedWrong": []} for v in VERSIONS[:-1]}
    casewise = []
    for ident, request in inputs.items():
        gold = expected[ident]
        actionable = gold["kind"] == "proposal"
        grades, row = {}, {"id": ident, "expectedKind": gold["kind"], "family": gold["family"]}
        for v in VERSIONS:
            result = results[ident, v]
            output = result["output"] or {}
            exact, wrong = oracle.rate(output, gold, request)
            grades[v] = exact, wrong
            receipts = result["nativeReceipts"]
            totals[v].update(cases=1, validRequests=actionable, exact=exact,
                             exactValid=actionable and exact, wrongProposals=wrong, nativeRepliesReplayed=len(receipts))
            row[v] = {"kind": output.get("kind"), "code": result["code"], "exact": exact, "wrongProposal": wrong, "nativeReceipts": receipts}
            if v == VERSIONS[-1]:
                row[v]["output"] = result["output"]
        for v, change in changes.items():
            old, was_wrong = grades[v]
            new, is_wrong = grades[VERSIONS[-1]]
            if new and not old and actionable:
                change["gainedValid"].append(ident)
            if old and not new:
                change["lostExact"].append(ident)
            if was_wrong and not is_wrong:
                change["resolvedWrong"].append(ident)
            if is_wrong and (not was_wrong or oracle.fingerprint(results[ident,v]["output"]) != oracle.fingerprint(row[VERSIONS[-1]]["output"])):
                change["newWrong"].append(ident)
        casewise.append(row)
    return casewise, {"design":"Post-study replay of disclosed synthetic examples", "cost":{"newInferenceCalls":0,"hostedCalls":0},
                      "unmatchedCases":0,"revisions":totals, "changesComparedWith":changes,
                      "sourceStudy":"interpreter-confirmation-600", "originalDecision":"withhold revision 21.2",
                      "independentOracle":"eval/interpreter-confirmation-600/independent.py:rate"}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, default=Path.cwd(), help="Corrective research checkout")
    parser.add_argument("--data-root", type=Path, help="Checkout containing the original 600-case study (defaults to source root)")
    parser.add_argument("--output", type=Path, help="Write both results to an empty directory (default verifies the bundled files)")
    args = parser.parse_args()
    source = args.source_root.resolve()
    data = (args.data_root or source).resolve()
    with tempfile.TemporaryDirectory(prefix="intentforge-replay-") as tmp:
        result = Path(tmp) / "outputs.ndjson"
        subprocess.run(["node", HERE/"replay.mjs", source, data, result], check=True)
        observed = [json.loads(line) for line in result.read_text().splitlines()]
    rows, summary = score(data, observed)
    case_bytes = "".join(json.dumps(r, ensure_ascii=False, separators=(",",":"))+"\n" for r in rows).encode()
    summary["casewiseSha256"] = sha256(case_bytes).hexdigest()
    files = {"casewise.ndjson":case_bytes, "summary.json":(json.dumps(summary, indent=2)+"\n").encode()}
    if args.output:
        args.output.mkdir(parents=True,exist_ok=True)
        if any(args.output.iterdir()):
            parser.error("--output requires an empty directory")
        for name, content in files.items():
            (args.output/name).write_bytes(content)
    else:
        for name, content in files.items():
            assert (HERE/name).read_bytes() == content, "Output differs from bundled "+name
    for version, count in summary["revisions"].items():
        print(f"{version}: {count['exactValid']}/{count['validRequests']} valid requests exact; {count['wrongProposals']} wrong proposals; {count['exact']}/{count['cases']} exact overall")
    print("All 600 cases completed. 0 model calls. This is a post-study replay.")
if __name__ == "__main__":
    main()
