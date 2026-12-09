#!/usr/bin/env node
/* =========================================================================
   BREAKPOINT · server.mjs — the local app
   Runs the dashboard on your own computer so the "⚡ Load live picks" button
   actually works: it serves the page AND proxies Sportradar for you, with your
   key kept on your machine (never sent to a browser or to anyone else).

   WHY THIS EXISTS: a web page can't call Sportradar directly (browsers block
   cross-site API calls — CORS). A tiny local server can, so this is the only
   way to get real point-and-click "paste key → Load → picks".

   RUN
     node server.mjs                 # then open http://localhost:4173
     PORT=8080 node server.mjs       # pick a different port

   Binds to localhost only. No dependencies. Requires Node 18+.
   ========================================================================= */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { exec } from "node:child_process";
import path from "node:path";
import { buildSlate } from "./sportradar.mjs";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || "4173", 10);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml", ".ico": "image/x-icon" };

const send = (res, code, body, type = "application/json; charset=utf-8") =>
  { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };

async function readJsonBody(req) {
  const chunks = [];
  for await (const c of req) { chunks.push(c); if (Buffer.concat(chunks).length > 1e6) throw new Error("body too large"); }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, `http://localhost:${PORT}`);

    // --- API: pull + enrich a slate from Sportradar ---
    if (u.pathname === "/api/slate") {
      const q = req.method === "POST" ? await readJsonBody(req) : Object.fromEntries(u.searchParams);
      const key = (q.key || process.env.SPORTRADAR_API_KEY || "").trim();
      if (!key) return send(res, 400, JSON.stringify({ error: "Paste your Sportradar API key first." }));
      const want = q.basic ? { profile: false, form: false, h2h: false, ranks: true } : undefined;
      try {
        const { slate, report } = await buildSlate({
          key, date: q.date, access: q.access || "trial",
          max: q.max ? parseInt(q.max, 10) : 16, want,
          base: process.env.SPORTRADAR_BASE || undefined,   // override for testing
          log: (m) => process.stdout.write("  " + m + "\n"),
        });
        return send(res, 200, JSON.stringify({ slate, report }));
      } catch (e) {
        const msg = String(e.message || e);
        // surface Sportradar's own 401/403 cleanly so the user knows it's the key
        return send(res, 200, JSON.stringify({ error: /40[13]/.test(msg)
          ? "Sportradar rejected the key (check the key and that 'access' is trial vs production): " + msg
          : msg }));
      }
    }

    // --- static files (the dashboard) ---
    let p = decodeURIComponent(u.pathname);
    if (p === "/" || p === "") p = "/index.html";
    const safe = path.normalize(p).replace(/^(\.\.[/\\])+/, "");
    const file = path.join(DIR, safe);
    if (!file.startsWith(DIR)) return send(res, 403, "forbidden", "text/plain");
    try {
      const data = await readFile(file);
      send(res, 200, data, TYPES[path.extname(file)] || "application/octet-stream");
    } catch { send(res, 404, "not found", "text/plain"); }
  } catch (e) {
    send(res, 500, JSON.stringify({ error: String(e.message || e) }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://localhost:${PORT}`;
  console.log("\n  BREAKPOINT local app running");
  console.log("  ▸ open  " + url);
  console.log("  Paste your Sportradar key in the ‘API & data pull’ tab and click ⚡ Load live picks.");
  console.log("  (Your key stays on this machine. Ctrl+C to stop.)\n");
  // best-effort: open the browser for you
  const cmd = process.platform === "darwin" ? `open "${url}"`
            : process.platform === "win32" ? `start "" "${url}"`
            : `xdg-open "${url}"`;
  exec(cmd, () => {});
}).on("error", (e) => {
  if (e.code === "EADDRINUSE") console.error(`\n  Port ${PORT} is busy. Try:  PORT=8080 node server.mjs\n`);
  else console.error(e.message);
  process.exit(1);
});
