import type { createApp } from "../server/http.ts";
import type { TestContext } from "node:test";

export type Session = { roomId: string; token: string };
export type Body = Record<string, unknown>;

// Keep measurement evidence on the test runner's diagnostics channel.
export const observationPrefix = "intentforge-observation ";
export function observe(context: TestContext, caseId: string, values: Body) {
  context.diagnostic(observationPrefix + JSON.stringify({ caseId, values }));
}

export function createApi(app: ReturnType<typeof createApp>) {
  return async function api(
    path: string,
    body?: Body,
    session?: Session,
    key = crypto.randomUUID(),
    headers: Record<string, string> = {},
  ) {
    const r = await app.fetch(
      new Request("http://local" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
          ...(session ? { Authorization: "Bearer " + session.token } : {}),
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    );
    return { status: r.status, body: (await r.json()) as Record<string, any> };
  };
}
