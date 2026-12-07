/* =========================================================================
   BREAKPOINT — Tennis Outcome Engine
   engine.js  ·  the model (pure, no DOM, no side effects)
   -------------------------------------------------------------------------
   Everything the engine does is explainable. Each match is reduced to a
   single Elo-style number D (the net rating edge toward player A, in Elo
   points). D is the sum of:

        D = (baseA - baseB)                     ← ranking, the anchor
          + confidence * Σ ( weight_f · delta_f )   ← the adjustments

   and the win probability is the standard Elo expectation:

        P(A beats B) = 1 / (1 + 10^(-D / 400))

   Every delta_f is a signed number of Elo points pulling the match toward
   A (+) or B (-). That is what the dashboard draws as a tug-of-war, and
   what the written read-out quotes. Nothing is hidden in a black box.

   Grounding: a surface-aware Elo expectation is the public method that
   tracks the betting market best (~75% straight-up on strong matchups;
   FiveThirtyEight's hard-court blend is 0.71 overall + 0.29 surface Elo).
   We don't reproduce a full historical Elo database in the browser — we
   build a per-match composite rating from the inputs you feed it, anchored
   on ranking and adjusted by the same factors a bettor researches by hand.
   ========================================================================= */

export const VERSION = "1.4.0";

/* ---- research-informed default factor weights (importance 0..2) -------- */
export const DEFAULT_WEIGHTS = {
  surface:  1.00,   // court mastery on this surface — the heaviest real signal
  form:     1.00,   // recent results (last N), recency-weighted
  injury:   1.10,   // fitness / knocks — can be decisive
  fatigue:  0.90,   // freshness: rest days, recent match & set load
  serve:    0.80,   // serve + return quality from match stats
  h2h:      0.70,   // head-to-head (noisy, so held below 1)
  urgency:  0.55,   // stakes / motivation / round importance
  weather:  0.50,   // conditions × playing style (outdoor only)
};

export const FACTOR_LABELS = {
  surface: "Surface mastery",
  form:    "Recent form",
  injury:  "Fitness & injuries",
  fatigue: "Freshness / fatigue",
  serve:   "Serve & return",
  h2h:     "Head-to-head",
  urgency: "Stakes & urgency",
  weather: "Conditions fit",
};

/* tournament tier → how much the stakes can amplify a motivation gap */
export const TIER_WEIGHT = {
  "Grand Slam": 1.0, "Masters 1000": 0.85, "WTA 1000": 0.85,
  "ATP 500": 0.65, "WTA 500": 0.65, "ATP 250": 0.5, "WTA 250": 0.5,
  "Olympics": 0.95, "Finals": 0.95, "United Cup": 0.6, "Davis Cup": 0.7,
  "Challenger": 0.4, "ITF": 0.3, "Exhibition": 0.15, "Other": 0.5,
};

/* ------------------------------- helpers -------------------------------- */
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const num = (v, d = null) => (v === 0 || (v && isFinite(+v)) ? +v : d);
const pct = (v) => { // accept 0..1 or 0..100
  const n = num(v);
  if (n === null) return null;
  return n > 1.5 ? n / 100 : n;
};

/** Map an ATP/WTA ranking to a base Elo-style rating.
 *  rank 1 ≈ 2100, 10 ≈ 1800, 32 ≈ 1650, 100 ≈ 1500, 300 ≈ 1360. */
export function baseRatingFromRank(rank) {
  const r = clamp(num(rank, 150), 1, 2000);
  return clamp(2100 - 130 * Math.log(r), 1250, 2150);
}

/** Parse a form string like "WWLWWLW" (left = oldest → right = newest).
 *  Returns recency-weighted win rate + trailing streak (+win / -loss). */
export function parseForm(raw) {
  if (typeof raw !== "string") return null;
  const seq = raw.toUpperCase().replace(/[^WL]/g, "");
  if (!seq.length) return null;
  const n = seq.length;
  let num_ = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.6 + 0.4 * (n === 1 ? 1 : i / (n - 1)); // newer matches weigh more
    den += w;
    if (seq[i] === "W") num_ += w;
  }
  // trailing streak
  let streak = 0; const last = seq[n - 1];
  for (let i = n - 1; i >= 0 && seq[i] === last; i--) streak++;
  return { winPct: num_ / den, n, streak: last === "W" ? streak : -streak, seq };
}

/* ----------------------------- normaliser ------------------------------- */
/* Accepts our native schema, a loose single-match object, or a Sportradar-
   ish summary, and returns a canonical match. Missing fields get neutral
   defaults; `completeness` records how much real signal we actually had. */
