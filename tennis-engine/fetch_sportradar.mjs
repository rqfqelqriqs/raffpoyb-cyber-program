#!/usr/bin/env node
/* =========================================================================
   BREAKPOINT · fetch_sportradar.mjs  (enriched auto-pull)
   Pull a day's tennis matches from the Sportradar Tennis API v3 with YOUR
   key and print a slate already shaped — and mostly RESEARCHED — for the
   Breakpoint engine. Paste the output into the dashboard's "Paste data" tab.

   It auto-fills, per player, from these v3 feeds:
     • rank                       ← rankings.json
     • surfaceWinPct / matches    ← competitors/{id}/profile       (career, this surface)
     • last15 (recent form)       ← competitors/{id}/summaries     (30 most recent)
     • h2hWins                    ← competitors/{id1}/versus/{id2}/summaries
   Left blank (not in Sportradar's tennis feed): fitnessPct, injury, weather,
   serve stats — add those by hand where they matter. The dashboard's
   completeness meter shows exactly what was and wasn't filled.

   USAGE
     export SPORTRADAR_API_KEY=xxxx
     node fetch_sportradar.mjs 2026-12-09 > slate.json
     node fetch_sportradar.mjs 2026-12-09 --access production --max 12
     node fetch_sportradar.mjs 2026-12-09 --basic           # skeleton only (few calls)
     node fetch_sportradar.mjs 2026-12-09 --no-h2h --delay 1500
     node fetch_sportradar.mjs 2026-12-09 --debug           # dump 1 raw object of each feed

   FLAGS
     --key K        API key (else $SPORTRADAR_API_KEY)
     --access A     trial | production            (default trial)
     --lang L       language code                 (default en)
     --max N        cap matches enriched          (default 16; trial keys are throttled)
     --delay MS     pause between calls            (default 1300)
     --basic        skeleton only (names/rank/surface/round) — fewest calls
     --no-profile   skip career surface win%
     --no-form      skip recent-form last15
     --no-h2h       skip head-to-head
     --no-ranks     skip rank enrichment
     --debug        print one raw sample of each feed to stderr (to fix field paths)

   CALL BUDGET  (why --max exists)
     full enrich ≈ 1 (day) + 1 (ranks) + per match: 2×profile + 2×summaries + 1×h2h
     → ~5 calls/match. 16 matches ≈ 80 calls. Trial keys are ~1 QPS and have a
     monthly quota — start small, raise --max once it works.

   Requires Node 18+ (global fetch). No dependencies.
   ========================================================================= */

const argv = process.argv.slice(2);
const flag = (n, d = null) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has  = (n) => argv.includes(n);

const date   = argv.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a)) || new Date().toISOString().slice(0, 10);
const KEY    = flag("--key", process.env.SPORTRADAR_API_KEY || "");
const ACCESS = flag("--access", "trial");
const LANG   = flag("--lang", "en");
const MAX    = parseInt(flag("--max", "16"), 10);
const DELAY  = parseInt(flag("--delay", "1300"), 10);
const BASIC  = has("--basic");
const DO = {
  profile: !BASIC && !has("--no-profile"),
  form:    !BASIC && !has("--no-form"),
  h2h:     !BASIC && !has("--no-h2h"),
  ranks:   !has("--no-ranks"),
};
const DEBUG = has("--debug");
const dbgSeen = {};

if (!KEY) { console.error("No API key. Pass --key <key> or set SPORTRADAR_API_KEY."); process.exit(1); }

const BASE = `https://api.sportradar.com/tennis/${ACCESS}/v3/${LANG}`;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let calls = 0;

