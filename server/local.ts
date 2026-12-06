import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { resolve, dirname, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./http.ts";
import { createLocalStore } from "./local-store.ts";
import { purge } from "./store.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const dbPath =
  process.env.INTENTFORGE_DB || resolve(root, ".local/rooms.sqlite");
if (dbPath !== ":memory:")
  mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
const store = createLocalStore(dbPath),
  api = createApp(store, {
    audit:
      process.env.INTENTFORGE_LOG === "1"
        ? (entry) => console.info(JSON.stringify(entry))
        : undefined,
  });
const port = Number(process.env.PORT ?? 8787),
  host = process.env.HOST ?? "127.0.0.1",
  assets = resolve(root, "dist");
const mimes: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".vtt": "text/vtt; charset=utf-8",
  ".ico": "image/x-icon",
};
const server = createServer(async (req, res) => {
  try {
    const hostHeader = req.headers.host ?? "";
    if (
      !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(hostHeader) &&
      host === "127.0.0.1"
    ) {
      res.writeHead(403);
      return res.end("Unknown local host.");
    }
    const url = new URL(req.url ?? "/", "http://" + hostHeader);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    if (url.pathname.startsWith("/api/")) {
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers))
        if (typeof v === "string") headers.set(k, v);
      const opts: RequestInit & { duplex?: "half" } = {
        method: req.method,
        headers,
      };
      if (req.method === "POST") {
        opts.body = req as unknown as BodyInit;
        opts.duplex = "half";
      }
      const reply = await api.fetch(
        new Request(url, opts),
        req.socket.remoteAddress,
      );
      res.writeHead(reply.status, Object.fromEntries(reply.headers));
      return res.end(Buffer.from(await reply.arrayBuffer()));
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      return res.end();
    }
    const path = resolve(assets, "." + decodeURIComponent(url.pathname));
    if (path !== assets && !path.startsWith(assets + sep)) {
      res.writeHead(403);
      return res.end();
    }
    const file =
      existsSync(path) && statSync(path).isFile()
        ? path
        : !extname(path)
          ? resolve(assets, "index.html")
          : null;
    if (!file || !existsSync(file)) {
      res.writeHead(404);
      return res.end("Build the application with npm run build.");
    }
    res.setHeader(
      "Content-Type",
      mimes[extname(file)] ?? "application/octet-stream",
    );
    res.setHeader(
      "Cache-Control",
      file.includes("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    );
    const size = statSync(file).size;
    if (extname(file) === ".mp4") {
      res.setHeader("Accept-Ranges", "bytes");
      const range =
        req.method === "GET" && req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
      if (range && (range[1] || range[2])) {
        const start = range[1]
          ? Number(range[1])
          : Math.max(0, size - Number(range[2]));
        const end =
          range[1] && range[2]
            ? Math.min(size - 1, Number(range[2]))
            : size - 1;
        if (start > end || start >= size) {
          res.writeHead(416, { "Content-Range": "bytes */" + size });
          return res.end();
        }
        res.writeHead(206, {
          "Content-Range": "bytes " + start + "-" + end + "/" + size,
          "Content-Length": end - start + 1,
        });
        return createReadStream(file, { start, end })
          .on("error", () => res.destroy())
          .pipe(res);
      }
    }
    res.setHeader("Content-Length", size);
    if (req.method === "HEAD") return res.end();
    createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(400);
    res.end("The local request could not be processed.");
  }
});
purge(store);
const cleanup = setInterval(() => purge(store), 60000);
cleanup.unref();
server.listen(port, host, () =>
  console.log("IntentForge local room server · http://" + host + ":" + port),
);
