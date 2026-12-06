import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  root: "web",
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