async function get(pathPart, { tag } = {}) {
  const url = `${BASE}/${pathPart}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(attempt === 0 ? DELAY : DELAY * (attempt + 2)); // throttle + backoff
    calls++;
    let res;
    try { res = await fetch(url, { headers: { accept: "application/json", "x-api-key": KEY } }); }
    catch (e) { if (attempt === 3) throw e; continue; }
    if (res.status === 429) { console.error(`  …rate-limited, backing off (${tag || pathPart})`); continue; }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`${res.status} ${res.statusText} for ${tag || pathPart}\n${body.slice(0, 200)}`);
    }
    const json = await res.json();
    if (DEBUG && tag && !dbgSeen[tag]) { dbgSeen[tag] = true; console.error(`\n--- DEBUG raw ${tag} ---\n${JSON.stringify(json, null, 2).slice(0, 1800)}\n--- end ${tag} ---\n`); }
    return json;
  }
  throw new Error(`gave up after rate-limit retries: ${tag || pathPart}`);
}

/* ---- surface normalisation (match both feed wordings) ---- */
function surfaceBucket(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("clay")) return "Clay";
  if (s.includes("grass")) return "Grass";
  if (s.includes("carpet")) return "Carpet";
  if (s.includes("hard")) return "Hard";
  return null;
}
function eventSurface(ev) {
  const ctx = ev?.sport_event_context || {};
  return surfaceBucket(ctx.venue?.surface || ctx.competition?.surface || ctx.season?.surface) || "Hard";
}
function tierOf(ev) {
  const name = (ev?.sport_event_context?.competition?.name || "").toLowerCase();
  const level = (ev?.sport_event_context?.competition?.level || "").toLowerCase();
  if (/grand slam|australian open|roland garros|wimbledon|us open/.test(name)) return "Grand Slam";
  if (name.includes("1000") || level.includes("m1000")) return name.includes("wta") ? "WTA 1000" : "Masters 1000";
  if (name.includes("500")) return name.includes("wta") ? "WTA 500" : "ATP 500";
  if (name.includes("250")) return name.includes("wta") ? "WTA 250" : "ATP 250";
  if (name.includes("finals")) return "Finals";
  if (name.includes("challenger")) return "Challenger";
  if (name.includes("itf")) return "ITF";
  return "Other";
}

/* ---- derive career surface win% from the profile periods block ---- */
function surfaceWinFromProfile(profile, surface) {
  const periods = profile?.periods || profile?.competitor?.periods || [];
  let played = 0, won = 0;
  for (const p of periods) {
    const surfaces = p.surfaces || p.surface || [];
    for (const s of (Array.isArray(surfaces) ? surfaces : [surfaces])) {
      if (surfaceBucket(s.type || s.surface) !== surface) continue;
      const st = s.statistics || s;
      const mp = num(st.matches_played ?? st.competitions_played);
      const mw = num(st.matches_won ?? st.competitions_won);
      if (mp != null) played += mp;
      if (mw != null) won += mw;
    }
  }
  return played > 0 ? { pct: +(won / played).toFixed(3), matches: played } : null;
}

/* ---- recent form (last 15, oldest→newest) from competitor summaries ---- */
function formFromSummaries(summaries, competitorId, surface) {
  const list = summaries?.summaries || [];
  const done = [];
  for (const s of list) {
    const ev = s.sport_event, stt = s.sport_event_status || {};
    const status = (stt.status || stt.match_status || "").toLowerCase();
    const winner = stt.winner_id;
    if (!winner || !/ended|closed|complete/.test(status || "ended")) continue;
    const comps = ev?.competitors || [];
    if (!comps.some(c => c.id === competitorId)) continue;
    done.push({ t: ev?.start_time || ev?.scheduled || "", w: winner === competitorId ? "W" : "L", surf: eventSurface(ev) });
  }
  done.sort((a, b) => String(a.t).localeCompare(String(b.t)));          // oldest → newest
  const last15 = done.slice(-15).map(d => d.w).join("");
  // fallback recent-surface win% if profile gave nothing
  const onSurf = done.filter(d => d.surf === surface);
  const surfPct = onSurf.length >= 5
    ? { pct: +(onSurf.filter(d => d.w === "W").length / onSurf.length).toFixed(3), matches: onSurf.length, recent: true }
    : null;
  return { last15: last15 || null, surfPct };
}

/* ---- head-to-head wins from the versus feed ---- */
function h2hFromVersus(versus, aId, bId) {
  const buckets = [versus?.last_meetings, versus?.last_meetings?.summaries, versus?.summaries, versus?.meetings]
    .find(x => Array.isArray(x)) || [];
  let a = 0, b = 0;
  for (const m of buckets) {
    const w = m?.sport_event_status?.winner_id || m?.winner_id;
    if (w === aId) a++; else if (w === bId) b++;
  }
  return { a, b, n: a + b };
}

const num = (v) => (v === 0 || (v && isFinite(+v)) ? +v : null);
const cache = new Map();
const cachedGet = (path, tag) => { const k = path; if (!cache.has(k)) cache.set(k, get(path, { tag })); return cache.get(k); };

async function main() {
  console.error(`→ ${date}  access=${ACCESS}  enrich=${BASIC ? "basic" : Object.entries(DO).filter(([, v]) => v).map(([k]) => k).join("+")}  max=${MAX}`);
  const day = await get(`schedules/${date}/summaries.json`, { tag: "schedule" });
  let events = (day.summaries || []).filter(s => (s.sport_event?.competitors || []).length === 2 && s.sport_event?.type !== "doubles");
  console.error(`  ${events.length} singles found; enriching up to ${MAX}`);
  events = events.slice(0, MAX);

  let rankBy = {};
  if (DO.ranks) {
    try {
      const rk = await get(`rankings.json`, { tag: "rankings" });
      for (const list of rk.rankings || [])
        for (const c of list.competitor_rankings || [])
          if (c.competitor?.id && c.rank != null) rankBy[c.competitor.id] = c.rank;
      console.error(`  ranks: ${Object.keys(rankBy).length} players`);
    } catch (e) { console.error("  (ranks skipped: " + e.message.split("\n")[0] + ")"); }
  }

  const slate = [];
  for (const [i, s] of events.entries()) {
    const ev = s.sport_event;
    const surface = eventSurface(ev);
    const [cA, cB] = ev.competitors;
    console.error(`  [${i + 1}/${events.length}] ${cA.name} vs ${cB.name}`);

    const build = async (c) => {
      const p = { name: c.name || c.abbreviation || "Unknown", rank: rankBy[c.id] ?? null,
                  surfaceWinPct: null, surfaceMatches: null, last15: null,
                  fitnessPct: 1, injury: null, fatigue: {}, serve: {}, motivation: {}, h2hWins: 0 };
      try {
        if (DO.profile) {
          const prof = await cachedGet(`competitors/${c.id}/profile.json`, "profile");
          const sw = surfaceWinFromProfile(prof, surface);
          if (sw) { p.surfaceWinPct = sw.pct; p.surfaceMatches = sw.matches; }
        }
        if (DO.form) {
          const sum = await cachedGet(`competitors/${c.id}/summaries.json`, "summaries");
          const f = formFromSummaries(sum, c.id, surface);
          if (f.last15) p.last15 = f.last15;
          if (p.surfaceWinPct == null && f.surfPct) { p.surfaceWinPct = f.surfPct.pct; p.surfaceMatches = f.surfPct.matches; }
        }
      } catch (e) { console.error(`     (enrich ${c.name}: ${e.message.split("\n")[0]})`); }
      return p;
    };

    const a = await build(cA), b = await build(cB);

    if (DO.h2h) {
      try {
        const v = await get(`competitors/${cA.id}/versus/${cB.id}/summaries.json`, { tag: "versus" });
        const h = h2hFromVersus(v, cA.id, cB.id);
        a.h2hWins = h.a; b.h2hWins = h.b;
      } catch (e) { console.error(`     (h2h: ${e.message.split("\n")[0]})`); }
    }

    const round = ev.sport_event_context?.round?.name
              || (ev.sport_event_context?.round?.number ? "Round " + ev.sport_event_context.round.number : "");
    slate.push({
      datetime: ev.start_time || ev.scheduled || null,
      tournament: ev.sport_event_context?.competition?.name || ev.sport_event_context?.season?.name || "Event",
      tier: tierOf(ev), surface, round,
      indoor: /indoor/i.test(ev.sport_event_context?.venue?.name || ""),
      players: [a, b],
    });
  }

  // honest completeness summary
  const filled = (k) => slate.filter(m => m.players.every(p => k(p))).length;
  console.error(`\n✓ ${slate.length} matches · ${calls} API calls`);
  console.error(`  filled — rank: ${filled(p => p.rank != null)}/${slate.length}` +
                `  surfaceWin%: ${filled(p => p.surfaceWinPct != null)}/${slate.length}` +
                `  form: ${filled(p => p.last15)}/${slate.length}` +
                `  h2h: ${slate.filter(m => m.players.some(p => p.h2hWins > 0)).length}/${slate.length}`);
  console.error(`  blank by design — fitnessPct, injury, weather, serve (add by hand where they matter)`);
  if (DEBUG) console.error(`  (debug: raw samples above — if a field came back empty, check its path against them)`);
  process.stdout.write(JSON.stringify(slate, null, 2) + "\n");
}

main().catch(e => { console.error("✗ " + e.message); process.exit(1); });
