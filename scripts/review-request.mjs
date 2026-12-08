import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import * as interpreter from "../server/ai.ts";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { versions } from "../server/model.ts";
import { reserveAttempt } from "../server/store.ts";
import {
  attemptReservation,
  bindingInput,
  checkBindingInput,
} from "../worker/model-input.ts";

const usage =
  "npm run review:request -- [--revision 23|23.1|23.2|23.3|23.3.1|23.4|23.4.1] [--source brief|access-note|cost-note | --note 'Source text'] [--local-model-port 18819] 'Your workshop request'";

function options() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean" },
      revision: { type: "string" },
      source: { type: "string" },
      note: { type: "string" },
      "local-model-port": { type: "string" },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  if (
    positionals.length !== 1 ||
    !positionals[0].trim() ||
    positionals[0].trim().length > 800
  )
    throw Error("Supply one workshop request of 1–800 characters.\n" + usage);
  if (
    values.note !== undefined &&
    (!values.note.trim() ||
      values.note.trim().length > 1600 ||
      values.source !== undefined)
  )
    throw Error(
      "Supply one note of 1–1,600 characters or choose an existing source.",
    );
  if (
    values.source !== undefined &&
    !["brief", "access-note", "cost-note"].includes(values.source)
  )
    throw Error("Available sources are brief, access-note and cost-note.");
  const revision =
    values.revision === undefined
      ? interpreter.PROMPT_REVISION
      : "workshop-interpreter/" + values.revision;
  if (
    !(
      revision === interpreter.PROMPT_REVISION ||
      (["23", "23.1", "23.2", "23.3", "23.3.1", "23.4", "23.4.1"].includes(
        values.revision,
      ) &&
        Object.values(interpreter).includes(revision))
    )
  )
    throw Error(
      "This checkout does not support that reviewer revision. Its default is " +
        interpreter.PROMPT_REVISION +
        ".",
    );
  const rawPort = values["local-model-port"];
  if (
    rawPort !== undefined &&
    (!/^[1-9]\d{0,4}$/.test(rawPort) || Number(rawPort) > 65535)
  )
    throw Error(
      "Use a port number from 1 to 65535. Only 127.0.0.1 is supported.",
    );
  return {
    request: positionals[0].trim(),
    note: values.note?.trim(),
    source: values.source || "brief",
    revision,
    port: rawPort === undefined ? undefined : Number(rawPort),
  };
}

async function localProvider(port, store) {
  // Same literal-loopback transport as the archived experiments. No URL,
  // redirect, proxy or credential can select a different destination.
  const { loopback } = await import("../eval/price-transfer-17/local.mjs");
  const models = await loopback(port, "/v1/models");
  const model = models.data?.[0]?.id;
  if (
    models.data?.length !== 1 ||
    typeof model !== "string" ||
    !model.trim() ||
    model.length > 200
  )
    throw Error("The local server must advertise exactly one model alias.");
  return {
    model,
    supportsReadbacks: true,
    checkInput: checkBindingInput,
    async reserve(room, actor) {
      reserveAttempt(store, room, actor, attemptReservation);
    },
    async run(system, context) {
      const reply = await loopback(port, "/v1/chat/completions", {
        ...bindingInput(system, context),
        model,
        seed: 2026120703,
        stream: false,
      });
      if (
        reply.model !== model ||
        reply.choices?.length !== 1 ||
        typeof reply.choices[0].message?.content !== "string"
      )
        throw Error(
          "The local reply did not match the requested model and response shape.",
        );
      const usage = {};
      if (Number.isSafeInteger(reply.usage?.prompt_tokens))
        usage.promptTokens = reply.usage.prompt_tokens;
      if (Number.isSafeInteger(reply.usage?.completion_tokens))
        usage.outputTokens = reply.usage.completion_tokens;
      return { text: reply.choices[0].message.content, usage };
    },
  };
}

