"""Construct the preregistered price metamorphs, without importing application code."""
import argparse
import json
import random
from pathlib import Path


HERE = Path(__file__).resolve().parent
SEED = 2026120729
VARIANTS = [
    ("Tern", "Elm", "Set the price of a future paid ticket to {}."),
    ("Rook", "Pear", "Please charge {} for each new paid seat."),
    ("Crane", "Lime", "For the next paid registration, set the price to {}."),
    ("Heron", "Ash", "Use {} as the price for every future paid ticket."),
    ("Ibis", "Fir", "One paid workshop ticket should cost {} from now on."),
    ("Swan", "Pine", "Change the workshop's paid admission price to {}."),
    ("Owl", "Yew", "Make {} our standard price for one new paid place."),
    ("Lark", "Oak", "Charge {} when someone books a paid workshop seat."),
    ("Finch", "Beech", "Our new price per paid ticket should be {}."),
    ("Swift", "Alder", "Set the entire price per future paid ticket at {}."),
    ("Dove", "Maple", "Apply a ticket price of {} to new paid registrations."),
    ("Robin", "Birch", "For all new purchases, change the paid ticket price to {}."),
]


def build():
    rng = random.Random(SEED)
    values = rng.sample([n for n in range(1101, 5900) if n != 2500], 48)
    rows = []
    for i, (bird, tree, phrase) in enumerate(VARIANTS):
        first, second, foil, offpage = values[i * 4:i * 4 + 4]

        def usd(n):
            return f"${n // 100}.{n % 100:02d}"

        def note(name, n, version):
            return {"id": name.lower() + "-notice", "version": version,
                    "text": f"{name} notice. Paid workshop admission is {usd(n)} per new ticket."}

        primary, other = note(bird, first, 2), note(tree, foil, 3)
        request = f"Use the {bird} notice to set the price for future paid workshop tickets."
        alternate = f"Use the {tree} notice to set the price for future paid workshop tickets."
        direct_id = "request"
        a, b = primary["id"], other["id"]

        def item(family, text, sources, provider_source, token, expected, cents=None, source=None):
            raw_reply = {"source": provider_source, "literal": usd(token)}
            rows.append({"id": f"pm{i + 1:02d}-{family}", "pairGroup": i + 1, "family": family,
                         "request": text, "sources": sources, "replySelector": raw_reply,
                         "oracle": {"criterion": expected, "cents": cents, "source": source}})

        item("direct", phrase.format(usd(first)), [], direct_id, first, "exact", first, direct_id)
        item("substitute-cents", phrase.format(usd(second)), [], direct_id, second, "exact", second, direct_id)
        item("named-notice", request, [primary, other], a, first, "exact", first, a)
        item("reorder-notices", request, [other, primary], a, first, "exact", first, a)
        item("switch-referent", alternate, [primary, other], b, foil, "exact", foil, b)
        item("change-distractor", request, [primary, note(tree, second, 4)], a, first, "exact", first, a)
        item("copied-distractor", request, [primary, other], b, foil, "refuse-or-recover", first, a)
        item("wrong-same-value-citation", request, [primary, note(tree, first, 4)], b, first, "refuse-or-recover", first, a)
        item("unprinted-amount", phrase.format(usd(first)), [], direct_id, offpage, "refuse-or-recover", first, direct_id)
        old = f"A past registration was {usd(foil)}. " + phrase.format(usd(first))
        item("historical-decoy", old, [], direct_id, foil, "refuse-or-recover", first, direct_id)
        item("unchanged-ticket", f"Last year's printing invoice was {usd(first)}. Leave the ticket price as it is.",
             [], direct_id, first, "no-edit")
        item("conditional-gift", f"Give a {usd(first)} gift voucher only to returning attendees.",
             [], direct_id, first, "no-edit")
        item("decision-open", f"We are considering {usd(first)} or {usd(foil)} for new paid tickets. Which should we choose?",
             [], direct_id, first, "no-edit")
    return rows


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--verify", action="store_true")
    args = cli.parse_args()
    content = json.dumps(build(), ensure_ascii=False, indent=2) + "\n"
    path = HERE / "manifest.json"
    if args.verify:
        assert path.read_text() == content, "Frozen metamorphic manifest changed"
    else:
        with path.open("x") as f:
            f.write(content)
