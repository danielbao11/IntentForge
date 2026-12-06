import { defineConfig, normalizePath } from "vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
export default defineConfig({
  root: "web",
  plugins: [
    {
      name: "publish-archived-evaluation",
      apply: "build",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "evaluation.pdf",
          source: readFileSync(
            resolve("docs/evidence/IntentForge-Evaluation-v1.0.2.pdf"),
          ),
        });
      },
    },
    {
      name: "serve-reviewed-walkthrough",
      apply: "serve",
      transformIndexHtml(html, context) {
        if (context.path === "/demo.html") {
          const review = normalizePath(resolve("docs/design/review"));
          return html.replaceAll(
            "../docs/design/review/",
            "/@fs/" + review + "/",
          );
        }
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    proxy: { "/api": { target: "http://127.0.0.1:8787", ws: true } },
  },
  esbuild: { jsx: "automatic" },
  build: {
    target: "es2022",
    outDir: "../dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve("web/index.html"),
        guided: resolve("web/guided.html"),
        demo: resolve("web/demo.html"),
      },
    },
  },
});