async function run(opts) {
  const store = createLocalStore();
  try {
    const provider = opts.port
      ? await localProvider(opts.port, store)
      : undefined;
    const app = createApp(store, {
      mode: "local",
      interpreterRevision: opts.revision,
      provider,
    });
    let token, roomPath;
    async function call(path, body) {
      const req = new Request("http://127.0.0.1/api/" + path, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          ...(token && { Authorization: "Bearer " + token }),
          ...(body !== undefined && {
            "Content-Type": "application/json",
            "Idempotency-Key": randomUUID(),
          }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      const res = await app.fetch(req);
      return { status: res.status, body: await res.json() };
    }
    const created = await call("rooms", {});
    if (created.status !== 201)
      throw Error(
        created.body.error?.message || "Could not create a local room.",
      );
    token = created.body.token;
    roomPath = "rooms/" + created.body.roomId + "/";
    async function room(route, body) {
      const result = await call(roomPath + route, body);
      if (result.status >= 400)
        throw Error(result.body.error?.message || "Room request failed.");
      return result.body;
    }
    let source = opts.source;
    if (opts.note) {
      source = "reviewer-note";
      await room("source", {
        id: source,
        title: "Reviewer note",
        text: opts.note,
        version: 0,
      });
    }
    const before = await room("state");
    const outcome = await call(roomPath + "interpret", {
      request: opts.request,
      sourceIds: [source],
      baseHead: before.head,
      sourceVersions: versions(before, [source]),
    });
    const after = await room("state");
    const draft = after.proposals.find((p) => p.id === outcome.body.proposalId);
    if (draft && draft.author.id !== after.actor.id)
      throw Error("The returned draft belongs to a different contributor.");
    if (draft && draft.inference?.promptRevision !== opts.revision)
      throw Error("The room recorded a different interpreter revision.");
    const attempts = draft?.inference?.attempts || [];
    const preview =
      draft?.status === "pending"
        ? await room("preview", { proposalIds: [draft.id] })
        : undefined;
    const selectedSource = before.sources.find((s) => s.id === source);
    const stateUnchanged =
      before.head === after.head &&
      JSON.stringify(before.spec) === JSON.stringify(after.spec) &&
      before.dataVersion === after.dataVersion &&
      JSON.stringify(before.registrations) ===
        JSON.stringify(after.registrations) &&
      after.approvals.length === before.approvals.length;
    if (!stateUnchanged)
      throw Error("Interpreting the request changed accepted workshop state.");
    return {
      revision: opts.revision,
      request: opts.request,
      source: { title: selectedSource.title, version: selectedSource.version },
      status: draft?.status || "unavailable",
      httpStatus: outcome.status,
      method: attempts.length
        ? "Local loopback model attempted"
        : draft?.mode === "live"
          ? "No model attempt"
          : draft?.mode || "No interpretation",
      modelAttempts: attempts.map(({ outcome, reason, latencyMs, usage }) => ({
        outcome,
        reason,
        latencyMs,
        usage,
      })),
      ...(attempts.length && { modelReportedByLocalServer: provider?.model }),
      ...(draft && {
        contributor: { name: draft.author.name, role: draft.author.role },
        basedOnRevision: draft.baseHead,
        explanation: draft.interpretation,
        ...(draft.inference?.code && {
          interpretationCode: draft.inference.code,
        }),
        ops: draft.ops,
        citations: (draft.anchors || []).map((a) => ({
          source: after.sources.find((s) => s.id === a.sourceId)?.title,
          version: draft.sourceVersions[a.sourceId],
          quote: a.quote,
        })),
      }),
      ...(preview && {
        preview: { balanceCents: preview.witness.balanceCents },
      }),
      ...(outcome.body.error && { error: outcome.body.error.code }),
      ...(outcome.body.error?.code === "ai_unavailable" && {
        next: "For requests that need inference, start llama-server locally and pass --local-model-port PORT.",
      }),
      accepted: {
        head: after.head,
        unchanged: stateUnchanged,
        capacity: after.spec.capacity,
        freePlaces: after.spec.freePlaces,
        paidTicketCents: after.spec.priceCents,
        expenseCents: after.spec.expenseCents,
        registrations: after.registrations.length,
      },
    };
  } finally {
    store.close();
  }
}

try {
  const opts = options();
  if (opts) {
    const result = await run(opts);
    console.log(JSON.stringify(result, null, 2));
    if (result.httpStatus >= 400 || result.status === "error")
      process.exitCode = 1;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
