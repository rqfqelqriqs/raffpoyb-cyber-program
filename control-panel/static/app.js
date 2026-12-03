"use strict";
const $ = (s) => document.querySelector(s);
const logEl = $("#log");
let busy = false;

function log(msg, cls = "") {
  const t = new Date().toLocaleTimeString();
  const span = cls ? `<span class="${cls}">${esc(msg)}</span>` : esc(msg);
  logEl.innerHTML += `[${t}] ${span}\n`;
  logEl.scrollTop = logEl.scrollHeight;
}
function esc(s) {
  return String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}

async function api(path, method = "GET") {
  const r = await fetch("/api/" + path, { method });
  return r.json();
}

function setBusy(b) {
  busy = b;
  document.querySelectorAll(".btn,.mini").forEach((el) => (el.disabled = b));
}

async function doAction(path, label) {
  if (busy) return;
  setBusy(true);
  log("$ docker compose " + label, "cmd");
  try {
    const res = await api(path, "POST");
    if (res.ok) {
      log("✔ " + label + " — done", "ok");
      if (res.stdout && res.stdout.trim()) log(res.stdout.trim());
    } else {
      log("✖ " + label + " failed (exit " + (res.code ?? "?") + ")", "err");
      log((res.stderr || res.error || "").trim(), "err");
    }
  } catch (e) {
    log("✖ request error: " + e.message, "err");
  } finally {
    setBusy(false);
    refresh();
  }
}

function card(t) {
  const up = t.state === "up";
  const open = t.url
    ? `<a class="open" href="${t.url}" target="_blank" rel="noopener">open ↗</a>`
    : `<span class="open" style="color:var(--dim)">internal</span>`;
  const toggle = up
    ? `<button class="mini stop" data-svc="${t.id}" data-action="stop">stop</button>`
    : `<button class="mini go"   data-svc="${t.id}" data-action="start">start</button>`;
  return `
  <div class="card ${up ? "up" : "down"}">
    <div class="head">
      <span class="name">${esc(t.name)}</span>
      <span class="cat ${t.category}">${t.category}</span>
    </div>
    <div class="state ${up ? "up" : ""}"><span class="dot"></span>${up ? "running" : "stopped"} · ${esc(t.id)}</div>
    <div class="note">${esc(t.note || "")}</div>
    <div class="actions">
      ${toggle}
      <button class="mini" data-svc="${t.id}" data-action="restart">restart</button>
      ${open}
    </div>
  </div>`;
}

function renderSafety(c) {
  const net = $("#safe-net"), host = $("#safe-host");
  net.className = "safety-item " + (c.internal_network ? "good" : "warn");
  host.className = "safety-item " + (c.localhost_only ? "good" : "warn");
}

async function refresh() {
  let s;
  try {
    s = await api("status");
  } catch {
    $("#docker-pill").textContent = "api: offline";
    $("#docker-pill").className = "pill bad";
    return;
  }
  const pill = $("#docker-pill");
  pill.textContent = s.docker_ok ? "docker: connected" : "docker: " + s.docker_msg;
  pill.className = "pill " + (s.docker_ok ? "ok" : "bad");
  renderSafety(s.containment || {});
  $("#grid").innerHTML = s.targets.map(card).join("");
  bindCards();
}

function bindCards() {
  document.querySelectorAll(".mini").forEach((b) =>
    b.addEventListener("click", () => {
      const svc = b.dataset.svc, action = b.dataset.action;
      doAction(`service/${svc}/${action}`, `${action} ${svc}`);
    })
  );
}

document.querySelectorAll(".controls .btn[data-act]").forEach((b) =>
  b.addEventListener("click", () => {
    const act = b.dataset.act;
    const label = { "up/core": "up -d (core)", up: "up -d (all)", down: "down" }[act] || act;
    doAction(act, label);
  })
);
$("#refresh").addEventListener("click", refresh);

setInterval(() => $("#clock") && ($("#clock").textContent = new Date().toLocaleTimeString()), 1000);
refresh();
setInterval(() => { if (!busy) refresh(); }, 4000);
