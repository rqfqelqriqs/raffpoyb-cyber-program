#!/usr/bin/env node
/* =========================================================================
   BREAKPOINT · fetch_sportradar.mjs  (CLI)
   Pull + enrich a day's matches and print a slate ready to paste into the
   dashboard's "Paste data" tab. Thin wrapper over sportradar.mjs.

   Most people won't need this — run `node server.mjs` instead for the
   point-and-click "paste key → Load → picks" experience. Use this CLI if you
   prefer a file you can pipe or save.

   USAGE
     export SPORTRADAR_API_KEY=xxxx
     node fetch_sportradar.mjs 2026-12-09 > slate.json
     node fetch_sportradar.mjs 2026-12-09 --access production --max 12
     node fetch_sportradar.mjs 2026-12-09 --basic            # skeleton only
     node fetch_sportradar.mjs 2026-12-09 --debug            # dump a raw feed sample

   FLAGS: --key K · --access trial|production · --lang L · --max N · --delay MS
          --basic · --no-profile · --no-form · --no-h2h · --no-ranks · --debug
   Requires Node 18+ (global fetch).
   ========================================================================= */
import { buildSlate } from "./sportradar.mjs";

const argv = process.argv.slice(2);
const flag = (n, d = null) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has  = (n) => argv.includes(n);
const BASIC = has("--basic");

const opts = {
  key: flag("--key", process.env.SPORTRADAR_API_KEY || ""),
  date: argv.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a)) || new Date().toISOString().slice(0, 10),
  access: flag("--access", "trial"),
  lang: flag("--lang", "en"),
  max: parseInt(flag("--max", "16"), 10),
  delay: parseInt(flag("--delay", "1300"), 10),
  want: {
    profile: !BASIC && !has("--no-profile"),
    form:    !BASIC && !has("--no-form"),
    h2h:     !BASIC && !has("--no-h2h"),
    ranks:   !has("--no-ranks"),
  },
  log: (m) => console.error("  " + m),
};
if (!opts.key) { console.error("No API key. Pass --key <key> or set SPORTRADAR_API_KEY."); process.exit(1); }

// optional raw-feed debug: wrap fetch to print the first body of each feed kind
if (has("--debug")) {
  const seen = {};
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const res = await real(url, init);
    const tag = /schedules\//.test(url) ? "schedule" : /rankings/.test(url) ? "rankings"
              : /\/versus\//.test(url) ? "versus" : /\/profile/.test(url) ? "profile"
              : /\/summaries/.test(url) ? "summaries" : "other";
    if (!seen[tag] && res.ok) { seen[tag] = 1; const clone = res.clone();
      clone.text().then(t => console.error(`\n--- DEBUG raw ${tag} ---\n${t.slice(0, 1600)}\n--- end ${tag} ---\n`)); }
    return res;
  };
}

try {
  const { slate, report } = await buildSlate(opts);
  console.error(`\n✓ ${report.matches} matches · ${report.calls} API calls`);
  console.error(`  filled — rank ${report.filled.rank}/${report.matches} · surfaceWin% ${report.filled.surfaceWin}/${report.matches} · form ${report.filled.form}/${report.matches} · h2h ${report.filled.h2h}/${report.matches}`);
  console.error(`  blank by design — fitnessPct, injury, weather, serve (add by hand where they matter)`);
  process.stdout.write(JSON.stringify(slate, null, 2) + "\n");
} catch (e) { console.error("✗ " + e.message); process.exit(1); }