export function normalizePlayer(p = {}) {
  const form = parseForm(p.last15 ?? p.form ?? p.formRaw);
  const fatigue = p.fatigue || {};
  const serve = p.serve || {};
  const motivation = p.motivation || {};
  return {
    name: (p.name || p.player || "Unknown").toString().trim() || "Unknown",
    rank: num(p.rank ?? p.ranking, null),
    seed: num(p.seed, null),
    surfaceWinPct: pct(p.surfaceWinPct ?? p.surfaceWin ?? p.surface_win_pct),
    surfaceMatches: num(p.surfaceMatches ?? p.surface_matches, null),
    formWinPct: form ? form.winPct : pct(p.formWinPct),
    formStreak: form ? form.streak : num(p.formStreak, null),
    formRaw: form ? form.seq : null,
    formN: form ? form.n : null,
    fitnessPct: pct(p.fitnessPct ?? p.fitness) ?? 1,
    injury: (p.injury && String(p.injury).trim()) || null,
    fatigue: {
      daysRest: num(fatigue.daysRest ?? p.daysRest, null),
      matchesLast14: num(fatigue.matchesLast14 ?? p.matchesLast14, null),
      setsLast14: num(fatigue.setsLast14 ?? p.setsLast14, null),
      minutesLast7: num(fatigue.minutesLast7 ?? p.minutesLast7, null),
      retiredRecently: !!(fatigue.retiredRecently ?? p.retiredRecently),
    },
    serve: {
      acePct: pct(serve.acePct),
      firstServeWonPct: pct(serve.firstServeWonPct ?? serve.firstWonPct),
      bpSavedPct: pct(serve.bpSavedPct),
      returnPtsWonPct: pct(serve.returnPtsWonPct ?? serve.returnWonPct),
    },
    motivation: {
      defendingPoints: !!motivation.defendingPoints,
      careerStakes: num(motivation.careerStakes, null), // 0..10
    },
    h2hWins: num(p.h2hWins ?? p.h2h, 0) || 0,
  };
}

export function normalizeMatch(raw = {}) {
  const players = raw.players || [raw.a || raw.playerA, raw.b || raw.playerB];
  const a = normalizePlayer(players[0] || {});
  const b = normalizePlayer(players[1] || {});
  const w = raw.weather || {};
  const odds = raw.odds
    ? { a: num(raw.odds.a ?? raw.odds[0], null), b: num(raw.odds.b ?? raw.odds[1], null) }
    : null;
  return {
    id: raw.id || `${a.name}-${b.name}`.replace(/\s+/g, "_").toLowerCase(),
    meta: {
      tournament: raw.tournament || raw.event || "Unnamed event",
      tier: raw.tier || "Other",
      surface: (raw.surface || "Hard"),
      round: raw.round || "",
      datetime: raw.datetime ?? raw.startTime ?? raw.scheduled ?? raw.date ?? null,
      indoor: !!raw.indoor,
      weather: {
        tempC: num(w.tempC ?? w.temp, null),
        windKph: num(w.windKph ?? w.wind, null),
        humidity: num(w.humidity, null),
        condition: w.condition || null,
        session: w.session || null,
      },
    },
    a, b,
    odds: odds && (odds.a || odds.b) ? odds : null,
  };
}

/* --------------------------- the factor deltas -------------------------- */
/* Each returns { delta (Elo pts, + favours A), note, have (bool had data) } */

function fSurface(a, b) {
  if (a.surfaceWinPct == null || b.surfaceWinPct == null)
    return { delta: 0, have: false, note: "No surface win-rate supplied." };
  let d = (a.surfaceWinPct - b.surfaceWinPct) * 260;
  // experience bonus: knowing the surface deeply is worth a touch more
  const expA = a.surfaceMatches != null ? Math.log(1 + a.surfaceMatches) : null;
  const expB = b.surfaceMatches != null ? Math.log(1 + b.surfaceMatches) : null;
  if (expA != null && expB != null) d += (expA - expB) * 7;
  d = clamp(d, -175, 175);
  const lead = d >= 0 ? a : b;
  const la = Math.round((a.surfaceWinPct) * 100), lb = Math.round((b.surfaceWinPct) * 100);
  return {
    delta: d, have: true,
    note: `${lead.name} is stronger here — ${la}% vs ${lb}% career on this surface.`,
  };
}

