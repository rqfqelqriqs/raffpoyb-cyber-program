/* =========================================================================
   BREAKPOINT — app.js · DOM wiring, rendering, the signature visuals.
   Imports the pure model from engine.js.
   ========================================================================= */
import {
  VERSION, DEFAULT_WEIGHTS, FACTOR_LABELS, predict, analyseSlate, normalizeMatch,
} from "./engine.js";

/* ------------------------------- state ---------------------------------- */
const LS = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v==null?d:JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} },
};
const S = {
  slate: [],
  slateName: "Sample",
  weights: Object.assign({}, DEFAULT_WEIGHTS, LS.get("bp_weights", {})),
  thresh: LS.get("bp_thresh", 18),
  playOnly: LS.get("bp_playonly", false),
  tracker: LS.get("bp_tracker", []),
};

const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s==null?"":s).replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
const fmtPct = (x) => Math.round(x*100);

/* ---- match date/time ---- */
function parseDT(s){
  if(!s) return null;
  // allow "2026-12-07 14:00" as well as ISO
  const t = (typeof s==="string" && /^\d{4}-\d{2}-\d{2}[ ]\d/.test(s)) ? s.replace(" ","T") : s;
  const d = new Date(t);
  return isNaN(d.getTime()) ? null : d;
}
function fmtWhen(d){
  const day = d.toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short"});
  const time = d.toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit"});
  return `${day} · ${time}`;
}
function relWhen(d){
  const ms = d.getTime() - Date.now(), abs = Math.abs(ms), mins = Math.round(abs/60000);
  if(abs < 45*60000) return { txt:"starting now", tone:"live" };
  const h = Math.floor(mins/60), days = Math.floor(h/24);
  let t = days>=1 ? `${days}d${h%24?` ${h%24}h`:""} ` : h>=1 ? `${h}h${mins%60?` ${mins%60}m`:""}` : `${mins}m`;
  t = t.trim();
  return ms>0 ? { txt:`in ${t}`, tone:"future" } : { txt:`${t} ago`, tone:"past" };
}
function whenHTML(dtRaw){
  const d = parseDT(dtRaw); if(!d) return "";
  const r = relWhen(d);
  return `<span class="when" data-dt="${d.toISOString()}">${fmtWhen(d)} <span class="rel ${r.tone}">· ${r.txt}</span></span>`;
}
function refreshTimes(){
  $$(".when[data-dt]").forEach(el=>{
    const d = parseDT(el.dataset.dt); if(!d) return;
    const r = relWhen(d);
    el.innerHTML = `${fmtWhen(d)} <span class="rel ${r.tone}">· ${r.txt}</span>`;
  });
}

