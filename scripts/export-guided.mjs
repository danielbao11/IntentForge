// Build a single HTML file that runs the proof sheet directly from disk.
import { build } from "vite";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const destination = process.argv[2];
if (!destination) throw new Error("Supply the output HTML path.");
const workshop = new URL(process.argv[3] || "http://127.0.0.1:8787/");
if (
  !["http:", "https:"].includes(workshop.protocol) ||
  workshop.username ||
  workshop.password
)
  throw new Error("Supply an HTTP workshop origin without credentials.");
const [bundle] = await build({
  configFile: false,
  esbuild: { jsx: "automatic" },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    write: false,
    target: "es2022",
    cssCodeSplit: false,
    lib: {
      entry: resolve("web/guided/proof.tsx"),
      formats: ["iife"],
      name: "IntentForgeProof",
    },
  },
});
const code = bundle.output.find((item) => item.type === "chunk").code;
const css = bundle.output.find((item) => item.fileName.endsWith(".css")).source;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${workshop.origin}/"><title>IntentForge workshop budget calculator</title><style>${css}</style></head><body><div id="proof"></div><script>${code.replaceAll("</script", "<\\/script")}</script></body></html>`;
await writeFile(destination, html);