function fForm(a, b) {
  if (a.formWinPct == null || b.formWinPct == null)
    return { delta: 0, have: false, note: "No recent-form data supplied." };
  let d = (a.formWinPct - b.formWinPct) * 220;
  // streak nudges (hot / cold)
  if (a.formStreak != null) d += clamp(a.formStreak, -5, 5) * 4;
  if (b.formStreak != null) d -= clamp(b.formStreak, -5, 5) * 4;
  d = clamp(d, -140, 140);
  const parts = [];
  const fa = Math.round((a.formWinPct) * 100), fb = Math.round((b.formWinPct) * 100);
  parts.push(`form ${fa}% vs ${fb}% over the recent window`);
  const hot = [a, b].find((p) => (p.formStreak || 0) >= 3);
  if (hot) parts.push(`${hot.name} on a ${Math.abs(hot.formStreak)}-match win streak`);
  return { delta: d, have: true, note: cap(parts.join("; ")) + "." };
}

function fH2H(a, b) {
  const ha = a.h2hWins || 0, hb = b.h2hWins || 0;
  if (ha + hb === 0) return { delta: 0, have: false, note: "No prior meetings on record." };
  const d = clamp(Math.tanh((ha - hb) / 3) * 70, -70, 70);
  const lead = ha >= hb ? a : b;
  return { delta: d, have: true, note: `${lead.name} leads the head-to-head ${Math.max(ha, hb)}–${Math.min(ha, hb)}.` };
}

function freshness(p) {
  // higher = fresher. Start at 0, subtract load, add rest (to a point).
  let s = 0, had = false;
  const f = p.fatigue;
  if (f.matchesLast14 != null) { s -= f.matchesLast14 * 7; had = true; }
  if (f.setsLast14 != null)    { s -= f.setsLast14 * 2.5; had = true; }
  if (f.minutesLast7 != null)  { s -= Math.max(0, f.minutesLast7 - 180) * 0.12; had = true; }
  if (f.daysRest != null) {
    had = true;
    if (f.daysRest <= 1) s -= 18;            // back-to-back
    else if (f.daysRest >= 21) s -= (f.daysRest - 21) * 1.5; // rust after long layoff
    else s += clamp((f.daysRest - 1) * 4, 0, 16); // 2–5 days = ideal
  }
  if (f.retiredRecently) { s -= 30; had = true; }
  return { s, had };
}

function fFatigue(a, b) {
  const fa = freshness(a), fb = freshness(b);
  if (!fa.had && !fb.had) return { delta: 0, have: false, note: "No schedule/load data supplied." };
  const d = clamp(fa.s - fb.s, -95, 95);
  const fresher = d >= 0 ? a : b, tired = d >= 0 ? b : a;
  const bits = [];
  if (tired.fatigue.daysRest != null && tired.fatigue.daysRest <= 1) bits.push(`${tired.name} is on under a day's rest`);
  if (tired.fatigue.matchesLast14 != null) bits.push(`${tired.name} has played ${tired.fatigue.matchesLast14} matches in 14 days`);
  if (tired.fatigue.retiredRecently) bits.push(`${tired.name} retired from a recent match`);
  const note = bits.length ? `${fresher.name} is the fresher player — ${bits.join("; ")}.`
                           : `${fresher.name} carries the lighter recent workload.`;
  return { delta: d, have: true, note };
}

function serveQuality(p) {
  const s = p.serve; let q = 0, k = 0;
  if (s.acePct != null)            { q += (s.acePct - 0.07) * 180; k++; }
  if (s.firstServeWonPct != null)  { q += (s.firstServeWonPct - 0.68) * 320; k++; }
  if (s.bpSavedPct != null)        { q += (s.bpSavedPct - 0.62) * 160; k++; }
  if (s.returnPtsWonPct != null)   { q += (s.returnPtsWonPct - 0.38) * 300; k++; }
  return k ? { q, had: true } : { q: 0, had: false };
}

function fServe(a, b) {
  const qa = serveQuality(a), qb = serveQuality(b);
  if (!qa.had || !qb.had) return { delta: 0, have: false, note: "No serve/return stats supplied." };
  const d = clamp(qa.q - qb.q, -85, 85);
  const lead = d >= 0 ? a : b;
  return { delta: d, have: true, note: `${lead.name} has the stronger serve/return profile in the numbers.` };
}