/* --------------------------- sample slate -------------------------------- */
/* Illustrative figures, fictional players — tuned to show a full grade spread. */
function sampleSlate(){
  const at = h => new Date(Date.now()+h*3600e3).toISOString();
  return [
  {
    datetime: at(2.5), tournament:"Côte Rouge Open", tier:"Masters 1000", surface:"Clay", round:"Quarter-final", indoor:false,
    weather:{tempC:32,windKph:14,humidity:48,condition:"Sunny",session:"Day"},
    players:[
      {name:"Marcus Vale", rank:4, seed:3, surfaceWinPct:0.72, surfaceMatches:214, last15:"WWWWLWWWLWWWWLW", fitnessPct:1.0,
       fatigue:{daysRest:2,matchesLast14:4,setsLast14:9,minutesLast7:265}, serve:{acePct:0.09,firstServeWonPct:0.75,bpSavedPct:0.66,returnPtsWonPct:0.43},
       motivation:{careerStakes:7}, h2hWins:3},
      {name:"Diego Salas", rank:58, surfaceWinPct:0.53, surfaceMatches:138, last15:"WLLWWLLWLWLLWLW", fitnessPct:0.9, injury:"left thigh strain",
       fatigue:{daysRest:1,matchesLast14:6,setsLast14:17,minutesLast7:540}, serve:{acePct:0.07,firstServeWonPct:0.69,bpSavedPct:0.58,returnPtsWonPct:0.36},
       motivation:{careerStakes:6}, h2hWins:1}
    ],
    odds:{a:1.30, b:3.55}
  },
  {
    datetime: at(4.5), tournament:"Harbor City Masters", tier:"Masters 1000", surface:"Hard", round:"Round of 16", indoor:false,
    weather:{tempC:24,windKph:26,humidity:60,condition:"Breezy",session:"Night"},
    players:[
      {name:"Ivo Petránek", rank:22, surfaceWinPct:0.64, surfaceMatches:150, last15:"WWWWWLWWWWWLWWW", fitnessPct:1.0,
       fatigue:{daysRest:3,matchesLast14:3,setsLast14:6,minutesLast7:190}, serve:{acePct:0.15,firstServeWonPct:0.78,bpSavedPct:0.67,returnPtsWonPct:0.37},
       motivation:{careerStakes:8}, h2hWins:1},
      {name:"Lars Okonkwo", rank:7, surfaceWinPct:0.69, surfaceMatches:260, last15:"WLWLLWLWLLWLWLL", fitnessPct:0.82, injury:"lower back",
       fatigue:{daysRest:1,matchesLast14:7,setsLast14:19,minutesLast7:610,retiredRecently:false}, serve:{acePct:0.12,firstServeWonPct:0.76,bpSavedPct:0.63,returnPtsWonPct:0.39},
       motivation:{careerStakes:5, defendingPoints:true}, h2hWins:2}
    ],
    odds:{a:2.45, b:1.58}
  },
  {
    datetime: at(7), tournament:"Kingsmere Grass Championships", tier:"ATP 500", surface:"Grass", round:"Semi-final", indoor:false,
    weather:{tempC:21,windKph:10,humidity:65,condition:"Overcast",session:"Day"},
    players:[
      {name:"Kai Brandt", rank:13, surfaceWinPct:0.71, surfaceMatches:96, last15:"WWLWWWLWWLWWLWW", fitnessPct:1.0,
       fatigue:{daysRest:2,matchesLast14:4,setsLast14:10}, serve:{acePct:0.17,firstServeWonPct:0.81,bpSavedPct:0.70,returnPtsWonPct:0.34}, h2hWins:2},
      {name:"Tomás Reiter", rank:16, surfaceWinPct:0.62, surfaceMatches:88, last15:"WLWWLWWLWWLWLWW", fitnessPct:1.0,
       fatigue:{daysRest:2,matchesLast14:4,setsLast14:11}, serve:{acePct:0.11,firstServeWonPct:0.74,bpSavedPct:0.64,returnPtsWonPct:0.38}, h2hWins:1}
    ]
  },
  {
    datetime: at(27), tournament:"Meridian Arena Finals", tier:"Finals", surface:"Hard", round:"Round robin", indoor:true,
    players:[
      {name:"Noa Fält", rank:2, surfaceWinPct:0.81, surfaceMatches:240, last15:"WWLWWWWLWWLWWWL", fitnessPct:1.0,
       fatigue:{daysRest:2,matchesLast14:3,setsLast14:7}, serve:{acePct:0.13,firstServeWonPct:0.79,bpSavedPct:0.66,returnPtsWonPct:0.41}, h2hWins:4},
      {name:"Suki Tanaka", rank:3, surfaceWinPct:0.80, surfaceMatches:232, last15:"WWWLWWWLWWWWLWW", fitnessPct:1.0,
       fatigue:{daysRest:2,matchesLast14:3,setsLast14:8}, serve:{acePct:0.12,firstServeWonPct:0.80,bpSavedPct:0.67,returnPtsWonPct:0.40}, h2hWins:4}
    ],
    odds:{a:1.95, b:1.90}
  },
]; }

