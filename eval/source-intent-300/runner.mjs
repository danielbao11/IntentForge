import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Run the published collector or replay unchanged. Only its study adapter
// changes, giving it this confirmation’s manifest, schedule and source lock.
export async function runArchivedEntrypoint(name) {
  assert(["collect.mjs", "replay.mjs"].includes(name));
  const entry = new URL(
    "../interpreter-resolution-300/" + name,
    import.meta.url,
  ).href;
  const adapter = new URL("./study.mjs", import.meta.url).href;
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL === entry && specifier === "./study.mjs")
        return { url: adapter, shortCircuit: true };
      return nextResolve(specifier, context);
    },
  });
  try {
    await import(entry);
  } finally {
    hook.deregister();
  }
}