function fUrgency(a, b, meta) {
  const ma = a.motivation.careerStakes, mb = b.motivation.careerStakes;
  if (ma == null && mb == null && !a.motivation.defendingPoints && !b.motivation.defendingPoints)
    return { delta: 0, have: false, note: "No stakes/motivation data supplied." };
  const tier = TIER_WEIGHT[meta.tier] ?? 0.5;
  let d = ((ma ?? 5) - (mb ?? 5)) * 6 * tier;
  if (a.motivation.defendingPoints) d -= 8 * tier; // pressure to defend can weigh
  if (b.motivation.defendingPoints) d += 8 * tier;
  d = clamp(d, -48, 48);
  const lead = d >= 0 ? a : b;
  return { delta: d, have: true, note: `${lead.name} has more to play for here (${meta.tier}${meta.round ? ", " + meta.round : ""}).` };
}

function fInjury(a, b) {
  const have = a.fitnessPct !== 1 || b.fitnessPct !== 1 || a.injury || b.injury;
  if (!have) return { delta: 0, have: false, note: "Both players reported fully fit." };
  let d = ((a.fitnessPct) - (b.fitnessPct)) * 230;
  if (a.injury) d -= 28;
  if (b.injury) d += 28;
  d = clamp(d, -150, 150);
  const hurt = [a, b].filter((p) => p.injury || p.fitnessPct < 1);
  const note = hurt.length
    ? hurt.map((p) => `${p.name} at ${Math.round(p.fitnessPct * 100)}% fit${p.injury ? ` (${p.injury})` : ""}`).join("; ") + "."
    : "Fitness edge applied.";
  return { delta: d, have: true, note };
}

function fWeather(a, b, meta) {
  const w = meta.weather;
  if (meta.indoor) return { delta: 0, have: false, note: "Indoor — conditions neutralised." };
  if (w.tempC == null && w.windKph == null) return { delta: 0, have: false, note: "No weather data supplied." };
  // style: a bigger server is hurt more by wind; lower fitness is hurt more by heat
  const serverEdge = (p) => (p.serve.acePct ?? 0.07) * 6 + (p.serve.firstServeWonPct ?? 0.68) * 2;
  let score = 0; const notes = [];
  if (w.windKph != null && w.windKph > 15) {
    const windP = (w.windKph - 15) * 0.9;
    score -= (serverEdge(a) - serverEdge(b)) * windP * 0.25;
    notes.push(`${Math.round(w.windKph)} kph wind unsettles the bigger serve`);
  }
  if (w.tempC != null && w.tempC >= 30) {
    const heat = (w.tempC - 29) * 1.2;
    score += ((a.fitnessPct) - (b.fitnessPct)) * heat * 6;
    notes.push(`${Math.round(w.tempC)}°C heat rewards the fitter body`);
  }
  const d = clamp(score, -50, 50);
  if (Math.abs(d) < 1) return { delta: 0, have: true, note: "Conditions roughly neutral for both." };
  const lead = d >= 0 ? a : b;
  return { delta: d, have: true, note: `${notes.join("; ")} — edge ${lead.name}.` };
}

/* ------------------------------- predict -------------------------------- */
export function predict(rawMatch, weights = DEFAULT_WEIGHTS) {
  const m = rawMatch.meta ? rawMatch : normalizeMatch(rawMatch);
  const { a, b, meta } = m;

  const baseA = baseRatingFromRank(a.rank);
  const baseB = baseRatingFromRank(b.rank);

  const raw = {
    surface: fSurface(a, b),
    form: fForm(a, b),
    injury: fInjury(a, b),
    fatigue: fFatigue(a, b),
    serve: fServe(a, b),
    h2h: fH2H(a, b),
    urgency: fUrgency(a, b, meta),
    weather: fWeather(a, b, meta),
  };

  // data completeness over the 8 adjustment factors (ranking is separate)
  const keys = Object.keys(raw);
  const haveCount = keys.filter((k) => raw[k].have).length;
  const completeness = haveCount / keys.length;
  const rankHave = a.rank != null && b.rank != null;
  // thin data → trust the adjustments less (shrink toward the ranking anchor)
  const adjConfidence = 0.45 + 0.55 * completeness;

  let adjSum = 0;
  const factors = keys.map((k) => {
    const wgt = weights[k] ?? DEFAULT_WEIGHTS[k];
    const contribution = raw[k].delta * wgt; // pre-confidence Elo pts
    adjSum += contribution;
    return {
      key: k, label: FACTOR_LABELS[k],
      delta: contribution,            // what the tug-of-war draws
      rawDelta: raw[k].delta,
      weight: wgt, have: raw[k].have, note: raw[k].note,
    };
  });
  adjSum = clamp(adjSum, -330, 330);

  const D = (baseA - baseB) + adjConfidence * adjSum;
  let pA = 1 / (1 + Math.pow(10, -D / 400));
  // if we don't even have both ranks, pull gently toward a coin flip
  if (!rankHave) pA = 0.5 + (pA - 0.5) * 0.65;
  // honesty cap: a single tennis match is never a 98% lock (upsets, retirements)
  pA = clamp(pA, 0.05, 0.95);
  const pB = 1 - pA;

  const favA = pA >= pB;
  const winner = favA ? a : b, loser = favA ? b : a;
  const pWin = Math.max(pA, pB);

  // confidence grade — discounted when data is thin
  const edge = pWin - 0.5;
  const effEdge = edge * (0.6 + 0.4 * completeness) * (rankHave ? 1 : 0.8);
  const grade = gradeFor(effEdge);
  const threshold = 0.18; // default playable cutoff on effective edge; UI overrides
  const playable = effEdge >= threshold;

  // odds / value (optional)
  let value = null;
  if (m.odds) {
    const o = favA ? m.odds.a : m.odds.b;
    if (o && o > 1) {
      const implied = 1 / o;
      const ev = pWin * (o - 1) - (1 - pWin);
      const kelly = clamp((pWin * o - 1) / (o - 1), 0, 1);
      value = { odds: o, implied, edgePct: pWin - implied, ev, kelly: kelly * 0.25 }; // ¼-Kelly
    }
  }

  const explanation = explain({ m, winner, loser, pWin, D, baseA, baseB, factors, completeness, rankHave, grade, favA });

  return {
    match: m, pA, pB, D, baseA, baseB, winner, loser, pWin,
    favSide: favA ? "a" : "b",
    factors: factors.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)),
    completeness, adjConfidence, effEdge, grade, playable, value, explanation,
  };
}

