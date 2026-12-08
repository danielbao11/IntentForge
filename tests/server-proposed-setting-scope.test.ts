import assert from "node:assert/strict";
import test from "node:test";
import type { Output } from "../server/ai.ts";
import { proposedSettingScope } from "../server/proposed-setting-scope.ts";

function draft(
  target: "priceCents" | "freePlaces" | "title",
): Extract<Output, { kind: "proposal" }> {
  return {
    kind: "proposal",
    ops: [
      target === "title"
        ? { op: "set", target, value: "Replacement title" }
        : { op: "set", target, value: target === "freePlaces" ? 12 : 4800 },
    ],
    refs: [{ sourceId: "request", quote: "Original contributor request" }],
    interpretation: "Candidate workshop setting",
  };
}

test("a price for one booking cannot change the standing price", () => {
  const p = draft("priceCents");
  for (const request of [
    "Charge $48 on Rowan's paid stool-weaving booking only, and keep the posted class price as is.",
    "Charge $37 on Jess’s woodturning registration alone.",
    "Apply $20 to the subsidy and leave our standard workshop fee unchanged.",
  ])
    assert.equal(
      proposedSettingScope(request, p)?.kind,
      "unsupported",
      request,
    );
  for (const request of [
    "Charge $29 for all future bookings. Keep the old ticket price unchanged.",
    "Keep the partner workshop price as is. Raise this workshop's standard price to $40.",
    "The new title is “Keep the posted class price as is”.",
  ])
    assert.equal(proposedSettingScope(request, p), undefined, request);
});

test("preservation applies to the named allocation and respects its owner", () => {
  const p = draft("freePlaces");
  for (const request of [
    "Give each person at the milk paint workshop twelve free jars of chalk; don't change the workshop's seat allocation.",
    "Give everyone seven postcards. Keep our free-seat total the same.",
  ])
    assert.equal(proposedSettingScope(request, p)?.kind, "unsupported");
  for (const request of [
    "Make seven places free. Don't change the cost of the paper.",
    "Keep the other workshop's seat allocation intact. Give this workshop twelve free places.",
    "Don't change the old seat allocation records. Reserve twelve free places here.",
  ])
    assert.equal(proposedSettingScope(request, p), undefined, request);
});

test("a request to edit a registration question cannot rename the workshop from incidental text", () => {
  const request =
    "Update the booking question in Steam Tutor Card. Cabin Kit is an inventory of what we can lend.";
  assert.equal(
    proposedSettingScope(request, draft("title"))?.kind,
    "clarification",
  );
  assert.equal(
    proposedSettingScope(
      "Rename the workshop “Update the booking question”.",
      draft("title"),
    ),
    undefined,
  );
});