/* ----------------------------- SVG gauge --------------------------------- */
const TAU = Math.PI/180;
function polar(cx, cy, r, aDeg){ const a = aDeg*TAU; return [cx + r*Math.cos(a), cy + r*Math.sin(a)]; }
function arc(cx, cy, r, a0, a1){
  const [x0,y0] = polar(cx,cy,r,a0), [x1,y1] = polar(cx,cy,r,a1);
  const large = Math.abs(a1-a0) > 180 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
function gauge(pA, favColor, pWin){
  const A0 = -210, SWEEP = 240;           // 240° arc, open at the bottom
  const split = A0 + pA*SWEEP;
  const g = 2.4;                           // 2px-feel gap at the split
  const cx=115, cy=120, r=90, w=15;
  const track = arc(cx,cy,r,A0,A0+SWEEP);
  const aArc = pA > 0.02 ? arc(cx,cy,r,A0, Math.max(A0, split-g)) : "";
  const bArc = pA < 0.98 ? arc(cx,cy,r, Math.min(A0+SWEEP, split+g), A0+SWEEP) : "";
  return `<svg viewBox="0 0 230 150" role="img" aria-label="Win probability ${fmtPct(pWin)} percent">
    <path d="${track}" fill="none" stroke="var(--input)" stroke-width="${w}" stroke-linecap="round"/>
    ${aArc?`<path d="${aArc}" fill="none" stroke="var(--amber)" stroke-width="${w}" stroke-linecap="round"/>`:""}
    ${bArc?`<path d="${bArc}" fill="none" stroke="var(--aqua)" stroke-width="${w}" stroke-linecap="round"/>`:""}
  </svg>`;
}

/* ---------------------------- tug of war --------------------------------- */
function tug(factors, aName, bName){
  const SCALE = 150; // Elo pts that fill one side
  const rows = factors.map(f=>{
    const d = f.delta, mag = Math.min(1, Math.abs(d)/SCALE)*50;
    let bar, te;
    if(!f.have){ bar = ""; te = `<span class="te z">—</span>`; }
    else if(d >= 0){ bar = `<i class="toA" style="width:${mag.toFixed(1)}%"></i>`; te = `<span class="te a">+${Math.round(d)}</span>`; }
    else { bar = `<i class="toB" style="width:${mag.toFixed(1)}%"></i>`; te = `<span class="te b">${Math.round(d)}</span>`; }
    return `<div class="twrow ${f.have?"":"off"}" title="${esc(f.note)}">
      <span class="tl">${esc(f.label)}</span>
      <span class="twbar">${bar}</span>${te}
    </div>`;
  }).join("");
  return `<div class="tug">
    <div class="tug-h"><span style="color:var(--amber)">◂ ${esc(aName)}</span><span class="mid">Elo pull</span><span style="color:var(--aqua)">${esc(bName)} ▸</span></div>
    ${rows}
  </div>`;
}

/* ---------------------------- pick card ---------------------------------- */
function card(p, idx){
  const m = p.match, a = m.a, b = m.b, fav = p.favSide==="a"?a:b;
  const favColor = p.favSide==="a" ? "var(--amber)" : "var(--aqua)";
  const wx = m.meta.weather;
  const wTxt = m.meta.indoor ? "Indoor"
    : [wx.tempC!=null?`${Math.round(wx.tempC)}°C`:null, wx.windKph!=null?`${Math.round(wx.windKph)}kph wind`:null, wx.condition].filter(Boolean).join(" · ");
  const chips = [
    `<span class="chip surface">${esc(m.meta.surface)}</span>`,
    m.meta.round?`<span class="chip">${esc(m.meta.round)}</span>`:"",
    `<span class="chip">${esc(m.meta.tier)}</span>`,
    wTxt?`<span class="chip">${esc(wTxt)}</span>`:"",
  ].join("");

  const bullets = p.explanation.bullets.map(bl=>{
    const up = bl.elo.startsWith("+");
    return `<li><span class="elo ${up?"up":"dn"}">${esc(bl.elo)}</span><span><b style="color:var(--ink)">${esc(bl.label)}.</b> ${esc(bl.note)}</span></li>`;
  }).join("");

  let value = "";
  if(p.value){
    const v=p.value, edgePos=v.edgePct>=0;
    value = `<div class="value">
      <div><div class="k">Book odds</div><div class="v mono">${v.odds.toFixed(2)}</div></div>
      <div><div class="k">Implied</div><div class="v mono">${fmtPct(v.implied)}%</div></div>
      <div><div class="k">Model edge</div><div class="v mono ${edgePos?"pos":"neg"}">${edgePos?"+":""}${(v.edgePct*100).toFixed(1)}%</div></div>
      <div><div class="k">¼-Kelly</div><div class="v mono">${(v.kelly*100).toFixed(1)}u</div></div>
    </div>`;
  }

  return `<article class="card panel ${p.playable?"":"notplay"}" data-idx="${idx}">
    <div class="card-top">
      <span class="evt"><b>${esc(m.meta.tournament)}</b></span>
      ${whenHTML(m.meta.datetime)}
      <span class="grade ${p.grade.tone}">${p.grade.key==="—"?"◦":p.grade.key} · ${esc(p.grade.label)}</span>
    </div>
    <div class="chips" style="padding:0 15px; margin-top:11px">${chips}</div>
    <div class="players">
      <div class="pl a"><div class="nm" style="color:var(--amber)">${esc(a.name)}</div><div class="rk">${a.rank!=null?"#"+a.rank:"unranked"}</div></div>
      <div class="vs">vs</div>
      <div class="pl b"><div class="nm" style="color:var(--aqua)">${esc(b.name)}</div><div class="rk">${b.rank!=null?"#"+b.rank:"unranked"}</div></div>
    </div>
    <div class="gauge-wrap"><div class="gauge">
      ${gauge(p.pA, favColor, p.pWin)}
      <div class="ctr">
        <div class="pc" style="color:${favColor}">${fmtPct(p.pWin)}%</div>
        <div class="wn" style="color:${favColor}">${esc(fav.name)}</div>
        <div class="cap">win probability</div>
      </div>
    </div></div>
    <div class="splitleg"><span class="a-v">${esc(a.name.split(" ").pop())} ${fmtPct(p.pA)}%</span><span class="b-v">${fmtPct(p.pB)}% ${esc(b.name.split(" ").pop())}</span></div>
    ${tug(p.factors, a.name.split(" ").pop(), b.name.split(" ").pop())}
    <div class="readout">
      <div class="head">${esc(p.explanation.head)}</div>
      <ul class="rbul">${bullets || '<li><span class="elo">0</span><span>No differentiating factors were supplied beyond ranking.</span></li>'}</ul>
      <div class="caveat">${esc(p.explanation.caveat)} <span class="mono faint">Net ${p.explanation.netElo>=0?"+":""}${p.explanation.netElo} Elo → ${esc(fav.name.split(" ").pop())}.</span></div>
      <div class="meter" title="How much research data the engine had"><span>DATA</span><span class="track"><span class="fill" style="width:${fmtPct(p.completeness)}%"></span></span><span>${fmtPct(p.completeness)}%</span></div>
    </div>
    ${value}
    <div class="actions">
      <button class="btn sm logpick">＋ Log pick</button>
      <button class="btn sm ghost copyread">⧉ Copy read-out</button>
    </div>
  </article>`;
}

/* ------------------------------ render ----------------------------------- */
let lastPicks = [];
function render(){
  const res = analyseSlate(S.slate, S.weights);
  lastPicks = res.picks;
  const minEdge = S.thresh/100;

  // tiles
  const tiles = $("#tiles");
  if(res.count){
    tiles.hidden = false;
    const playN = res.picks.filter(p=>p.effEdge>=minEdge).length;
    const best = res.best;
    tiles.innerHTML = [
      tile("Playable picks", `${playN}`, `of ${res.count} at ≥${S.thresh}% edge`, true),
      tile("Avg win prob", `${fmtPct(res.avgConf)}%`, "across the slate"),
      tile("Top pick", best?`${fmtPct(best.pWin)}%`:"—", best?esc(best.winner.name):"", false, best?(best.favSide==="a"?"var(--amber)":"var(--aqua)"):null),
      tile("Slate", `${res.count}`, S.slateName+" · "+(new Date()).toLocaleDateString()),
    ].join("");
  } else { tiles.hidden = true; }

  // board
  const board = $("#board");
  let picks = res.picks.map((p,i)=>({p,i}));
  if(S.playOnly) picks = picks.filter(x=>x.p.effEdge>=minEdge);
  // sort: playable first, then by edge
  picks.sort((x,y)=> (y.p.effEdge) - (x.p.effEdge));
  $("#boardHead").hidden = !res.count;
  $("#demoBanner").hidden = !(res.count && S.slateName === "Sample");
  $("#boardCount").textContent = res.count ? `${res.count} analysed` : "";
  const hidden = res.count - picks.length;
  $("#filterNote").textContent = S.playOnly && hidden>0 ? `${hidden} below cut-off hidden` : "";
  board.innerHTML = picks.length ? picks.map(x=>card(x.p, x.i)).join("")
    : (res.count ? `<div class="empty" style="grid-column:1/-1">No picks clear your ${S.thresh}% edge filter. Lower “Min edge” or turn off “Playable only”.</div>`
                 : `<div class="empty" style="grid-column:1/-1">No matches loaded. Pick a data source above.</div>`);

  // data chip
  const chip = $("#dataChip");
  chip.classList.toggle("cold", !res.count);
  $("#dataChipTxt").textContent = res.count ? `${S.slateName} · ${res.count} match${res.count>1?"es":""}` : "No data";

  wireCards();
  refreshTimes();
}
function tile(lab, val, sub, hero, color){
  return `<div class="tile panel"><div class="lab">${lab}</div>
    <div class="val mono ${hero?"hero":""}" ${color?`style="color:${color}"`:""}>${val}</div>
    <div class="sub">${sub||""}</div></div>`;
}

function wireCards(){
  $$(".logpick").forEach(btn=>btn.onclick = e=>{
    const idx = +e.target.closest(".card").dataset.idx;
    logPick(lastPicks[idx]);
  });
  $$(".copyread").forEach(btn=>btn.onclick = e=>{
    const idx = +e.target.closest(".card").dataset.idx;
    copyReadout(lastPicks[idx]);
  });
}

/* ------------------------------ tracker ---------------------------------- */
function logPick(p){
  S.tracker.unshift({
    id: Date.now()+"-"+Math.random().toString(36).slice(2,6),
    ts: Date.now(),
    pick: p.winner.name,
    match: `${p.match.a.name} v ${p.match.b.name}`,
    prob: p.pWin,
    odds: p.value?p.value.odds:null,
    result: null, // 'W' | 'L'
  });
  LS.set("bp_tracker", S.tracker);
  toast(`Logged ${p.winner.name} (${fmtPct(p.pWin)}%)`);
  renderTracker();
}
function renderTracker(){
  const body = $("#trkBody"), stats = $("#trkStats");
  $("#trkEmpty").hidden = S.tracker.length>0;
  body.innerHTML = S.tracker.map(t=>`<tr data-id="${t.id}">
    <td class="mono faint">${new Date(t.ts).toLocaleDateString(undefined,{month:"short",day:"numeric"})}</td>
    <td style="font-weight:600">${esc(t.pick)}</td>
    <td class="dim">${esc(t.match)}</td>
    <td class="mono">${fmtPct(t.prob)}%</td>
    <td class="mono">${t.odds?t.odds.toFixed(2):"—"}</td>
    <td><span class="res">
      <button class="rb win ${t.result==="W"?"on":""}" data-r="W">W</button>
      <button class="rb loss ${t.result==="L"?"on":""}" data-r="L">L</button>
    </span></td>
    <td><button class="rb del" title="Remove">✕</button></td>
  </tr>`).join("");

  // stats
  const settled = S.tracker.filter(t=>t.result);
  const wins = settled.filter(t=>t.result==="W").length;
  const wr = settled.length ? wins/settled.length : 0;
  let units = 0;
  settled.forEach(t=>{ units += t.result==="W" ? ((t.odds?t.odds:2)-1) : -1; });
  const roi = settled.length ? units/settled.length : 0;
  stats.innerHTML = [
    tile("Logged", `${S.tracker.length}`, `${settled.length} settled`),
    tile("Win rate", settled.length?`${fmtPct(wr)}%`:"—", `${wins}–${settled.length-wins}`, true),
    tile("Units", `${units>=0?"+":""}${units.toFixed(2)}u`, "1u per pick", false, units>=0?"var(--good)":"var(--bad)"),
    tile("ROI", settled.length?`${roi>=0?"+":""}${fmtPct(roi)}%`:"—", "per pick", false, roi>=0?"var(--good)":"var(--bad)"),
  ].join("");

  $$("#trkBody .rb[data-r]").forEach(btn=>btn.onclick=e=>{
    const id = e.target.closest("tr").dataset.id, r = e.target.dataset.r;
    const t = S.tracker.find(x=>x.id===id); if(!t) return;
    t.result = t.result===r ? null : r;
    LS.set("bp_tracker", S.tracker); renderTracker();
  });
  $$("#trkBody .rb.del").forEach(btn=>btn.onclick=e=>{
    const id = e.target.closest("tr").dataset.id;
    S.tracker = S.tracker.filter(x=>x.id!==id);
    LS.set("bp_tracker", S.tracker); renderTracker();
  });
}

function copyReadout(p){
  const lines = [
    `BREAKPOINT — ${p.match.meta.tournament} (${p.match.meta.surface}${p.match.meta.indoor?", indoor":""})`,
    `${p.match.a.name} ${fmtPct(p.pA)}%  vs  ${p.match.b.name} ${fmtPct(p.pB)}%`,
    `PICK: ${p.winner.name} — ${fmtPct(p.pWin)}% · grade ${p.grade.key} (${p.grade.label})`,
    ``,
    p.explanation.head,
    ...p.explanation.bullets.map(b=>`  • ${b.label}: ${b.elo} — ${b.note}`),
    ``,
    p.explanation.caveat,
    `Net ${p.explanation.netElo>=0?"+":""}${p.explanation.netElo} Elo · data completeness ${fmtPct(p.completeness)}%`,
    p.value?`Odds ${p.value.odds} · implied ${fmtPct(p.value.implied)}% · edge ${(p.value.edgePct*100).toFixed(1)}% · ¼-Kelly ${(p.value.kelly*100).toFixed(1)}u`:"",
  ].filter(l=>l!==undefined).join("\n");
  navigator.clipboard?.writeText(lines).then(()=>toast("Read-out copied"), ()=>toast("Copy blocked by browser"));
}

/* ------------------------------ builder ---------------------------------- */
const BUILD_FIELDS = [
  ["name","Name","text"],["rank","Rank","num"],
  ["surfaceWinPct","Surface win %","num"],["surfaceMatches","Surface matches","num"],
  ["last15","Last 15 (WWLW…)","text"],["fitnessPct","Fitness % (100=fit)","num"],
  ["injury","Injury note","text"],["daysRest","Days rest","num"],
  ["matchesLast14","Matches / 14d","num"],["setsLast14","Sets / 14d","num"],
  ["acePct","Ace %","num"],["firstServeWonPct","1st-serve won %","num"],
  ["returnPtsWonPct","Return pts won %","num"],["careerStakes","Stakes 0–10","num"],
  ["h2hWins","H2H wins","num"],["odds","Decimal odds","num"],
];
function buildCols(){
  const col = (side,label)=>`<div class="pcol ${side}">
    <h4><span class="dot ${side}"></span>Player ${side.toUpperCase()} <span class="faint" style="font-weight:400;font-size:11px">(${label})</span></h4>
    <div class="row" style="flex-direction:column; gap:9px">
      ${BUILD_FIELDS.map(([k,lab])=>`<div class="mini"><label class="fld">${lab}</label><input type="text" data-side="${side}" data-k="${k}" /></div>`).join("")}
    </div></div>`;
  $("#buildPlayers").innerHTML = col("a","amber") + col("b","aqua");
  // sensible starting values
  const seed = { a:{name:"Player A",rank:"15",surfaceWinPct:"62",last15:"WWLWWLW",fitnessPct:"100"},
                 b:{name:"Player B",rank:"28",surfaceWinPct:"55",last15:"WLWLLWW",fitnessPct:"100"} };
  $$('#buildPlayers input').forEach(inp=>{ const v=seed[inp.dataset.side][inp.dataset.k]; if(v) inp.value=v; });
}
function readBuild(){
  const g = (side,k)=>{ const el=$(`#buildPlayers input[data-side="${side}"][data-k="${k}"]`); return el?el.value.trim():""; };
  const pl = side=>{
    const o={ name:g(side,"name")||`Player ${side.toUpperCase()}`, fatigue:{}, serve:{}, motivation:{} };
    const n=(k)=>{ const v=g(side,k); return v===""?undefined:+v; };
    o.rank=n("rank"); o.surfaceWinPct=n("surfaceWinPct"); o.surfaceMatches=n("surfaceMatches");
    o.last15=g(side,"last15")||undefined; o.fitnessPct=n("fitnessPct"); o.injury=g(side,"injury")||undefined;
    o.fatigue.daysRest=n("daysRest"); o.fatigue.matchesLast14=n("matchesLast14"); o.fatigue.setsLast14=n("setsLast14");
    o.serve.acePct=n("acePct"); o.serve.firstServeWonPct=n("firstServeWonPct"); o.serve.returnPtsWonPct=n("returnPtsWonPct");
    o.motivation.careerStakes=n("careerStakes"); o.h2hWins=n("h2hWins");
    return { o, odds:n("odds") };
  };
  const A=pl("a"), B=pl("b");
  const bd=$("#b_date").value, bt=$("#b_time").value;
  const dt = bd ? (bd + "T" + (bt || "12:00")) : undefined;
  const match={
    tournament:$("#b_event").value||"Custom event", tier:$("#b_tier").value, surface:$("#b_surface").value,
    round:$("#b_round").value, indoor:$("#b_indoor").value==="true", datetime:dt,
    weather:{ tempC:numOr($("#b_temp").value), windKph:numOr($("#b_wind").value), humidity:numOr($("#b_hum").value), session:$("#b_sess").value||undefined },
    players:[A.o,B.o],
  };
  if(A.odds||B.odds) match.odds={a:A.odds,b:B.odds};
  return match;
}
const numOr = v => v===""||v==null?undefined:(isFinite(+v)?+v:undefined);

/* ------------------------------ sources ---------------------------------- */
function setSource(src){
  $$(".seg [data-src]").forEach(b=>b.setAttribute("aria-selected", b.dataset.src===src));
  $$(".src").forEach(s=>s.classList.toggle("on", s.id===`src-${src}`));
}
function loadSlate(matches, name){
  S.slate = matches; S.slateName = name; render();
}

/* ---------------------------- API command -------------------------------- */
function apiCommand(){
  const key = $("#apiKey").value.trim();
  const access = $("#apiAccess").value;
  let feed = $("#apiFeed").value;
  const param = $("#apiParam").value.trim();
  feed = feed.replace("{date}", param||"2026-12-07").replace("{id}", param||"sr:sport_event:00000");
  const url = `https://api.sportradar.com/tennis/${access}/v3/en/${feed}`;
  const shownKey = key || "YOUR_API_KEY";
  $("#apiCmd").textContent = `curl --compressed \\\n  -H "accept: application/json" \\\n  -H "x-api-key: ${shownKey}" \\\n  "${url}"`;
}

/* one-click live load — works when served by the local app (server.mjs) */
async function loadLive(){
  const key = $("#apiKey").value.trim(), err = $("#apiErr");
  err.textContent = "";
  if(!key){ err.textContent = "Paste your Sportradar API key first."; return; }
  const btn = $("#apiLoad"), label = btn.textContent;
  const date = $("#apiDate").value || new Date().toISOString().slice(0,10);
  const max = parseInt($("#apiMax").value, 10) || 12;
  LS.set("bp_key", key); LS.set("bp_access", $("#apiAccess").value);
  btn.disabled = true; btn.textContent = "Loading…"; toast("Pulling " + date + " from Sportradar…");
  try{
    const res = await fetch("/api/slate", { method:"POST", headers:{ "content-type":"application/json" },
      body: JSON.stringify({ key, date, access:$("#apiAccess").value, max }) });
    if(!res.ok) throw new Error("local server returned " + res.status);
    const data = await res.json();
    if(data.error) throw new Error(data.error);
    if(!data.slate || !data.slate.length) throw new Error("No singles matches found for " + date + ".");
    loadSlate(data.slate, "Live " + date);
    const r = data.report || {};
    toast(`Loaded ${data.slate.length} matches${r.calls?` · ${r.calls} API calls`:""}`);
    window.scrollTo({ top:$("#tiles").offsetTop-90, behavior:"smooth" });
  }catch(ex){
    err.innerHTML = "Couldn't load live data: " + esc(ex.message) +
      ".<br><b>If you're on the hosted claude.ai page this is expected</b> — it can't reach Sportradar. " +
      "Run the local app (<code style='font-family:var(--mono)'>node server.mjs</code>, see README) and open it from there, " +
      "or use the copy-paste command below.";
  }finally{ btn.disabled = false; btn.textContent = label; }
}

/* ------------------------------ weights ---------------------------------- */
function renderWeights(){
  $("#weights").innerHTML = Object.keys(DEFAULT_WEIGHTS).map(k=>`
    <div class="wrow">
      <span class="wl">${FACTOR_LABELS[k]}</span>
      <input type="range" min="0" max="2" step="0.05" value="${S.weights[k]}" data-wk="${k}" />
      <span class="wv mono" data-wv="${k}">${S.weights[k].toFixed(2)}</span>
    </div>`).join("");
  $$('#weights input[data-wk]').forEach(inp=>inp.oninput=e=>{
    const k=e.target.dataset.wk; S.weights[k]=+e.target.value;
    $(`[data-wv="${k}"]`).textContent=(+e.target.value).toFixed(2);
    LS.set("bp_weights", S.weights); render();
  });
}

/* ------------------------------- toast ----------------------------------- */
let toastT;
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("on"); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove("on"),1900); }