function gradeFor(effEdge) {
  if (effEdge >= 0.28) return { key: "A", label: "High conviction", tone: "good" };
  if (effEdge >= 0.18) return { key: "B", label: "Solid lean", tone: "good" };
  if (effEdge >= 0.10) return { key: "C", label: "Slight lean", tone: "warn" };
  return { key: "—", label: "Coin-flip / no play", tone: "bad" };
}

function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

/* plain-English read-out: headline + the factors that actually moved it */
function explain({ m, winner, loser, pWin, D, baseA, baseB, factors, completeness, rankHave, grade }) {
  const pctTxt = Math.round(pWin * 100);
  const movers = factors.filter((f) => f.have && Math.abs(f.delta) >= 6).slice(0, 4);
  const toward = (f) => (f.delta >= 0 ? m.a.name : m.b.name);

  const head =
    `We make ${winner.name} a ${pctTxt}% pick to beat ${loser.name}` +
    `${m.meta.round ? " in the " + m.meta.round : ""} at ${m.meta.tournament}` +
    ` (${m.meta.surface}${m.meta.indoor ? ", indoor" : ""}).`;

  const bullets = movers.map((f) => {
    const dir = toward(f) === winner.name ? "for" : "against";
    const sign = f.delta >= 0 ? "+" : "−";
    return {
      label: f.label,
      elo: `${sign}${Math.abs(Math.round(f.delta))} Elo ${dir} ${winner.name}`,
      note: f.note,
    };
  });

  let caveat;
  if (!rankHave) caveat = "Rankings were missing, so this leans on the other factors and is held closer to even — treat with care.";
  else if (completeness < 0.4) caveat = `Only ${Math.round(completeness * 100)}% of the research factors were supplied, so confidence is discounted. Feed more data to sharpen it.`;
  else if (grade.key === "—") caveat = "The edge is thin — this is a watch, not a play.";
  else caveat = `${Math.round(completeness * 100)}% of research factors supplied; confidence scaled accordingly.`;

  const rankLine = rankHave
    ? `Ranking anchor: ${m.a.name} #${m.a.rank} vs ${m.b.name} #${m.b.rank} (${Math.round(baseA)} vs ${Math.round(baseB)} base Elo).`
    : "No rankings supplied.";

  return { head, bullets, caveat, rankLine, netElo: Math.round(D) };
}

/* -------------------------- slate-level summary ------------------------- */
export function analyseSlate(matches, weights) {
  const picks = matches.map((m) => predict(m, weights));
  const playable = picks.filter((p) => p.playable);
  const avgConf = picks.length ? picks.reduce((s, p) => s + p.pWin, 0) / picks.length : 0;
  const best = picks.slice().sort((a, b) => b.effEdge - a.effEdge)[0] || null;
  return { picks, playable, avgConf, best, count: picks.length };
}
