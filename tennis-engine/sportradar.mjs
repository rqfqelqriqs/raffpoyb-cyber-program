/* =========================================================================
   BREAKPOINT · sportradar.mjs
   Shared enrichment core used by both the CLI (fetch_sportradar.mjs) and the
   local server (server.mjs). Pulls a day's matches from the Sportradar Tennis
   API v3 and returns a slate shaped + mostly researched for the engine.

   Auto-fills per player: rank, career surface win% + matches, last-15 form,
   head-to-head. Leaves fitnessPct/injury/weather/serve blank (not in the feed).

   buildSlate({ key, date, access, lang, max, delay, want, base, fetchImpl, log })
   ========================================================================= */

export const DEFAULT_WANT = { profile: true, form: true, h2h: true, ranks: true };
const num = (v) => (v === 0 || (v && isFinite(+v)) ? +v : null);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/* ---- surface normalisation (matches both feed wordings) ---- */
export function surfaceBucket(raw) {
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

/* ---- career surface win% from profile periods ---- */
export function surfaceWinFromProfile(profile, surface) {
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
export function formFromSummaries(summaries, competitorId, surface) {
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
  done.sort((a, b) => String(a.t).localeCompare(String(b.t)));
  const last15 = done.slice(-15).map(d => d.w).join("");
  const onSurf = done.filter(d => d.surf === surface);
  const surfPct = onSurf.length >= 5
    ? { pct: +(onSurf.filter(d => d.w === "W").length / onSurf.length).toFixed(3), matches: onSurf.length }
    : null;
  return { last15: last15 || null, surfPct };
}

/* ---- head-to-head wins from the versus feed ---- */
export function h2hFromVersus(versus, aId, bId) {
  const buckets = [versus?.last_meetings, versus?.last_meetings?.summaries, versus?.summaries, versus?.meetings]
    .find(x => Array.isArray(x)) || [];
  let a = 0, b = 0;
  for (const m of buckets) {
    const w = m?.sport_event_status?.winner_id || m?.winner_id;
    if (w === aId) a++; else if (w === bId) b++;
  }
  return { a, b, n: a + b };
}

/* ------------------------------ buildSlate ------------------------------- */
export async function buildSlate(opts = {}) {
  const key = opts.key;
  if (!key) throw new Error("missing API key");
  const date    = opts.date || new Date().toISOString().slice(0, 10);
  const access  = opts.access || "trial";
  const lang    = opts.lang || "en";
  const max     = Number.isFinite(opts.max) ? opts.max : 16;
  const delay   = Number.isFinite(opts.delay) ? opts.delay : 1300;
  const want    = Object.assign({}, DEFAULT_WANT, opts.want || {});
  const base    = opts.base || `https://api.sportradar.com/tennis/${access}/v3/${lang}`;
  const fetchImpl = opts.fetchImpl || fetch;
  const log     = opts.log || (() => {});
  let calls = 0;

  async function get(pathPart, tag) {
    const url = `${base}/${pathPart}`;
    for (let attempt = 0; attempt < 4; attempt++) {
      await sleep(attempt === 0 ? delay : delay * (attempt + 2));
      calls++;
      let res;
      try { res = await fetchImpl(url, { headers: { accept: "application/json", "x-api-key": key } }); }
      catch (e) { if (attempt === 3) throw e; continue; }
      if (res.status === 429) { log(`rate-limited, backing off (${tag})`); continue; }
      if (!res.ok) { const body = await res.text().catch(() => ""); throw new Error(`${res.status} ${res.statusText} for ${tag}: ${body.slice(0, 160)}`); }
      return res.json();
    }
    throw new Error(`gave up after rate-limit retries: ${tag}`);
  }
  const cache = new Map();
  const cachedGet = (p, tag) => { if (!cache.has(p)) cache.set(p, get(p, tag)); return cache.get(p); };

  log(`pulling ${date} (${access})…`);
  const day = await get(`schedules/${date}/summaries.json`, "schedule");
  let events = (day.summaries || []).filter(s => (s.sport_event?.competitors || []).length === 2 && s.sport_event?.type !== "doubles");
  log(`${events.length} singles found; enriching up to ${max}`);
  events = events.slice(0, max);

  let rankBy = {};
  if (want.ranks) {
    try {
      const rk = await get(`rankings.json`, "rankings");
      for (const list of rk.rankings || [])
        for (const c of list.competitor_rankings || [])
          if (c.competitor?.id && c.rank != null) rankBy[c.competitor.id] = c.rank;
      log(`ranks: ${Object.keys(rankBy).length} players`);
    } catch (e) { log("ranks skipped: " + e.message.split("\n")[0]); }
  }

  const slate = [];
  for (const [i, s] of events.entries()) {
    const ev = s.sport_event, surface = eventSurface(ev), [cA, cB] = ev.competitors;
    log(`[${i + 1}/${events.length}] ${cA.name} vs ${cB.name}`);
    const build = async (c) => {
      const p = { name: c.name || c.abbreviation || "Unknown", rank: rankBy[c.id] ?? null,
                  surfaceWinPct: null, surfaceMatches: null, last15: null,
                  fitnessPct: 1, injury: null, fatigue: {}, serve: {}, motivation: {}, h2hWins: 0 };
      try {
        if (want.profile) {
          const prof = await cachedGet(`competitors/${c.id}/profile.json`, "profile");
          const sw = surfaceWinFromProfile(prof, surface);
          if (sw) { p.surfaceWinPct = sw.pct; p.surfaceMatches = sw.matches; }
        }
        if (want.form) {
          const sum = await cachedGet(`competitors/${c.id}/summaries.json`, "summaries");
          const f = formFromSummaries(sum, c.id, surface);
          if (f.last15) p.last15 = f.last15;
          if (p.surfaceWinPct == null && f.surfPct) { p.surfaceWinPct = f.surfPct.pct; p.surfaceMatches = f.surfPct.matches; }
        }
      } catch (e) { log(`enrich ${c.name}: ${e.message.split("\n")[0]}`); }
      return p;
    };
    const a = await build(cA), b = await build(cB);
    if (want.h2h) {
      try { const v = await get(`competitors/${cA.id}/versus/${cB.id}/summaries.json`, "versus");
        const h = h2hFromVersus(v, cA.id, cB.id); a.h2hWins = h.a; b.h2hWins = h.b;
      } catch (e) { log(`h2h: ${e.message.split("\n")[0]}`); }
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

  const filled = (fn) => slate.filter(m => m.players.every(fn)).length;
  const report = {
    date, matches: slate.length, calls,
    filled: {
      rank: filled(p => p.rank != null),
      surfaceWin: filled(p => p.surfaceWinPct != null),
      form: filled(p => p.last15),
      h2h: slate.filter(m => m.players.some(p => p.h2hWins > 0)).length,
    },
  };
  log(`done · ${slate.length} matches · ${calls} calls`);
  return { slate, report };
}