/* ------------------------------- init ------------------------------------ */
function init(){
  $("#verChip").textContent = `engine v${VERSION}`;
  $("#srcLine").innerHTML = `Method grounded in public tennis-Elo research — <a href="https://fivethirtyeight.com/features/how-were-forecasting-the-2016-us-open/">FiveThirtyEight</a>, <a href="https://www.tennisabstract.com/blog/2019/12/03/an-introduction-to-tennis-elo/">Tennis Abstract</a>. Live data via the <a href="https://developer.sportradar.com/tennis/reference">Sportradar Tennis API</a>.`;

  // clock
  const clk=$("#clock"); const tick=()=>clk.textContent=new Date().toLocaleTimeString(); tick(); setInterval(tick,1000);

  // controls
  const th=$("#thresh"); th.value=S.thresh; $("#threshVal").textContent=S.thresh+"%";
  th.oninput=e=>{ S.thresh=+e.target.value; $("#threshVal").textContent=S.thresh+"%"; LS.set("bp_thresh",S.thresh); render(); };
  const po=$("#playOnly"); po.checked=S.playOnly;
  po.onchange=e=>{ S.playOnly=e.target.checked; LS.set("bp_playonly",S.playOnly); render(); };

  // source tabs
  $$(".seg [data-src]").forEach(b=>b.onclick=()=>setSource(b.dataset.src));

  // sample
  $("#reloadSample").onclick=()=>{ loadSlate(sampleSlate(),"Sample"); toast("Sample slate reloaded"); };

  // paste
  $("#runPaste").onclick=()=>{
    const raw=$("#pasteBox").value.trim(); const err=$("#pasteErr"); err.textContent="";
    if(!raw){ err.textContent="Paste some JSON first."; return; }
    try{
      let data=JSON.parse(raw);
      if(!Array.isArray(data)) data=[data];
      const clean=data.map(normalizeMatch); // validates shape
      if(!clean.length) throw new Error("No matches found.");
      loadSlate(data,"Pasted"); setSource("sample"); // show board focus
      $$(".seg [data-src]").forEach(b=>b.setAttribute("aria-selected","false"));
      toast(`Analysed ${clean.length} match${clean.length>1?"es":""}`);
      window.scrollTo({top:$("#tiles").offsetTop-90,behavior:"smooth"});
    }catch(ex){ err.textContent="Couldn't read that JSON:\n"+ex.message; }
  };
  $("#fillExample").onclick=()=>{ $("#pasteBox").value=JSON.stringify([sampleSlate()[0]],null,2); };

  // build
  buildCols();
  $("#runBuild").onclick=()=>{ loadSlate([readBuild()],"Custom"); toast("Match scored"); window.scrollTo({top:$("#tiles").offsetTop-90,behavior:"smooth"}); };
  $("#addBuild").onclick=()=>{ S.slate=[...S.slate, readBuild()]; render(); toast("Added to slate"); };

  // api
  const key=LS.get("bp_key",""), acc=LS.get("bp_access","trial");
  if(key) $("#apiKey").value=key;
  $("#apiAccess").value=acc;
  const today = new Date().toISOString().slice(0,10);
  $("#apiDate").value = today; $("#apiParam").value = today;
  ["apiKey","apiAccess","apiFeed","apiParam"].forEach(id=>{ const el=$("#"+id); el.oninput=apiCommand; el.onchange=apiCommand; });
  $("#apiDate").onchange = ()=>{ $("#apiParam").value = $("#apiDate").value; apiCommand(); };
  $("#apiShow").onclick=()=>{ const k=$("#apiKey"); k.type = k.type==="password"?"text":"password"; };
  $("#apiSave").onclick=()=>{ LS.set("bp_key",$("#apiKey").value.trim()); LS.set("bp_access",$("#apiAccess").value); toast("Key saved in this browser"); };
  $("#apiCopy").onclick=()=>{ navigator.clipboard?.writeText($("#apiCmd").textContent).then(()=>toast("Command copied"),()=>toast("Copy blocked")); };
  $("#apiLoad").onclick=loadLive;
  apiCommand();

  // drawers
  $("#btnModel").onclick=()=>toggleDrawer("modelPanel");
  $("#btnTracker").onclick=()=>toggleDrawer("trackerPanel");
  $("#resetWeights").onclick=()=>{ S.weights=Object.assign({},DEFAULT_WEIGHTS); LS.set("bp_weights",S.weights); renderWeights(); render(); toast("Weights reset"); };
  $("#clearTrk").onclick=()=>{ if(S.tracker.length){ S.tracker=[]; LS.set("bp_tracker",S.tracker); renderTracker(); toast("Tracker cleared"); } };

  renderWeights();
  renderTracker();
  loadSlate(sampleSlate(),"Sample");
}
function toggleDrawer(id){
  const el=$("#"+id); const open=!el.classList.contains("on");
  el.classList.toggle("on",open);
  if(open){ el.scrollIntoView({behavior:"smooth",block:"start"}); if(id==="trackerPanel") renderTracker(); }
}

init();
