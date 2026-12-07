#!/usr/bin/env node
/* =========================================================================
   BREAKPOINT · fetch_sportradar.mjs
   Pull a day's tennis matches from the Sportradar Tennis API v3 with YOUR
   key and print a slate already shaped for the Breakpoint engine — so you
   can paste it straight into the dashboard's "Paste data" tab.

   The published dashboard runs in a browser sandbox that cannot call
   Sportradar directly (cross-host requests are blocked), so this little
   script is the bridge. It runs on your own machine, where your key works.

   USAGE
     SPORTRADAR_API_KEY=xxxx  node fetch_sportradar.mjs 2026-12-07
     node fetch_sportradar.mjs 2026-12-07 --key xxxx --access trial
     node fetch_sportradar.mjs 2026-12-07 > slate.json      # save to a file

   WHAT IT FILLS
     Reliable from the schedule/summaries + rankings feeds:
       names · rank · surface · tournament · tier · round · indoor · (scores)
     Research fields the engine also uses (surfaceWinPct, last15, fatigue,
     serve stats, H2H, injuries) are NOT in the daily feed — they live in the
     per-competitor profile and H2H endpoints, and some aren't in Sportradar
     at all. The script leaves them blank; the dashboard's completeness meter
     then shows honestly how much it had, and you can top up the big ones by
     hand. Enriching ranks is automatic (--no-ranks to skip).

   Requires Node 18+ (global fetch). No dependencies.
   ========================================================================= */

const args = process.argv.slice(2);
const flag = (name, def = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const has  = (name) => args.includes(name);

const date    = args.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a)) || new Date().toISOString().slice(0, 10);
const KEY     = flag("--key", process.env.SPORTRADAR_API_KEY || "");
const ACCESS  = flag("--access", "trial");           // trial | production
const LANG    = flag("--lang", "en");
const WANT_RANKS = !has("--no-ranks");

if (!KEY) {
  console.error("No API key. Pass --key <key> or set SPORTRADAR_API_KEY.");
  process.exit(1);
}

const BASE = `https://api.sportradar.com/tennis/${ACCESS}/v3/${LANG}`;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function get(pathPart) {
  const url = `${BASE}/${pathPart}`;
  const res = await fetch(url, { headers: { accept: "application/json", "x-api-key": KEY } });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText} for ${pathPart}\n${body.slice(0, 300)}`);
  }
  return res.json();
}

/* Map Sportradar's surface wording → the engine's four buckets */
function surfaceOf(ev) {
  const raw = (ev?.sport_event_context?.venue?.surface
            || ev?.sport_event_context?.competition?.surface
            || ev?.sport_event_context?.season?.surface || "").toLowerCase();
  if (raw.includes("clay")) return "Clay";
  if (raw.includes("grass")) return "Grass";
  if (raw.includes("carpet")) return "Carpet";
  return "Hard";
}
/* Competition type/level → engine tier */
function tierOf(ev) {
  const name = (ev?.sport_event_context?.competition?.name || "").toLowerCase();
  const level = (ev?.sport_event_context?.competition?.level || "").toLowerCase();
  if (name.includes("grand slam") || /australian open|roland garros|wimbledon|us open/.test(name)) return "Grand Slam";
  if (name.includes("1000") || level.includes("m1000")) return name.includes("wta") ? "WTA 1000" : "Masters 1000";
  if (name.includes("500")) return name.includes("wta") ? "WTA 500" : "ATP 500";
  if (name.includes("250")) return name.includes("wta") ? "WTA 250" : "ATP 250";
  if (name.includes("finals")) return "Finals";
  if (name.includes("challenger")) return "Challenger";
  if (name.includes("itf")) return "ITF";
  return "Other";
}

async function main() {
  console.error(`→ pulling ${date} summaries (${ACCESS})…`);
  const data = await get(`schedules/${date}/summaries.json`);
  const summaries = data.summaries || [];
  console.error(`  ${summaries.length} events returned`);

  // optional: build a competitor-id → rank map from the rankings feed
  let rankBy = {};
  if (WANT_RANKS) {
    try {
      await sleep(1200); // be gentle with rate limits
      const rk = await get(`rankings.json`);
      for (const list of rk.rankings || [])
        for (const c of list.competitor_rankings || [])
          if (c.competitor?.id && c.rank != null) rankBy[c.competitor.id] = c.rank;
      console.error(`  ranks loaded for ${Object.keys(rankBy).length} players`);
    } catch (e) { console.error("  (rankings skipped: " + e.message.split("\n")[0] + ")"); }
  }

  const slate = [];
  for (const s of summaries) {
    const ev = s.sport_event;
    const comps = ev?.competitors || [];
    if (comps.length !== 2) continue;                       // singles only
    if (ev?.type && ev.type === "doubles") continue;
    const [a, b] = comps;
    const round = ev?.sport_event_context?.round?.name
              || (ev?.sport_event_context?.round?.number ? "Round " + ev.sport_event_context.round.number : "");
    slate.push({
      tournament: ev?.sport_event_context?.competition?.name || ev?.sport_event_context?.season?.name || "Event",
      tier: tierOf(ev),
      surface: surfaceOf(ev),
      round,
      indoor: /indoor/i.test(ev?.sport_event_context?.venue?.name || ""),
      players: [a, b].map(c => ({
        name: c.name || c.abbreviation || "Unknown",
        rank: rankBy[c.id] ?? null,
        // --- research fields to enrich from profile/H2H feeds or by hand ---
        surfaceWinPct: null, surfaceMatches: null, last15: null,
        fitnessPct: 1, injury: null,
        fatigue: {}, serve: {}, motivation: {}, h2hWins: 0,
      })),
    });
  }

  console.error(`✓ ${slate.length} singles matches shaped for Breakpoint. Paste the JSON below into the dashboard.`);
  process.stdout.write(JSON.stringify(slate, null, 2) + "\n");
}

main().catch(e => { console.error("✗ " + e.message); process.exit(1); });
