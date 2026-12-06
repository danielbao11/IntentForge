import assert from "node:assert/strict";
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from "node:worker_threads";
import { createApp } from "../server/http.ts";
import { createLocalStore } from "../server/local-store.ts";
import { createApi, type Body, type Session } from "./authority-client.ts";

type Command =
  | { session: Session; endpoint: string; body: Body }
  | { session?: never; endpoint: "/api/rooms"; body: Body };
type Reply = Awaited<ReturnType<ReturnType<typeof createApi>>>;

// The ordinary async test client runs handlers on a single event loop. Each
// racer opens its own connection. For a cold bootstrap, synchronize before opening SQLite.
export async function raceRoomCommands(
  path: string,
  commands: Command[],
  retry = false,
): Promise<Reply[]> {
  const gate = new Int32Array(new SharedArrayBuffer(4));
  const workers: Worker[] = [];
  let ready = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const replies = commands.map((command) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { path, command, gate, retry },
      });
      workers.push(worker);
      return new Promise<Reply>((resolve, reject) => {
        let reply: Reply | undefined;
        worker.on("message", (message: "ready" | Reply) => {
          if (message !== "ready") {
            reply = message;
          } else if (++ready === commands.length) {
            Atomics.store(gate, 0, 1);
            Atomics.notify(gate, 0);
          }
        });
        worker.once("error", reject);
        worker.once("exit", (code) => {
          if (code === 0 && reply) resolve(reply);
          else
            reject(new Error("SQLite racer exited without a reply: " + code));
        });
      });
    });
    return await Promise.race([
      Promise.all(replies),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("SQLite race timed out")),
          30_000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
    await Promise.all(workers.map((worker) => worker.terminate()));
  }
}

if (!isMainThread) {
  const { command, path, gate, retry } = workerData as {
    command: Command;
    path: string;
    gate: Int32Array;
    retry: boolean;
  };
  function startTogether() {
    parentPort!.postMessage("ready");
    assert.notEqual(Atomics.wait(gate, 0, 0, 15_000), "timed-out");
  }
  const { session, endpoint, body } = command;
  if (!session) startTogether();
  const store = createLocalStore(path);
  try {
    const api = createApi(createApp(store));
    const key = crypto.randomUUID();
    const route = session
      ? "/api/rooms/" + session.roomId + "/" + endpoint
      : endpoint;
    const send = () => api(route, body, session, key);
    if (session) startTogether();
    const reply = await send();
    if (retry) assert.deepEqual(await send(), reply);
    parentPort!.postMessage(reply);
  } finally {
    store.close();
  }
}
