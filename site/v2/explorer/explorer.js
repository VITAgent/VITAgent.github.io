/* SurgAgentGym Trajectory Explorer, v0 (the benchmark paper's Stage II runs). Plain JS, no build step.
   Data: data/index.json (episodes, run summaries, paper metrics, prompts), data/runs/<cond>__<model>.json
   (full trajectories, loaded on demand), data/stage1/<model>.json (Stage I direct answers). */
(() => {
"use strict";

/* ---------------------------------------------------------------- helpers */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pc = (x, d = 0) => x == null || isNaN(x) ? "–" : (100 * x).toFixed(d);
const fmtT = s => s == null || isNaN(s) ? "–" : s < 60 ? `${s.toFixed(s < 10 ? 1 : 0)}s` : `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, "0")}s`;
const clock = s => s == null ? "" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const img = (tier, id) => id ? `img/${tier}/${id}.jpg` : "";
/* A frame the public build leaves out because its source's licence does not allow redistribution:
   the same box (so regions and boxes still land in place) with a dot screen instead of the picture. */
const srcOf = k => ((S.ix && S.ix.sources) || []).find(s => s.key === k) || { name: k || "source" };
const gone = (src, ratio, cls = "", label = "") => `<span class="nofrm${cls ? " " + cls : ""}"${ratio ? ` style="aspect-ratio:${ratio}"` : ""} title="${esc(srcOf(src).name)} frames are not shown on this site (licence). See Frames and licences below."><i>${esc(label || srcOf(src).name)}</i>${label ? "" : "<small>not shown</small>"}</span>`;
const goneNote = (src, n) => `<p class="note">${n} ${esc(srcOf(src).name)} frame${n > 1 ? "s" : ""} returned here ${n > 1 ? "are" : "is"} not shown: ${esc(srcOf(src).note || "its licence does not allow redistribution")}. <a href="#credits">Frames and licences</a></p>`;
const ISSUES = "https://github.com/VITAgent/SurgAgent/blob/main/docs/known_issues.md";

const TOKEN = {
  P: { name: "perceive", cls: "tp" }, R: { name: "retrieve", cls: "tr" }, S: { name: "submit", cls: "ts" },
  X: { name: "rejected", cls: "tx" }, "?": { name: "no tool", cls: "tq" }
};
const TOOLTOK = { perceive: "P", retrieve: "R", submit: "S" };
const ORDER = ["P", "R", "X", "?", "S"];
const VERD = { correct: "Correct", partial: "Partial", wrong: "Wrong", none: "No answer" };
const COLS = [
  ["cholect50", "tool_detection"], ["autolaparo", "tool_detection"], ["grasp", "tool_detection"], ["pitvis", "tool_detection"],
  ["cataracts", "tool_detection"], ["cholect50", "triplet_detection"], ["cholect50", "tool_localization"],
  ["cholec80", "phase_recognition"], ["autolaparo", "phase_recognition"], ["heico", "phase_recognition"],
  ["multibypass140", "phase_recognition"], ["grasp", "phase_recognition"], ["pitvis", "phase_recognition"],
  ["cataract-101", "phase_recognition"], ["heichole", "action_recognition"],
  ["cholec80-CVS", "cvs_assessment"], ["heichole", "skill_assessment"]
];
const TSHORT = { tool_detection: "tool det.", triplet_detection: "triplet det.", tool_localization: "tool loc.", phase_recognition: "phase", action_recognition: "action", cvs_assessment: "CVS", skill_assessment: "skill" };
const DOMC = { spatial: "#1d5fbf", temporal: "#19b3c9", workflow: "#ff5a5f" };
const KEYLAB = { c1: "C1 two structures", c2: "C2 hepatocystic triangle", c3: "C3 cystic plate", depth_perception: "depth perception", bimanual_dexterity: "bimanual dexterity", efficiency: "efficiency", tissue_handling: "tissue handling", case_difficulty: "case difficulty" };
/* the perceive tool's own overlay palette (envs/surgagentgym/tools/perceive.py OVERLAY_PALETTE): region k is drawn as mark k in palette[k-1] */
const PROPC = ["#00ff00", "#ffff00", "#00ffff", "#ff00ff", "#ff8000", "#8000ff", "#0080ff", "#ffffff", "#80ff00", "#00ff80"];
const pcol = j => PROPC[j % PROPC.length];
const SRC = { textbook: "textbook", guideline: "guideline", tutorial_video: "tutorial video", case_record: "case record" };
const REJ = { budget: "Budget exhausted", near_duplicate: "Near-duplicate query", repeated: "Repeated query", error: "Tool error" };

const tokens = seq => { const out = [], re = /([PRS?])(x?)/g; let m; while ((m = re.exec(seq || ""))) out.push(m[2] ? "X" : m[1]); return out; };
const tokOf = s => (s.obs && s.obs.kind === "rejected") || s.err ? "X" : TOOLTOK[s.tool] || "?";

/* ---------------------------------------------------------------- state */
const S = {
  ix: null, ep: {}, models: {}, keys: new Set(), runC: {}, s1C: {},
  cond: "C2", model: "qwen3_vl_32b_instruct", cmp: "S1",
  cell: "", verdict: "", tools: "", delta: "", q: "", stepTok: null,
  id: null, step: 0, cur: null, curKey: null, list: [],
  playing: false, speed: 1, timer: 0, view: "replay", tab: "work", overlay: true, fsel: 0, trueColour: false,
  ovCond: "C2", ovMode: "abs", ovModel: null, flowMode: "agg"
};
const key = (c = S.cond, m = S.model) => `${c}__${m}`;
const has = (c, m) => S.keys.has(key(c, m));
const mName = t => (S.models[t] || {}).name || t;
const dsName = d => S.ix.datasets[d] || d;
const tName = t => (S.ix.tasks[t] || {}).name || t;
const sumOf = k => S.ix.summaries[k] || {};
const runLabel = () => `${mName(S.model)} · ${S.cond}`;

function bInfo() {
  const c = S.cmp;
  if (!c) return null;
  if (c === "S1") return S.ix.stage1[S.model] ? { kind: "s1", label: `${mName(S.model)} · Stage I direct`, short: "Stage I", model: S.model } : null;
  if (c.startsWith("m:")) {
    const m = c.slice(2);
    return m !== S.model && has(S.cond, m) ? { kind: "run", key: key(S.cond, m), label: `${mName(m)} · ${S.cond}`, short: mName(m), model: m, cond: S.cond } : null;
  }
  return c !== S.cond && has(c, S.model) ? { kind: "run", key: key(c, S.model), label: `${mName(S.model)} · ${c}`, short: c, model: S.model, cond: c } : null;
}
function bRow(b, id) {
  if (!b) return null;
  if (b.kind === "s1") { const r = (S.ix.stage1[b.model] || {})[id]; return r ? [r[0], r[1], "", "direct"] : null; }
  return sumOf(b.key)[id] || null;
}
const dScore = (a, r) => (a && a[1] != null ? a[1] : 0) - (r && r[1] != null ? r[1] : 0);

async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.json(); }
const loadRun = k => (S.runC[k] = S.runC[k] || getJSON(`data/runs/${k}.json`));
const loadS1 = m => (S.s1C[m] = S.s1C[m] || getJSON(`data/stage1/${m}.json`).catch(() => ({})));

/* ---------------------------------------------------------------- answers */
function parseMaybe(v) {
  if (typeof v === "string") { const t = v.trim(); if (/^[\[{]/.test(t)) { try { return JSON.parse(t); } catch (e) { /* plain text */ } } }
  return v;
}
const norm = s => String(s == null ? "" : s).toLowerCase().replace(/[<>"']/g, "").replace(/[\s_]+/g, " ").replace(/\s*,\s*/g, ",").trim();
function listOf(task, v) {
  v = parseMaybe(v);
  if (v == null || v === "") return [];
  if (Array.isArray(v)) return v.map(x => typeof x === "string" ? x : Array.isArray(x) ? `<${x.join(", ")}>` : x && typeof x === "object" ? String(x.label || x.instrument || JSON.stringify(x)) : String(x));
  if (typeof v === "object") return Object.values(v).flat().map(String);
  const s = String(v);
  if (task === "triplet_detection" && s.includes("<")) return s.match(/<[^>]*>/g) || [s];
  return s.split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
}
const asDict = v => { v = parseMaybe(v); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
const numEq = (a, b) => a != null && b != null && Number(a) === Number(b);
function iou(a, b) {
  const iw = Math.max(0, Math.min(a.x1 + a.w, b.x1 + b.w) - Math.max(a.x1, b.x1));
  const ih = Math.max(0, Math.min(a.y1 + a.h, b.y1 + b.h) - Math.max(a.y1, b.y1));
  const i = iw * ih, u = a.w * a.h + b.w * b.h - i;
  return u > 0 ? i / u : 0;
}
const bestIoU = (bx, gts) => Math.max(0, ...(gts || []).filter(g => norm(g.instrument) === norm(bx.instrument)).map(g => iou(g, bx)));
const predOf = (tr, ep) => ep.task === "tool_localization" ? tr.boxes : tr.pred;

function ansHTML(ep, v, ref) {
  const task = ep.task;
  if (task === "tool_localization") {
    const bx = Array.isArray(v) ? v : [];
    if (!bx.length) return `<span class="na">no box</span>`;
    return bx.map(b => { const u = bestIoU(b, ref); return `<span class="lab ${ref ? (u >= .5 ? "hit" : "miss") : ""}">${esc(b.instrument)}${ref ? ` · IoU ${u.toFixed(2)}` : ""}</span>`; }).join("");
  }
  if (v == null || v === "") return `<span class="na">no answer</span>`;
  if (task === "phase_recognition") {
    const s = typeof v === "string" ? v : JSON.stringify(v);
    return `<span class="lab ${ref != null ? (norm(s) === norm(ref) ? "hit" : "miss") : ""}">${esc(s)}</span>`;
  }
  if (task === "cvs_assessment" || task === "skill_assessment") {
    const d = asDict(v), g = ref ? asDict(ref) : null, keys = Object.keys(g || d);
    if (!keys.length) return `<span class="na">${esc(String(v).slice(0, 120))}</span>`;
    return `<span class="kv">${keys.map(k => `<span class="${g ? (numEq(d[k], g[k]) ? "hit" : "miss") : ""}"><i>${esc((KEYLAB[k] || k).split(" ").slice(0, task === "cvs_assessment" ? 1 : 2).join(" "))}</i>${esc(d[k] == null ? "–" : d[k])}</span>`).join("")}</span>`;
  }
  const L = listOf(task, v), G = ref != null ? new Set(listOf(task, ref).map(norm)) : null;
  if (!L.length) return `<span class="na">∅ empty set</span>`;
  return L.map(x => `<span class="lab ${G ? (G.has(norm(x)) ? "hit" : "miss") : ""}">${esc(x)}</span>`).join("");
}
function labelsFrom(prompt) {
  const m = /(?:following list|following labels|one of)[^:\n]*:\s*\n([\s\S]*?)(?:\n\s*\n|\n(?:Use|Reply|Return|Output|Answer|Example|Respond|Only)\b|$)/i.exec(prompt || "");
  if (!m) return null;
  const L = m[1].split("\n").map(s => s.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim()).filter(Boolean);
  return L.length >= 2 && L.length <= 60 && L.every(s => s.length <= 90) ? L : null;
}

/* ---------------------------------------------------------------- episode facts */
const isRB = ep => ep.ds === "autolaparo" && ep.task === "phase_recognition";
const rbc = on => on ? " rb" : "";
function where(ep) {
  if (ep.variant && ep.task === "skill_assessment") return `${ep.video} · ${ep.variant}`;
  if (ep.interval) return `${ep.video} · ${clock(ep.interval[0])}–${clock(ep.interval[1])}`;
  const f = (ep.frames_meta || [])[0] || {};
  return `${ep.video} · ${f.t != null ? clock(f.t) : `frame ${f.i}`}`;
}
function caveatHTML(ep) {
  const c = [...healthHTML(key()), ...flagHTML(S.cur && S.cur.tr && S.cur.tr.flags)];
  if (isRB(ep)) c.push(`<b>Colour</b>The frame store that the paper's AutoLaparo phase runs read had red and blue swapped. Frames are shown as the agents received them, so “blue dye” in a thought is this artefact. <button type="button" class="lnk" data-act="rb">${S.trueColour ? "show as the agent saw it" : "show true colours"}</button> · <a href="${ISSUES}">known issue 2</a>`);
  if (ep.ds === "pitvis") c.push(`<b>Alignment</b>PitVis labels describe second <i>s</i> of the video, but the paper's records attach frame <i>s</i> (second <i>s</i>/24), so the frame can miss the labelled moment. <a href="${ISSUES}">Known issue 1</a>.`);
  if (ep.task === "cvs_assessment" || ep.task === "skill_assessment") c.push(`<b>Frames</b>Stage II agents saw 4 frames of the interval; the Stage I direct answers saw up to 16. <a href="${ISSUES}">Known issue 5</a>.`);
  return c.length ? `<div class="cav">${c.map(x => `<p>${x}</p>`).join("")}</div>` : "";
}
const runMeta = k => S.ix.runs.find(r => r.key === k) || {};
function healthHTML(k) {
  const r = runMeta(k), h = r.health || {}, n = r.n || 1, out = [];
  if ((h.eps_leak || 0) / n > .02) out.push(`<b>Run fault</b>In ${h.eps_leak} of ${n} episodes of this run, the first perceive or retrieve call was rejected as a repeat or as over budget. A fresh episode cannot produce that: tool state carried over from other episodes, so this agent had its tools largely unavailable. Its paper score for this condition reflects that.`);
  if ((h.perceive_oom_calls || 0) / Math.max(1, h.perceive_calls || 0) > .02) out.push(`<b>Run fault</b>${h.perceive_oom_calls} of ${h.perceive_calls} perceive calls in this run failed with a CUDA out-of-memory error in the perception backend${h.eps_oom ? ` (${h.eps_oom} episodes never received a perception)` : ""}.`);
  return out;
}
function flagHTML(flags) {
  const out = [];
  if ((flags || []).includes("leak")) out.push(`<b>Fault</b>This episode's first tool call was rejected as a repeat or as over budget, which only state from another episode can cause.`);
  if ((flags || []).includes("oom")) out.push(`<b>Fault</b>Every perceive call in this episode failed with a CUDA out-of-memory error.`);
  return out;
}
function sameSurgery(ep, o) {
  const fam = ["cholec80", "cholec80-CVS", "cholect50"];
  if (!o.case_ds || !fam.includes(o.case_ds) || !fam.includes(ep.ds)) return false;
  const a = (String(ep.video).match(/\d+/) || [])[0], b = (String(o.case_video).match(/\d+/) || [])[0];
  return a != null && b != null && +a === +b;
}
const vdot = (v, sm) => `<i class="vd v-${v || "none"}${sm ? " sm" : ""}" title="${VERD[v] || ""}"></i>`;
const seqHTML = (seq, direct) => `<span class="seq" aria-hidden="true">${direct ? `<i class="td"></i>` : tokens(seq).map(t => `<i class="${TOKEN[t].cls}"></i>`).join("")}</span>`;
const scoreTxt = sc => sc && sc.s != null ? sc.s.toFixed(2) + (sc.mae != null ? ` · MAE ${sc.mae}` : "") : "–";

/* ---------------------------------------------------------------- hero: dot-matrix counters */
const GLY = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"], "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"], "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"], "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"], "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"], "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ",": ["000", "000", "000", "000", "011", "001", "010"]
};
function dotMatrix(cv) {
  const txt = Number(cv.dataset.n).toLocaleString("en"), p = 7, r = 2.5, cols = [];
  for (const ch of txt) { const g = GLY[ch] || GLY["0"]; for (let x = 0; x < g[0].length; x++) cols.push(g.map(row => row[x] === "1")); cols.push(Array(7).fill(false)); }
  cols.pop();
  const W = cols.length * p + 2, H = 7 * p + 2, dpr = window.devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
  const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
  const dot = (x, y, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  const draw = prog => {
    ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, W, H);
    for (let x = 0; x < cols.length; x++) for (let y = 0; y < 7; y++) if (!(cols[x][y] && x <= prog)) dot(x * p + p / 2, y * p + p / 2, "#dbe4e8");
    for (const [c, dx, op] of [["#19b3c9", 1.3, "source-over"], ["#1d5fbf", 0, "multiply"]]) {
      ctx.globalCompositeOperation = op;
      for (let x = 0; x <= Math.min(prog, cols.length - 1); x++) for (let y = 0; y < 7; y++) if (cols[x][y]) dot(x * p + p / 2 + dx, y * p + p / 2 + dx * .7, c);
    }
  };
  if (still || !("IntersectionObserver" in window)) return draw(cols.length);
  draw(-1);
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting)) return;
    io.disconnect();
    let t0 = null;
    const step = ts => { t0 = t0 || ts; const prog = Math.floor((ts - t0) / 26); draw(prog); if (prog < cols.length) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  io.observe(cv);
}
function hero() {
  const ix = S.ix;
  const agents = new Set(ix.runs.filter(r => r.cond === "C2").map(r => r.model)).size;
  let calls = 0;
  for (const k in ix.summaries) for (const id in ix.summaries[k]) calls += tokens(ix.summaries[k][id][2]).filter(t => t !== "S").length;
  const n = ix.runs.reduce((a, r) => a + r.n, 0);
  const stats = [[ix.episodes.length, "hard episodes"], [agents, "agents in C2"], [n, "trajectories"], [calls, "tool calls"]];
  $("#stats").innerHTML = stats.map(([v, l]) => `<figure class="dm"><canvas data-n="${v}" aria-hidden="true"></canvas><figcaption><span class="sr">${v.toLocaleString("en")} </span>${l}</figcaption></figure>`).join("");
  $$("#stats canvas").forEach(dotMatrix);
}

/* ---------------------------------------------------------------- overview: matrix */
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const SEQ = [[0, "#f3f6f7"], [.1, "#cdeef4"], [.3, "#9fdbe6"], [.55, "#19b3c9"], [.8, "#1d5fbf"], [1, "#0c1f33"]].map(([s, c]) => [s, hex(c)]);
const NEG = [[0, hex("#f3f6f7")], [1, hex("#ff5a5f")]], POS = [[0, hex("#f3f6f7")], [1, hex("#1d5fbf")]];
function ramp(stops, t) {
  t = clamp(t, 0, 1);
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    const [s0, c0] = stops[i - 1], [s1, c1] = stops[i], f = (t - s0) / (s1 - s0 || 1);
    return `rgb(${c0.map((x, j) => Math.round(x + (c1[j] - x) * f))})`;
  }
  return `rgb(${stops[stops.length - 1][1]})`;
}
const SEQ_MAX = .6;  /* hard-set scores are low by construction: saturate the ramp at 60 */
const seqColor = v => v == null ? ["transparent", "#8aa0b0"] : [ramp(SEQ, v / SEQ_MAX), v / SEQ_MAX > .45 ? "#fff" : "#0c1f33"];
const divColor = x => x == null ? ["transparent", "#8aa0b0"] : [ramp(x < 0 ? NEG : POS, Math.abs(x) / .3), Math.abs(x) > .17 ? "#fff" : "#0c1f33"];

function overview() {
  const tabs = [["C2", "C2 · perceive + retrieve"], ["C1", "C1 · perceive only"], ["C2R", "C2R · retrieve only"], ["S1", "Stage I · direct"]];
  $("#ovTabs").innerHTML = tabs.map(([k, l]) => `<button type="button" data-ov="${k}" aria-pressed="${S.ovCond === k}">${l}</button>`).join("");
  if (S.ovCond === "S1") S.ovMode = "abs";
  $("#ovMode").innerHTML = [["abs", "score"], ["delta", "Δ vs Stage I"]].map(([k, l]) => `<button type="button" data-mode="${k}" aria-pressed="${S.ovMode === k}"${S.ovCond === "S1" && k === "delta" ? " disabled" : ""}>${l}</button>`).join("");
  matrix(); flowPanel();
}
function matrix() {
  const M = S.ix.metrics, c = S.ovCond, d = S.ovMode === "delta" && c !== "S1";
  const rows = S.ix.models.filter(m => M[`${c}|${m.tag}`]);
  const runCond = c === "S1" ? "C2" : c;
  const sel = S.ovModel || S.model;
  let h = `<h3>${c === "S1" ? "Stage I, direct answers" : `${c}, ${esc(S.ix.conditions[c])}`}</h3><p class="k">${d ? "Δ paper score against the same agent's Stage I answers on the same episodes, in points." : "Paper metric × 100 on SurgKnowBench-Hard (macro-F1, F1@0.5, accuracy, per-criterion accuracy, weighted κ)."}</p>`;
  h += `<div class="mx" style="--n:${COLS.length}"><div class="mx-corner">${rows.length} agents × ${COLS.length} cells</div>`;
  h += [["spatial", 7], ["temporal", 8], ["workflow", 2]].map(([dm, n]) => `<div class="mx-dom" style="grid-column:span ${n};--dc:${DOMC[dm]}">${dm}</div>`).join("");
  h += COLS.map(([ds, t]) => `<div class="mx-ch"><span>${esc(dsName(ds))} <i>${TSHORT[t]}</i></span></div>`).join("");
  for (const m of rows) {
    const vals = M[`${c}|${m.tag}`], base = M[`S1|${m.tag}`] || {}, ok = has(runCond, m.tag);
    const hw = c !== "S1" && healthHTML(key(c, m.tag)).length;
    h += `<button type="button" class="mx-rh" data-model="${m.tag}" aria-pressed="${sel === m.tag}"${hw ? ' title="harness fault in this run: open its episodes for details"' : ""}><b>${esc(m.name)}${hw ? ' <em class="flt">⚠</em>' : ""}</b><small>${esc(m.group)}</small></button>`;
    h += COLS.map(([ds, t]) => {
      const k = `${ds}/${t}`, v = vals[k], b = base[k], x = d ? (v != null && b != null ? v - b : null) : v;
      const [bg, fg] = d ? divColor(x) : seqColor(x);
      const on = S.cell === k && S.model === m.tag && S.cond === runCond;
      const tip = `${m.name} · ${dsName(ds)} ${tName(t)}: ${v == null ? "n/a" : (100 * v).toFixed(1)}${c !== "S1" && b != null ? ` (Stage I ${(100 * b).toFixed(1)})` : ""}`;
      return `<button type="button" class="mx-c${on ? " on" : ""}" data-model="${m.tag}" data-cell="${k}"${ok ? "" : " disabled"} style="background:${bg};color:${fg}" title="${esc(tip)}">${x == null ? "·" : (d && x > 0 ? "+" : "") + Math.round(100 * x)}</button>`;
    }).join("");
  }
  h += `</div>`;
  const grad = d ? "linear-gradient(90deg,#ff5a5f,#f3f6f7,#1d5fbf)" : `linear-gradient(90deg,${SEQ.map(([s, cc]) => `rgb(${cc}) ${s * 100}%`).join(",")})`;
  if (rows.some(m => c !== "S1" && healthHTML(key(c, m.tag)).length)) h += `<p class="k" style="margin:10px 0 0">⚠ harness fault in that run (tool state carried over between episodes, or perception out of GPU memory); its score is not a measure of tool use.</p>`;
  h += `<div class="leg"><span>${d ? "−30" : "0"}</span><i style="background:${grad}"></i><span>${d ? "+30 points" : "60+"}</span><span>· click a cell to open its episodes</span></div>`;
  $("#matrix").innerHTML = h;
}

/* ---------------------------------------------------------------- flow: trajectories by step */
function flowSVG(sums, { highlight = null, dark = false, W = 640, H = 330, runKey = "" } = {}) {
  const eps = Object.values(sums).map(r => ({ v: r[0], t: tokens(r[2]) })).filter(e => e.t.length);
  const N = eps.length;
  if (!N) return `<p class="empty">No trajectories.</p>`;
  const L = Math.max(2, Math.min(9, Math.max(...eps.map(e => e.t.length))));
  const cap = t => t.length > L ? [...t.slice(0, L - 1), t[t.length - 1]] : t;
  eps.forEach(e => { e.t = cap(e.t); });
  const padT = 22, padB = 6, padX = 4, nw = 12, gap = 7;
  const cols = Array.from({ length: L }, () => ({}));
  eps.forEach((e, i) => e.t.forEach((t, c) => { (cols[c][t] = cols[c][t] || { t, c, eps: [] }).eps.push(i); }));
  const k = (H - padT - padB - gap * (ORDER.length - 1)) / N;
  const xs = c => padX + c * (W - 2 * padX - nw - 34) / (L - 1);
  cols.forEach((col, c) => { let y = padT; ORDER.forEach(t => { const nd = col[t]; if (!nd) return; nd.x = xs(c); nd.y = y; nd.h = Math.max(1.5, nd.eps.length * k); nd.o = nd.y; nd.i = nd.y; y += nd.h + gap; }); });
  let links = "";
  for (let c = 0; c < L - 1; c++) ORDER.forEach(a => {
    const s = cols[c][a]; if (!s) return;
    ORDER.forEach(b => {
      const d = cols[c + 1][b]; if (!d) return;
      const n = s.eps.filter(i => eps[i].t[c + 1] === b).length; if (!n) return;
      const hh = n * k, x0 = s.x + nw, x1 = d.x, y0 = s.o, y1 = d.i, xm = (x0 + x1) / 2;
      s.o += hh; d.i += hh;
      links += `<path class="fl-l ${TOKEN[a].cls}" style="--d:${c * 110}ms" d="M${x0} ${y0}C${xm} ${y0} ${xm} ${y1} ${x1} ${y1}V${y1 + hh}C${xm} ${y1 + hh} ${xm} ${y0 + hh} ${x0} ${y0 + hh}Z"><title>step ${c + 1} ${TOKEN[a].name} → step ${c + 2} ${TOKEN[b].name}: ${n} episodes</title></path>`;
    });
  });
  let nodes = "", heads = "";
  cols.forEach((col, c) => {
    heads += `<text class="fl-h" x="${xs(c) + nw / 2}" y="11" text-anchor="middle">${c === 0 ? "step 1" : c + 1}</text>`;
    ORDER.forEach(t => {
      const nd = col[t]; if (!nd) return;
      const n = nd.eps.length, nc = nd.eps.filter(i => eps[i].v === "correct").length;
      let inner = "";
      if (t === "S") {
        let y = nd.y;
        ["correct", "partial", "wrong", "none"].forEach(v => { const m = nd.eps.filter(i => eps[i].v === v).length; if (!m) return; inner += `<rect class="vf v-${v}" x="${nd.x}" y="${y}" width="${nw}" height="${Math.max(m * k, .8)}"/>`; y += m * k; });
      }
      nodes += `<g class="fl-n ${TOKEN[t].cls}" data-c="${c}" data-t="${t}" data-run="${runKey}" tabindex="0" role="button" aria-label="Step ${c + 1}, ${TOKEN[t].name}, ${n} episodes"><rect class="nb" x="${nd.x}" y="${nd.y}" width="${nw}" height="${nd.h}"/>${inner}${nd.h > 13 ? `<text x="${nd.x + nw + 3}" y="${nd.y + 10}">${n}</text>` : ""}<title>Step ${c + 1} · ${TOKEN[t].name} · ${n} episodes${t === "S" ? ` · ${pc(nc / n)}% fully correct` : ""} · click to list them</title></g>`;
    });
  });
  let hl = "";
  if (highlight && highlight.length) {
    const pts = cap(highlight).map((tk, c) => { const nd = cols[c] && cols[c][tk]; return nd ? [nd.x + nw / 2, nd.y + nd.h / 2] : null; }).filter(Boolean);
    if (pts.length) {
      let d = `M${pts[0][0]} ${pts[0][1]}`;
      for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], xm = (x0 + x1) / 2; d += `C${xm} ${y0} ${xm} ${y1} ${x1} ${y1}`; }
      hl = `<path class="fl-hl-glow" d="${d}"/><path class="fl-hl" d="${d}"/>${pts.map(([x, y]) => `<circle class="fl-hl-dot" cx="${x}" cy="${y}" r="4.5"/>`).join("")}`;
    }
  }
  return `<svg class="flow${dark ? " dark" : ""}${hl ? " hl" : ""}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tool calls of ${N} trajectories by step">${heads}<g>${links}</g><g>${nodes}</g>${hl}</svg>`;
}
function runStats(sums) {
  const rows = Object.values(sums), n = rows.length || 1;
  let P = 0, R = 0, X = 0, steps = 0, c = 0;
  rows.forEach(r => { const t = tokens(r[2]); steps += t.length; t.forEach(x => { if (x === "P") P++; else if (x === "R") R++; else if (x === "X") X++; }); if (r[0] === "correct") c++; });
  return [[(steps / n).toFixed(1), "steps / episode"], [(P / n).toFixed(2), "perceive"], [(R / n).toFixed(2), "retrieve"], [(X / n).toFixed(2), "rejected"], [pc(c / n) + "%", "fully correct"]]
    .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join("");
}
function flowPanel() {
  const c = S.ovCond === "S1" ? "C2" : S.ovCond;
  const m = [S.ovModel, S.model].find(x => x && has(c, x)) || (S.ix.runs.find(r => r.cond === c) || {}).model;
  const k = key(c, m), sums = sumOf(k), n = Object.keys(sums).length;
  const canHl = S.id && k === key() && sums[S.id];
  $("#flowHead").innerHTML = `<h3>How ${esc(mName(m))} proceeds</h3><p class="k">${n} trajectories in ${c}, by step. Band width = episodes; submit nodes split by outcome. Click a node to list its episodes.</p>`;
  $("#flowMode").innerHTML = [["agg", "aggregate"], ["ep", "+ this episode"]].map(([v, l]) => `<button type="button" data-flow="${v}" aria-pressed="${S.flowMode === v}"${v === "ep" && !canHl ? " disabled" : ""}>${l}</button>`).join("");
  $("#flow").innerHTML = flowSVG(sums, { highlight: S.flowMode === "ep" && canHl ? tokens(sums[S.id][2]) : null, runKey: k });
  $("#flowStats").innerHTML = runStats(sums);
}

/* ---------------------------------------------------------------- explorer: filters and list */
function seg(sel, items, cur, f, disabled) {
  $(sel).innerHTML = items.map(([v, l]) => `<button type="button" data-f="${f}" data-v="${v}" aria-pressed="${cur === v}"${disabled ? " disabled" : ""}>${l}</button>`).join("");
}
function controls() {
  const ix = S.ix;
  $("#fCond").innerHTML = ["C2", "C1", "C2R"].map(c => `<button type="button" data-cond="${c}" aria-pressed="${S.cond === c}" title="${esc(ix.conditions[c])}${has(c, S.model) ? "" : " (not run for this agent)"}"${has(c, S.model) ? "" : ' class="na"'}>${c}</button>`).join("");
  const groups = [...new Set(ix.models.map(m => m.group))];
  $("#fModel").innerHTML = groups.map(g => `<optgroup label="${esc(g)}">${ix.models.filter(m => m.group === g).map(m => `<option value="${m.tag}"${m.tag === S.model ? " selected" : ""}${has(S.cond, m.tag) ? "" : " disabled"}>${esc(m.name)}</option>`).join("")}</optgroup>`).join("");
  const same = ["C2", "C1", "C2R"].filter(c => c !== S.cond && has(c, S.model));
  const others = ix.models.filter(m => m.tag !== S.model && has(S.cond, m.tag));
  $("#fVs").innerHTML = `<option value=""${S.cmp ? "" : " selected"}>no comparison</option>`
    + (ix.stage1[S.model] ? `<option value="S1"${S.cmp === "S1" ? " selected" : ""}>Stage I · same agent, direct</option>` : "")
    + same.map(c => `<option value="${c}"${S.cmp === c ? " selected" : ""}>${c} · same agent, ${esc(ix.conditions[c])}</option>`).join("")
    + `<optgroup label="Other agent, ${S.cond}">${others.map(m => `<option value="m:${m.tag}"${S.cmp === "m:" + m.tag ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</optgroup>`;
  $("#fTask").innerHTML = `<option value="">all ${COLS.length} dataset × task</option>` + ["spatial", "temporal", "workflow"].map(dm => `<optgroup label="${dm}">${COLS.filter(([, t]) => ix.tasks[t].domain === dm).map(([ds, t]) => `<option value="${ds}/${t}"${S.cell === `${ds}/${t}` ? " selected" : ""}>${esc(dsName(ds))} · ${esc(tName(t))}</option>`).join("")}</optgroup>`).join("");
  seg("#fVerdict", [["", "all"], ["correct", "✓"], ["partial", "◐"], ["wrong", "✗"]], S.verdict, "verdict");
  seg("#fTools", [["", "any"], ["P", "perceive"], ["R", "retrieve"], ["X", "rejected"], ["0", "none"], ["F", "⚠ fault"]], S.tools, "tools");
  const b = bInfo();
  seg("#fDelta", [["", "all"], ["up", "▲ better"], ["down", "▼ worse"], ["same", "= same"]], S.delta, "delta", !b);
  $("#fQ").value = S.q;
  $("#fChips").innerHTML = S.stepTok ? `<button type="button" class="tokchip" data-act="clearTok" title="remove this filter">step ${S.stepTok.c + 1} = ${TOKEN[S.stepTok.t].name} ✕</button>` : "";
}
function filtered(skipDelta) {
  const A = sumOf(key()), b = bInfo(), q = S.q.toLowerCase();
  return S.ix.episodes.filter(e => {
    const a = A[e.id];
    if (!a) return false;
    if (S.cell && `${e.ds}/${e.task}` !== S.cell) return false;
    if (S.verdict && a[0] !== S.verdict) return false;
    const tk = tokens(a[2]);
    if (S.tools === "F" ? !(a[4] || []).length : S.tools === "0" ? tk.some(t => t !== "S") : S.tools && !tk.includes(S.tools)) return false;
    if (S.stepTok && tk[S.stepTok.c] !== S.stepTok.t) return false;
    if (!skipDelta && S.delta && b) {
      const r = bRow(b, e.id); if (!r) return false;
      const d = dScore(a, r);
      if (S.delta === "up" ? !(d > 1e-9) : S.delta === "down" ? !(d < -1e-9) : Math.abs(d) > 1e-9) return false;
    }
    if (q && !(e.id.toLowerCase().includes(q) || String(e.video).toLowerCase().includes(q) || JSON.stringify(e.gt).toLowerCase().includes(q))) return false;
    return true;
  });
}
function renderList() {
  const A = sumOf(key()), b = bInfo(), L = S.list = filtered();
  let up = 0, down = 0;
  if (b) filtered(true).forEach(e => { const d = dScore(A[e.id], bRow(b, e.id)); if (d > 1e-9) up++; else if (d < -1e-9) down++; });
  const nC = L.filter(e => A[e.id][0] === "correct").length;
  $("#railHead").innerHTML = `<div class="rh-n"><b>${L.length}</b><span>of ${Object.keys(A).length} episodes · ${L.length ? pc(nC / L.length) : 0}% correct</span></div>`
    + (b ? `<div class="rh-d"><span class="up">▲ ${up} better</span><span class="dn">▼ ${down} worse</span><small>than ${esc(b.short)}</small></div>` : "");
  $("#list").innerHTML = L.map(e => {
    const a = A[e.id], r = b ? bRow(b, e.id) : null, d = r ? dScore(a, r) : 0;
    return `<button type="button" class="ep" data-id="${esc(e.id)}"${e.id === S.id ? ' aria-current="true"' : ""}>`
      + (e.thumbs[0] ? `<img src="${img("t", e.thumbs[0])}" alt="" loading="lazy" class="${isRB(e) && !S.trueColour ? "rbi" : ""}">` : gone(e.ds, null, "", dsName(e.ds)))
      + `<span class="ep-t"><b>${esc(dsName(e.ds))} <i>${TSHORT[e.task]}</i></b><small>${esc(where(e))}</small>${seqHTML(a[2])}</span>`
      + `<span class="ep-v">${(a[4] || []).length ? `<em class="flt" title="harness fault: ${esc(a[4].join(", "))}">⚠</em>` : ""}${vdot(a[0])}${r ? `${d > 1e-9 ? '<em class="up">▲</em>' : d < -1e-9 ? '<em class="dn">▼</em>' : "<em>=</em>"}${vdot(r[0], true)}` : ""}</span></button>`;
  }).join("") || `<p class="empty">No episode matches these filters.</p>`;
}
function markList() {
  $$("#list .ep").forEach(el => { if (el.dataset.id === S.id) el.setAttribute("aria-current", "true"); else el.removeAttribute("aria-current"); });
  const on = $(`#list .ep[aria-current="true"]`);
  if (on) { const L = $("#list"), r = on.getBoundingClientRect(), lr = L.getBoundingClientRect(); if (r.top < lr.top || r.bottom > lr.bottom) L.scrollTop += r.top - lr.top - lr.height / 3; }
}
function normalize() {
  if (!has(S.cond, S.model)) { const m = S.ix.models.find(x => has(S.cond, x.tag)); if (m) S.model = m.tag; }
  if (S.cmp && !bInfo()) S.cmp = S.ix.stage1[S.model] ? "S1" : "";
  if (!bInfo()) { S.delta = ""; if (S.view === "side") S.view = "replay"; }
}
async function refresh(keep = true) {
  normalize(); controls(); renderList();
  const ids = S.list.map(e => e.id);
  const id = keep && S.id && ids.includes(S.id) ? S.id : ids[0];
  if (!id) { pause(); S.cur = null; $("#epv").innerHTML = `<p class="empty">No episode matches these filters.</p>`; writeHash(); return; }
  await openEpisode(id, id === S.id && key() === S.curKey ? S.step : 0);
  matrix(); flowPanel();
}

/* ---------------------------------------------------------------- episode */
async function openEpisode(id, step = 0, scroll = false) {
  pause();
  S.id = id; S.fsel = 0;
  const ep = S.ep[id], k = key(), b = bInfo();
  $("#epv").classList.add("loading");
  let run, s1, bRun;
  try {
    [run, s1, bRun] = await Promise.all([loadRun(k), loadS1(S.model), b ? (b.kind === "run" ? loadRun(b.key) : loadS1(b.model)) : null]);
  } catch (err) {
    $("#epv").classList.remove("loading");
    $("#epv").innerHTML = `<p class="empty">Could not load this run: ${esc(err.message)}</p>`;
    return;
  }
  if (S.id !== id) return;
  const tr = run.episodes[id];
  S.cur = { ep, tr, s1: s1[id] || null, b, bTr: b ? (b.kind === "run" ? (bRun.episodes || {})[id] : bRun[id]) : null };
  S.curKey = k;
  S.step = clamp(step, 0, tr.steps.length);
  $("#epv").classList.remove("loading");
  renderEpisode(); markList(); writeHash();
  if (scroll) $("#explore").scrollIntoView({ behavior: still ? "auto" : "smooth" });
}
const isTimed = steps => steps.length > 0 && steps.every(s => s.dt != null) && steps[steps.length - 1].dt >= 1;
function spans(steps, byIndex = false) {
  const timed = !byIndex && isTimed(steps);
  let prev = 0;
  return steps.map((s, i) => { const end = timed ? Math.max(prev, s.dt) : i + 1; const out = [prev, end]; out.timed = timed; prev = end; return out; });
}
function renderEpisode() {
  const { ep, tr, b, bTr, s1 } = S.cur, task = S.ix.tasks[ep.task];
  const third = b && b.kind === "run" ? { lab: b.label, v: bTr ? predOf(bTr, ep) : null, sc: bTr ? bTr.score : null, none: !bTr }
    : { lab: `${mName(S.model)} · Stage I direct`, v: s1 ? (ep.task === "tool_localization" ? s1.boxes : s1.pred) : null, sc: (() => { const r = (S.ix.stage1[S.model] || {})[ep.id]; return r ? { v: r[0], s: r[1] } : null; })(), none: !s1 };
  const ref = ep.task === "tool_localization" ? ep.gt : ep.gt;
  const fm = ep.frames_meta || [];
  const sub = ep.interval ? `${clock(ep.interval[0])}–${clock(ep.interval[1])} · ${ep.frames.length} of ${ep.n_source_frames} frames` : ep.variant && ep.task === "skill_assessment" ? `${ep.variant} · ${ep.frames.length} of ${ep.n_source_frames} frames` : `frame ${fm[0] ? fm[0].i : "?"} · ${fm[0] && fm[0].t != null ? clock(fm[0].t) : ""}`;
  $("#epv").innerHTML = `
    <div class="eh">
      <div>
        <p class="eyebrow"><span class="dom" style="--dc:${DOMC[task.domain]}">${task.domain}</span><span>${esc(dsName(ep.ds))} · ${esc(task.name)}</span><span>${esc(ep.procedure || "")}</span></p>
        <h3>${esc(ep.video)}<span>${esc(sub)}</span></h3>
        <p class="meta"><code>${esc(ep.id)}</code> · ${esc(runLabel())} · ${tr.steps.length} steps${isTimed(tr.steps) ? ` in ${fmtT(tr.dt)}` : " · step timing not logged"}${tr.term && tr.term !== "success" ? ` · ended by ${esc(tr.term)}` : ""}${tr.contract ? ` · contract ${esc(tr.contract)}` : ""}</p>
      </div>
      <div class="stamp v-${tr.score.v}"><b>${VERD[tr.score.v]}</b><small>score ${scoreTxt(tr.score)}</small></div>
    </div>
    <dl class="ans3">
      <div class="a-gt"><dt>Ground truth</dt><dd>${ansHTML(ep, ep.gt, null)}</dd></div>
      <div class="a-a"><dt><span>${esc(runLabel())}</span>${vdot(tr.score.v, true)}</dt><dd>${ansHTML(ep, predOf(tr, ep), ref)}</dd></div>
      <div class="a-b"><dt><span>${esc(third.lab)}</span>${third.sc ? vdot(third.sc.v, true) : ""}</dt><dd>${third.none ? `<span class="na">not available</span>` : ansHTML(ep, third.v, ref)}</dd></div>
    </dl>
    ${caveatHTML(ep)}
    <div class="tl" id="tl"></div>
    <div class="vt" id="vt" role="tablist"></div>
    <div id="view"></div>
    <div class="cmp" id="cmp"></div>`;
  renderTimeline(); renderView(); renderCompare();
}

/* timeline (lanes per tool, playhead, B lane) */
function renderTimeline() {
  const { tr, b, bTr } = S.cur, hasB = b && b.kind === "run" && bTr;
  const byIdx = !isTimed(tr.steps) || (hasB && !isTimed(bTr.steps));
  const sp = spans(tr.steps, byIdx), bSp = hasB ? spans(bTr.steps, byIdx) : null;
  const T = Math.max(sp.length ? sp[sp.length - 1][1] : 1, bSp && bSp.length ? bSp[bSp.length - 1][1] : 0) || 1;
  const lanes = ["perceive", "retrieve", "submit"];
  if (tr.steps.some(s => !lanes.includes(s.tool))) lanes.push("other");
  const laneOf = s => lanes.includes(s.tool) ? s.tool : "other";
  const bar = (s, i, span, isB) => {
    const tk = tokOf(s), l = span[0] / T * 100, w = (span[1] - span[0]) / T * 100;
    const tip = `${isB ? "B · " : ""}step ${i + 1} · ${s.tool}${tk === "X" ? " (rejected)" : ""} · ${fmtT(span[1] - span[0])}`;
    return isB ? `<span class="bar ${TOKEN[tk].cls}" style="left:${l}%;width:${w}%" title="${esc(tip)}"></span>`
      : `<button type="button" class="bar ${TOKEN[tk].cls}" data-step="${i + 1}" style="left:${l}%;width:${w}%" title="${esc(tip)}">${i + 1}</button>`;
  };
  const tickStep = (() => { const raw = T / 5, p = Math.pow(10, Math.floor(Math.log10(raw))); return [1, 2, 5, 10].map(x => x * p).find(x => x >= raw) || raw; })();
  const ticks = []; for (let t = 0; t <= T + 1e-9; t += tickStep) ticks.push(t);
  const timed = !byIdx;
  const speeds = [[.5, "½×"], [1, "1×"], [2, "2×"], [4, "4×"]];
  $("#tl").innerHTML = `
    <div class="tl-ctl">
      <button type="button" class="pb" data-act="play">${S.playing ? "❚❚ pause" : "▶ play"}</button>
      <button type="button" class="ib" data-act="first" aria-label="First step">|◀</button>
      <button type="button" class="ib" data-act="prev" aria-label="Previous step">◀</button>
      <button type="button" class="ib" data-act="next" aria-label="Next step">▶</button>
      <div class="seg" role="group" aria-label="Speed">${speeds.map(([v, l]) => `<button type="button" data-speed="${v}" aria-pressed="${S.speed === v}">${l}</button>`).join("")}</div>
      <span class="tl-st" id="tlSt" aria-live="polite"></span>
      <span class="tl-keys">← → step · space play · ↑ ↓ episode</span>
    </div>
    <div class="tl-g">
      <div class="tl-labs">${lanes.map(l => `<span>${l}</span>`).join("")}${bSp ? `<span class="bl">B · ${esc(b.short)}</span>` : ""}<span></span></div>
      <div class="tl-tr">
        ${lanes.map(l => `<div class="ln">${tr.steps.map((s, i) => laneOf(s) === l ? bar(s, i, sp[i]) : "").join("")}</div>`).join("")}
        ${bSp ? `<div class="ln b">${bTr.steps.map((s, i) => bar(s, i, bSp[i], true)).join("")}</div>` : ""}
        <div class="ax">${timed ? ticks.map(t => `<span style="left:${t / T * 100}%">${fmtT(t)}</span>`).join("") : `<span>steps (no timing)</span>`}</div>
        <div class="ph" id="ph"></div>
      </div>
    </div>`;
  S.cur.T = T; S.cur.sp = sp;
  markTimeline();
}
function markTimeline() {
  const { tr, sp, T } = S.cur, i = clamp(S.step, 0, tr.steps.length);  /* S.step can already belong to the next episode */
  $$("#tl .bar[data-step]").forEach(el => { const n = +el.dataset.step; el.classList.toggle("on", n === i); el.classList.toggle("fut", n > i); });
  const ph = $("#ph"); if (ph) ph.style.left = `${i === 0 ? 0 : sp[i - 1][1] / T * 100}%`;
  const s = tr.steps[i - 1];
  const st = $("#tlSt"); if (st) st.textContent = `step ${i} / ${tr.steps.length} · ${i === 0 ? "task" : s.tool + (tokOf(s) === "X" ? " (rejected)" : "")}${i && sp[i - 1].timed ? ` · t = ${fmtT(sp[i - 1][1])}` : ""}`;
  const pb = $("#tl .pb"); if (pb) { pb.classList.toggle("on", S.playing); pb.textContent = S.playing ? "❚❚ pause" : "▶ play"; }
}

/* view tabs */
function renderView() {
  const b = S.cur.b;
  $("#vt").innerHTML = `<button type="button" role="tab" data-view="replay" aria-selected="${S.view === "replay"}">Replay</button><button type="button" role="tab" data-view="side" aria-selected="${S.view === "side"}"${b ? "" : " disabled"}>Side by side${b ? ` · vs ${esc(b.short)}` : ""}</button><span class="hint">${b ? "" : "pick a comparison under “vs” to enable side by side"}</span>`;
  if (S.view === "side" && b) return renderSide();
  $("#view").innerHTML = `<div class="split"><div class="trs" id="trs"></div><div class="stage" id="stage"></div></div>`;
  renderTranscript(); renderStage();
}

/* transcript */
function clampP(text, n = 280) {
  const t = String(text || "");
  return `<p class="clamp">${esc(t)}</p>${t.length > n ? `<button type="button" class="more">more</button>` : ""}`;
}
function obsLine(s, ep) {
  const o = s.obs;
  if (!o) return s.raw ? `<div class="obs"><span class="arrow">→</span><span>no valid tool call</span></div><pre class="raw">${esc(s.raw)}</pre>` : "";
  let body = "";
  if (o.kind === "perceive") body = `<b>${o.proposals.length}</b> regions · ${esc(o.granularity || "")} · frame ${o.frame != null ? o.frame + 1 : "?"}/${ep.frames.length}${o.scene ? `<span class="sub">${esc(o.scene)}</span>` : ""}`;
  else if (o.kind === "evidence") { const nf = (o.frames || []).length + (o.withheld || 0); body = `<span class="evb ev-${(o.type || "text").toLowerCase()}">${esc(o.type || "?")}</span> ${esc(o.title || o.src || "")}${o.rel != null ? ` · rel ${o.rel.toFixed(2)}` : ""}${nf ? ` · ${nf} frame${nf > 1 ? "s" : ""}` : ""}`; }
  else if (o.kind === "rejected") body = `<b>${esc(REJ[o.reason] || o.reason)}</b>${o.sim != null ? ` · cos ${o.sim.toFixed(3)}` : ""}${o.src ? ` · ${esc(SRC[o.src] || o.src)}` : ""}`;
  else if (o.kind === "submit") body = `answer submitted`;
  else body = `<span class="err">${esc(String(o.text || s.err || "").replace(/^ERROR:\s*/, "").slice(0, 260))}</span>`;
  return `<div class="obs"><span class="arrow">→</span>${body}</div>`;
}
function miniPerceive(ep, o) {
  if (o.frame == null && !o.frame_img) return "";
  const fid = o.frame != null ? ep.frames[o.frame] : o.frame_img;
  return `<span class="mini${rbc(isRB(ep))}">${fid ? `<img src="${img("f", fid)}" alt="" loading="lazy" data-zoom="${img("f", fid)}" data-cap="perceive frame">` : gone(ep.ds, ep.aspect)}<span class="props">${o.proposals.map((p, j) => `<span class="prop" style="--pc:${pcol(j)};left:${p.b[0] * 100}%;top:${p.b[1] * 100}%;width:${p.b[2] * 100}%;height:${p.b[3] * 100}%"></span>`).join("")}</span></span>`;
}
function stepCard(s, n, span, ep, compact) {
  const o = s.obs || {}, tk = tokOf(s);
  const args = s.args && typeof s.args === "object" ? Object.entries(s.args).filter(([k]) => k !== "query" && !(s.tool === "submit" && k === "answer")) : [];
  let thumbs = "";
  if (compact && o.kind === "perceive") thumbs = miniPerceive(ep, o);
  if (compact && o.kind === "evidence" && ((o.frames || []).length || o.withheld)) thumbs = `<div class="fs">${(o.frames || []).slice(0, 6).map(f => `<img src="${img("e", f)}" alt="" loading="lazy" data-zoom="${img("e", f)}" data-cap="${esc(o.title || "")}">`).join("")}${o.withheld ? gone(o.fsrc, null, "wide", `${o.withheld} ${srcOf(o.fsrc).name} frame${o.withheld > 1 ? "s" : ""} not shown`) : ""}</div>`;
  return `<li class="card ${TOKEN[tk].cls}" data-card="${n}">
    <header data-step="${n}"><span class="no">${n}</span><span class="tool">${esc(s.tool)}</span>${tk === "X" ? `<span class="rej-tag">rejected</span>` : ""}<span class="t">${span && span.timed ? `+${fmtT(span[1] - span[0])} <i>@ ${fmtT(span[1])}</i>` : ""}</span></header>
    <div class="body">
      ${s.why ? `<div class="why"><b>thought</b>${clampP(s.why)}</div>` : ""}
      ${s.args && s.args.query ? `<blockquote class="q">${esc(s.args.query)}</blockquote>` : ""}
      ${s.tool === "submit" && s.args && s.args.answer != null ? `<div class="args"><span><i>answer</i>${esc(typeof s.args.answer === "string" ? s.args.answer : JSON.stringify(s.args.answer))}</span></div>` : ""}
      ${args.length ? `<div class="args">${args.map(([k, v]) => `<span><i>${esc(k)}</i>${esc(typeof v === "string" ? v : JSON.stringify(v))}</span>`).join("")}</div>` : ""}
      ${obsLine(s, ep)}${thumbs}
      ${s.err && !s.obs ? `<p class="err">${esc(s.err)}</p>` : ""}
    </div></li>`;
}
function renderTranscript() {
  const { ep, tr } = S.cur, sp = S.cur.sp || spans(tr.steps);
  const P = S.ix.prompts[tr.prompt] || "";
  $("#trs").innerHTML = `<ol class="tree">
    <li class="card" data-card="0"><header data-step="0"><span class="no">0</span><span class="tool">task</span><span class="t">${ep.frames.length} frame${ep.frames.length > 1 ? "s" : ""} in</span></header>
      <div class="body"><div class="why"><b>prompt</b>${clampP(P)}</div><div class="fs${rbc(isRB(ep))}">${ep.thumbs.map((t, i) => t ? `<img src="${img("t", t)}" alt="" data-zoom="${img("f", ep.frames[i])}" data-cap="input frame ${i + 1}">` : gone(ep.ds, null, "", `frame ${i + 1}`)).join("")}</div></div></li>
    ${tr.steps.map((s, i) => stepCard(s, i + 1, sp[i], ep, false)).join("")}
  </ol>`;
  markTranscript(false);
}
function markTranscript(scroll = true) {
  const box = $("#trs"); if (!box) return;
  let on = null;
  $$(".card", box).forEach(c => { const n = +c.dataset.card; c.classList.toggle("on", n === S.step); c.classList.toggle("fut", n > S.step); if (n === S.step) on = c; });
  if (on && scroll) { const d = on.getBoundingClientRect().top - box.getBoundingClientRect().top; box.scrollBy({ top: d - 48, behavior: still ? "auto" : "smooth" }); }
}

/* workspace */
function renderStage() {
  const el = $("#stage"); if (!el) return;
  const tabs = [["work", "Workspace"], ["graph", "Run graph"], ["prompt", "Prompts"]];
  el.innerHTML = `<div class="st-bar"><div role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${S.tab === k}">${l}</button>`).join("")}</div><span class="st-live${S.playing ? " on" : ""}"><i>●</i> ${S.playing ? "replaying" : "paused"}</span></div><div class="st-body" id="stBody"></div>`;
  el.classList.toggle("playing", S.playing);
  stageBody();
}
function wireHTML(call, resp, incoming) {
  return `<div class="wire${incoming ? " in" : ""}"><span class="nd a">agent</span><span class="pipe">${call ? `<span class="call">${esc(call)}</span><i class="pk"></i>` : ""}${resp ? `<i class="pk back"></i><span class="resp">${esc(resp)}</span>` : ""}</span><span class="nd">gym</span></div>`;
}
const callTxt = s => { const a = s.args && typeof s.args === "object" ? Object.entries(s.args).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(", ") : ""; const t = `${s.tool}(${a})`; return t.length > 110 ? t.slice(0, 108) + "…)" : t; };
function stageBody() {
  const box = $("#stBody"); if (!box || !S.cur) return;
  const { ep, tr } = S.cur;
  if (S.tab === "graph") {
    const sums = sumOf(key());
    box.innerHTML = `<div class="scr"><p class="st-k">All <b>${Object.keys(sums).length}</b> trajectories of ${esc(runLabel())}, this episode highlighted. Click a node to list its episodes.</p>${flowSVG(sums, { highlight: tokens((sums[S.id] || [])[2]), dark: true, W: 560, H: 320, runKey: key() })}<p class="note">Bands: episodes moving from one tool call to the next. Submit nodes are split into correct, partial and wrong.</p></div>`;
    return;
  }
  if (S.tab === "prompt") {
    const sys = S.ix.prompts[tr.sys] || "(not logged)", tp = S.ix.prompts[tr.prompt] || "(not logged)";
    box.innerHTML = `<div class="scr"><p class="st-k">What the agent was given at step 0 (images not shown here)</p><details open><summary>Task prompt</summary><pre class="dark-pre">${esc(tp)}</pre></details><details><summary>System prompt · tools and rules (${sys.length.toLocaleString("en")} chars)</summary><pre class="dark-pre">${esc(sys)}</pre></details></div>`;
    return;
  }
  const i = S.step;
  box.innerHTML = i === 0 ? taskScreen(ep, tr) : stepScreen(ep, tr, tr.steps[i - 1], i);
}
function taskScreen(ep, tr) {
  const k = clamp(S.fsel, 0, ep.frames.length - 1), fm = (ep.frames_meta || [])[k] || {};
  const labels = labelsFrom(S.ix.prompts[tr.prompt]);
  return `<div class="scr">${wireHTML("", `task + ${ep.frames.length} frame${ep.frames.length > 1 ? "s" : ""}`, true)}
    <p class="st-k">Step 0 · <b>task input</b>${ep.n_source_frames > ep.frames.length ? ` · ${ep.frames.length} frames sampled from ${ep.n_source_frames}` : ""}</p>
    <figure class="frm${rbc(isRB(ep))}">${ep.frames[k] ? `<img src="${img("f", ep.frames[k])}" alt="Input frame ${k + 1}" data-zoom="${img("f", ep.frames[k])}" data-cap="${esc(ep.id)} · frame ${k + 1}">` : gone(ep.ds, ep.aspect)}</figure>
    <p class="cap">frame ${k + 1}/${ep.frames.length} · ${fm.t != null ? `t = ${clock(fm.t)}` : ""} · source frame ${fm.i != null ? fm.i : "?"}</p>
    ${ep.frames.length > 1 ? `<div class="stfs${rbc(isRB(ep))}">${ep.thumbs.map((t, j) => `<button type="button" data-fsel="${j}" aria-pressed="${j === k}" aria-label="frame ${j + 1}">${t ? `<img src="${img("t", t)}" alt="">` : gone(ep.ds, ep.aspect, "", " ")}<span>${j + 1}</span></button>`).join("")}</div>` : ""}
    ${labels ? `<p class="st-k" style="margin-top:16px">label space · ${labels.length}</p><div class="chips">${labels.map(l => `<span class="lab">${esc(l)}</span>`).join("")}</div>` : ""}
    <details><summary>Task prompt</summary><pre class="dark-pre">${esc(S.ix.prompts[tr.prompt] || "")}</pre></details></div>`;
}
function stepScreen(ep, tr, s, i) {
  const o = s.obs || {}, head = (t, extra = "") => `<p class="st-k">Step ${i} · <b>${esc(t)}</b>${extra}</p>`;
  if (o.kind === "perceive") {
    const fid = o.frame != null ? ep.frames[o.frame] : o.frame_img, props = o.proposals || [];
    return `<div class="scr">${wireHTML(callTxt(s), `${props.length} candidate regions`)}${head("perceive", ` · ${esc(o.granularity || "")} · frame ${o.frame != null ? o.frame + 1 : "?"}/${ep.frames.length}`)}
      <figure class="frm${rbc(isRB(ep))}${S.overlay ? "" : " nov"}">${fid ? `<img src="${img("f", fid)}" alt="Frame with candidate regions" data-zoom="${img("f", fid)}" data-cap="perceive · step ${i}">` : gone(ep.ds, ep.aspect)}
        <div class="props">${props.map((p, j) => `<div class="prop" data-prop="${j}" style="--pc:${pcol(j)};--d:${j * 70}ms;left:${p.b[0] * 100}%;top:${p.b[1] * 100}%;width:${p.b[2] * 100}%;height:${p.b[3] * 100}%"><b>${j + 1}</b></div>`).join("")}</div></figure>
      <div class="tools-row"><button type="button" class="tog" data-act="ovl">${S.overlay ? "hide" : "show"} regions</button><span class="cap">SAM 2 regions, numbered and coloured as on the overlay image the agent received</span></div>
      ${props.length ? `<table class="ptab"><tr><th>mark on image</th><th>proposal_id in text</th><th>score</th><th>area</th><th>box x · y · w · h</th></tr>${props.map((p, j) => `<tr data-prop="${j}" style="--pc:${pcol(j)}"><td><i class="sw"></i>${j + 1}</td><td>${esc(p.id)}</td><td>${p.s.toFixed(3)}</td><td>${(p.a * 100).toFixed(1)}%</td><td>${p.b.map(x => x.toFixed(2)).join(" · ")}</td></tr>`).join("")}</table>${props.some((p, j) => String(p.id) !== String(j + 1)) ? `<p class="note">The overlay numbers regions 1…${props.length} in list order, while the text lists the backend <code>proposal_id</code>; in the paper harness the two do not match after filtering, so “region ${props[0].id}” in the text is mark 1 on the image.</p>` : ""}` : ""}
      ${o.scene ? `<p class="scene">${esc(o.scene)}</p>` : ""}</div>`;
  }
  if (o.kind === "evidence") {
    const type = (o.type || "TEXT").toUpperCase(), rb = o.case_ds === "autolaparo" && o.case_task === "phase_recognition";
    const meta = type === "TEXT" ? [o.doc && o.doc !== o.title ? o.doc : "", o.section, o.page != null ? `p. ${o.page}` : ""].filter(Boolean).join(" · ")
      : type === "VIDEO" ? `${o.span ? `${o.span[0]}–${o.span[1]} s` : ""}${o.k ? ` · ${o.k} of ${o.n} frames shown` : ""}`
      : [o.case_ds, o.case_task, o.case_video ? `video ${o.case_video}` : "", o.span ? `${o.span[0]}–${o.span[1]} s` : ""].filter(Boolean).join(" · ");
    let text = String(o.text || "");
    text = text.replace(/^[a-z_]+ > [^\n]*\n+/, "");
    return `<div class="scr">${wireHTML(callTxt(s), `${type} · relevance ${o.rel != null ? o.rel.toFixed(2) : "?"}`)}${head("retrieve", ` · ${esc(SRC[(s.args || {}).source_type] || (s.args || {}).source_type || "")}${(s.args || {}).knowledge_type ? ` · ${esc(s.args.knowledge_type)}` : ""}`)}
      ${s.args && s.args.query ? `<blockquote class="q" style="color:#fff">${esc(s.args.query)}</blockquote>` : ""}
      <div class="evc"><header><span class="evb ev-${type.toLowerCase()}">${type}</span><b>${esc(o.title || "")}</b>${o.rel != null ? `<span class="rel"><i style="--w:${clamp(o.rel, 0, 1) * 100}%"></i>rel ${o.rel.toFixed(2)}</span>` : ""}</header>
        ${meta ? `<p class="evm">${esc(meta)}</p>` : ""}
        ${(o.frames || []).length ? `<div class="evf${rbc(rb)}">${o.frames.map(f => `<img src="${img("e", f)}" alt="" loading="lazy" data-zoom="${img("e", f)}" data-cap="${esc(o.title || "")}">`).join("")}</div>` : ""}
        ${o.withheld ? goneNote(o.fsrc, o.withheld) : ""}
        ${sameSurgery(ep, o) ? `<p class="leak">This case record comes from the same surgery video as the test episode (CholecT50 VID = Cholec80 video). Known issue 6.</p>` : ""}
        ${o.text_withheld ? `<p class="note evx">The agent received ${o.text_withheld.toLocaleString("en")} characters of ${type === "VIDEO" ? "tutorial-video transcript" : type === "CASE" ? "case annotation" : "text"} from the ${type === "VIDEO" ? "video" : type === "CASE" ? "case" : "document"} named above. They are not reproduced on this site: ${type === "CASE" ? "this dataset is not cleared for sharing" : "the copyright stays with the publisher"}. <a href="#credits">Frames and licences</a></p>` : `<div class="evt">${esc(text)}</div>`}</div></div>`;
  }
  if (o.kind === "rejected") {
    const th = .95, lo = .8, x = o.sim != null ? (clamp(o.sim, lo, 1) - lo) / (1 - lo) * 100 : null;
    return `<div class="scr">${wireHTML(callTxt(s), "rejected by the gym")}${head("retrieve · rejected")}
      <div class="rstamp">Rejected</div>
      <p class="st-k"><b>${esc(REJ[o.reason] || o.reason)}</b>${o.src ? ` · source ${esc(SRC[o.src] || o.src)}` : ""}</p>
      ${x != null ? `<div class="gauge" style="--th:${(th - lo) / (1 - lo) * 100}%;--x:${x}%"><i></i><span style="left:0">cos ${lo}</span><span style="left:${(th - lo) / (1 - lo) * 100}%;transform:translateX(-50%)">threshold ${th}</span><span style="right:0">1.0</span></div><p class="cap" style="margin-top:22px">similarity to an earlier query on the same source: ${o.sim.toFixed(3)}</p>` : ""}
      ${s.args && s.args.query ? `<blockquote class="q" style="color:#fff">${esc(s.args.query)}</blockquote>` : ""}
      <p class="mono">${esc(o.text || s.err || "")}</p></div>`;
  }
  if (o.kind === "submit" || s.tool === "submit") return outScreen(ep, tr, s, i);
  if (o.kind === "perceive_error" || (s.err && s.tool)) {
    const msg = String(o.text || s.err || "").replace(/^ERROR:\s*/, "");
    const why = /CUDA out of memory/.test(msg) ? "Perception backend out of GPU memory" : /Repeated perceive/.test(msg) ? "Repeated call" : /budget exhausted/.test(msg) ? "Budget exhausted" : "Tool error";
    return `<div class="scr">${wireHTML(callTxt(s), "error returned")}${head(`${s.tool} · rejected`)}<div class="rstamp">${/CUDA/.test(msg) ? "Failed" : "Rejected"}</div>
      <p class="st-k"><b>${esc(why)}</b></p><p class="mono">${esc(msg)}</p>${s.raw ? `<details><summary>raw model output</summary><pre class="dark-pre">${esc(s.raw)}</pre></details>` : ""}</div>`;
  }
  return `<div class="scr">${wireHTML(s.tool ? callTxt(s) : "", s.obs ? "observation" : "")}${head(s.tool || "no valid tool call")}
    ${s.err ? `<p class="mono" style="color:var(--d-s)">${esc(s.err)}</p>` : ""}${o.text ? `<pre class="dark-pre">${esc(o.text)}</pre>` : ""}${s.raw ? `<details open><summary>raw model output</summary><pre class="dark-pre">${esc(s.raw)}</pre></details>` : ""}</div>`;
}

/* outputs */
function outScreen(ep, tr, s, i) {
  const { s1, b, bTr } = S.cur;
  const rows = [["agent", runLabel(), predOf(tr, ep), "a"]];
  if (s1) rows.push(["stage I", "Stage I direct", ep.task === "tool_localization" ? s1.boxes : s1.pred, "s1"]);
  if (b && b.kind === "run" && bTr) rows.push(["B", b.label, predOf(bTr, ep), "b"]);
  let body;
  if (ep.task === "tool_localization") body = locOut(ep, rows);
  else if (ep.task === "phase_recognition") body = phaseOut(ep, tr, rows);
  else if (ep.task === "cvs_assessment" || ep.task === "skill_assessment") body = kvOut(ep, rows);
  else body = setOut(ep, rows);
  const term = tr.term && tr.term !== "success" ? `The episode was ended by ${tr.term}. ` : "";
  return `<div class="scr">${wireHTML(callTxt(s), "episode ends · scored")}<p class="st-k">Step ${i} · <b>submit</b> · output</p>
    <div class="out-h"><div class="stamp v-${tr.score.v}"><b>${VERD[tr.score.v]}</b><small>score ${scoreTxt(tr.score)}</small></div><p>${term}Per-episode score recomputed for browsing; the paper reports corpus-level metrics (Overview).</p></div>${body}</div>`;
}
function locOut(ep, rows) {
  const gt = Array.isArray(ep.gt) ? ep.gt : [];
  const bx = (b, cls, lab) => `<div class="bx ${cls}" style="left:${b.x1 * 100}%;top:${b.y1 * 100}%;width:${b.w * 100}%;height:${b.h * 100}%"><b>${esc(lab)}</b></div>`;
  const boxes = rows.map(r => [r, Array.isArray(r[2]) ? r[2] : []]);
  return `<figure class="frm">${ep.frames[0] ? `<img src="${img("f", ep.frames[0])}" alt="Frame with ground-truth and predicted boxes" data-zoom="${img("f", ep.frames[0])}" data-cap="${esc(ep.id)}">` : gone(ep.ds, ep.aspect)}${gt.map(b => bx(b, "gt", b.instrument)).join("")}${boxes.map(([r, L]) => L.map(b => bx(b, r[3], `${r[0]} · ${b.instrument}`)).join("")).join("")}</figure>
    <div class="bkey"><span><i class="k-gt"></i>ground truth</span>${rows.map(r => `<span><i class="k-${r[3]}"></i>${esc(r[1])}</span>`).join("")}</div>
    <table class="otab" style="margin-top:12px"><tr><th>run</th><th>instrument</th><th>best IoU</th><th>hit (IoU ≥ 0.5, same label)</th></tr>${boxes.map(([r, L]) => L.length ? L.map(b => { const u = bestIoU(b, gt); return `<tr><td>${esc(r[1])}</td><td>${esc(b.instrument)}</td><td>${u.toFixed(2)}</td><td class="${u >= .5 ? "hit" : "miss"}">${u >= .5 ? "yes" : "no"}</td></tr>`; }).join("") : `<tr><td>${esc(r[1])}</td><td colspan="3" class="miss">no valid box</td></tr>`).join("")}</table>`;
}
function phaseOut(ep, tr, rows) {
  const labels = labelsFrom(S.ix.prompts[tr.prompt]) || [...new Set([ep.gt, ...rows.map(r => r[2]).filter(x => typeof x === "string")])];
  const gt = norm(ep.gt), inList = new Set(labels.map(norm));
  const off = rows.filter(r => r[2] != null && !inList.has(norm(r[2])));
  return `<div class="ll">${labels.map(l => {
    const n = norm(l), mk = (n === gt ? `<i class="mk gt">GT</i>` : "") + rows.map(r => norm(r[2]) === n ? `<i class="mk ${r[3]}">${esc(r[0])}</i>` : "").join("");
    return `<div class="${n === gt ? "g" : mk ? "p" : ""}"><span>${esc(l)}</span><span>${mk}</span></div>`;
  }).join("")}</div>${off.map(r => `<p class="note">${esc(r[1])} answered outside the label list: “${esc(String(r[2]).slice(0, 200))}”</p>`).join("")}`;
}
function kvOut(ep, rows) {
  const g = asDict(ep.gt), keys = Object.keys(g);
  return `<table class="otab"><tr><th>criterion</th><th>ground truth</th>${rows.map(r => `<th>${esc(r[1])}</th>`).join("")}</tr>${keys.map(k => `<tr><td>${esc(KEYLAB[k] || k)}</td><td>${esc(g[k])}</td>${rows.map(r => { const d = asDict(r[2]); return `<td class="${numEq(d[k], g[k]) ? "hit" : "miss"}">${esc(d[k] == null ? "–" : d[k])}</td>`; }).join("")}</tr>`).join("")}</table>
    ${ep.task === "skill_assessment" ? `<p class="note">Skill is scored 1–5 per axis; the paper reports quadratic-weighted κ over all episodes.</p>` : ""}`;
}
function setOut(ep, rows) {
  const G = listOf(ep.task, ep.gt), Gn = new Set(G.map(norm)), An = new Set(listOf(ep.task, rows[0][2]).map(norm));
  let h = `<div class="orow"><span>ground truth</span><div>${G.length ? G.map(x => `<span class="lab ${An.has(norm(x)) ? "hit" : "fn"}">${esc(x)}</span>`).join("") : `<span class="na">∅ none</span>`}</div></div>`;
  rows.forEach(r => { const L = listOf(ep.task, r[2]); h += `<div class="orow"><span>${esc(r[1])}</span><div>${L.length ? L.map(x => `<span class="lab ${Gn.has(norm(x)) ? "hit" : "miss"}">${esc(x)}</span>`).join("") : `<span class="na">∅ none</span>`}</div></div>`; });
  return h + `<div class="bkey"><span><i class="k-hit"></i>in ground truth</span><span><i class="k-miss"></i>not in ground truth</span><span><i class="k-fn"></i>missed by ${esc(runLabel())}</span></div>`;
}

/* side by side */
function sideCol(tag, label, tr, ep) {
  if (!tr) return `<div class="sc"><header class="sc-h"><span class="ab">${tag}</span><b>${esc(label)}</b></header><p class="empty">No trajectory for this episode.</p></div>`;
  const sp = spans(tr.steps);
  return `<div class="sc"><header class="sc-h"><span class="ab">${tag}</span><b>${esc(label)}</b><span class="vtag v-${tr.score.v}">${VERD[tr.score.v]} ${scoreTxt(tr.score)}</span>${seqHTML(tokSeq(tr))}<small>${tr.steps.length} steps${isTimed(tr.steps) ? ` · ${fmtT(tr.dt)}` : ""}</small></header>
    <ol class="tree">${tr.steps.map((s, i) => stepCard(s, i + 1, sp[i], ep, true)).join("")}</ol>
    <div class="sc-out"><span class="lbl">final answer</span><div>${ansHTML(ep, predOf(tr, ep), ep.gt)}</div></div></div>`;
}
const tokSeq = tr => tr.steps.map(s => { const t = tokOf(s); return t === "X" ? (TOOLTOK[s.tool] || "?") + "x" : t; }).join("");
function s1Col(b, a, ep) {
  const r = (S.ix.stage1[b.model] || {})[ep.id];
  if (!a) return `<div class="sc"><header class="sc-h"><span class="ab">B</span><b>${esc(b.label)}</b></header><p class="empty">No Stage I answer for this episode.</p></div>`;
  return `<div class="sc"><header class="sc-h"><span class="ab">B</span><b>${esc(b.label)}</b>${r ? `<span class="vtag v-${r[0]}">${VERD[r[0]]} ${r[1] != null ? r[1].toFixed(2) : ""}</span>` : ""}${seqHTML("", true)}<small>one direct answer, no tools${ep.task === "cvs_assessment" || ep.task === "skill_assessment" ? " · saw up to 16 frames" : ""}</small></header>
    <ol class="tree"><li class="card ts"><header><span class="no">1</span><span class="tool">direct answer</span></header><div class="body">${a.why ? `<div class="why"><b>reasoning</b>${clampP(a.why, 400)}</div>` : `<p class="na">no reasoning logged</p>`}</div></li></ol>
    <div class="sc-out"><span class="lbl">final answer</span><div>${ansHTML(ep, ep.task === "tool_localization" ? a.boxes : a.pred, ep.gt)}</div></div></div>`;
}
function renderSide() {
  const { ep, tr, b, bTr } = S.cur;
  $("#view").innerHTML = `<div class="side">${sideCol("A", runLabel(), tr, ep)}${b.kind === "s1" ? s1Col(b, bTr, ep) : sideCol("B", b.label, bTr, ep)}</div>`;
}

/* same episode, other runs */
function renderCompare() {
  const id = S.id, ms = S.ix.models.filter(m => has(S.cond, m.tag));
  let nC = 0;
  const chips = ms.map(m => {
    const r = sumOf(key(S.cond, m.tag))[id]; if (r && r[0] === "correct") nC++;
    const on = m.tag === S.model, vs = S.cmp === `m:${m.tag}`;
    return `<span class="cc${on ? " on" : ""}${vs ? " vs" : ""}"><button type="button" data-model="${m.tag}"${r ? "" : " disabled"} title="open with ${esc(m.name)}">${vdot(r && r[0])}<b>${esc(m.name)}</b>${r ? seqHTML(r[2]) : ""}</button>${on ? "" : `<button type="button" class="pin" data-vs="m:${m.tag}" title="compare side by side">⇆</button>`}</span>`;
  }).join("");
  const conds = ["C2", "C1", "C2R"].filter(c => has(c, S.model)).map(c => {
    const r = sumOf(key(c, S.model))[id], on = c === S.cond, vs = S.cmp === c;
    return `<span class="cc${on ? " on" : ""}${vs ? " vs" : ""}"><button type="button" data-cc="${c}"${r ? "" : " disabled"}>${vdot(r && r[0])}<b>${c}</b><span>${esc(S.ix.conditions[c])}</span>${r ? seqHTML(r[2]) : ""}</button>${on ? "" : `<button type="button" class="pin" data-vs="${c}" title="compare side by side">⇆</button>`}</span>`;
  }).join("");
  const s1 = (S.ix.stage1[S.model] || {})[id];
  const s1chip = s1 ? `<span class="cc${S.cmp === "S1" ? " vs" : ""}"><button type="button" data-vs="S1">${vdot(s1[0])}<b>Stage I</b><span>direct, no tools</span>${seqHTML("", true)}</button><button type="button" class="pin" data-vs="S1" title="compare side by side">⇆</button></span>` : "";
  $("#cmp").innerHTML = `<h4>Same episode, ${ms.length} agents in ${S.cond}<small>${nC} fully correct · ⇆ compares side by side</small></h4><div class="ccr">${chips}</div>
    <h4>${esc(mName(S.model))}, every condition</h4><div class="ccr">${conds}${s1chip}</div>`;
}

/* ---------------------------------------------------------------- player */
function onStep(scroll = true) {
  markTimeline();
  if (S.view === "replay") { markTranscript(scroll); if (S.tab === "work") stageBody(); }
  writeHash();
}
function seek(i) {
  if (!S.cur) return;
  const n = clamp(i, 0, S.cur.tr.steps.length);
  if (S.view !== "replay") { S.view = "replay"; S.step = n; renderView(); onStep(); return; }
  if (S.tab !== "work") { S.tab = "work"; S.step = n; renderStage(); onStep(); return; }
  S.step = n; onStep();
}
function play() {
  if (!S.cur) return;
  if (S.view !== "replay" || S.tab !== "work") { S.view = "replay"; S.tab = "work"; renderView(); }
  if (S.step >= S.cur.tr.steps.length) { S.step = 0; onStep(); }
  S.playing = true; liveState(); tick();
}
function tick() {
  clearTimeout(S.timer);
  S.timer = setTimeout(() => {
    if (!S.playing || !S.cur) return;
    S.step++; onStep();
    if (S.step >= S.cur.tr.steps.length) pause(); else tick();
  }, 2300 / S.speed);
}
function pause() { S.playing = false; clearTimeout(S.timer); liveState(); }
function liveState() {
  const st = $("#stage"); if (st) st.classList.toggle("playing", S.playing);
  const lv = $(".st-live"); if (lv) { lv.classList.toggle("on", S.playing); lv.innerHTML = `<i>●</i> ${S.playing ? "replaying" : "paused"}`; }
  if (S.cur) markTimeline();
}
function snapTop() {
  const el = $("#epv"), bar = $("#xb"); if (!el || !bar) return;
  const top = el.getBoundingClientRect().top, h = bar.offsetHeight;
  if (top < h - 4 || top > innerHeight * .5) window.scrollBy({ top: top - h - 10, behavior: still ? "auto" : "smooth" });
}
function nextEp(d) {
  const i = S.list.findIndex(e => e.id === S.id), j = clamp(i + d, 0, S.list.length - 1);
  if (S.list[j] && j !== i) openEpisode(S.list[j].id, 0);
}

/* ---------------------------------------------------------------- url state */
function writeHash() {
  const p = new URLSearchParams();
  p.set("run", `${S.cond}/${S.model}`); p.set("vs", S.cmp || "none");
  if (S.cell) p.set("task", S.cell);
  if (S.id) { p.set("ep", S.id); p.set("s", S.step); }
  if (S.view === "side") p.set("view", "side");
  history.replaceState(null, "", "#" + p.toString());
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const run = p.get("run");
  if (run) { const [c, m] = run.split("/"); if (has(c, m)) { S.cond = c; S.model = m; } }
  const vs = p.get("vs"); if (vs) S.cmp = vs === "none" ? "" : vs;
  const t = p.get("task"); if (t && COLS.some(([d, k]) => `${d}/${k}` === t)) S.cell = t;
  if (p.get("view") === "side") S.view = "side";
  S.id = p.get("ep"); S.step = +p.get("s") || 0;
  return !!S.id;
}

/* ---------------------------------------------------------------- events */
function zoom(src, cap, rb) {
  const d = $("#lb");
  $("img", d).src = src; $("#lbCap").textContent = cap || "";
  d.classList.toggle("rb", !!rb && !S.trueColour);
  d.showModal();
}
function wire() {
  const root = $("#root");
  root.addEventListener("click", ev => {
    const t = ev.target;
    const z = t.closest("[data-zoom]");
    if (z) { zoom(z.dataset.zoom, z.dataset.cap, !!z.closest(".rb")); return; }
    const node = t.closest(".fl-n");
    if (node) {
      const [c, m] = node.dataset.run.split("__");
      S.cond = c; S.model = m; S.stepTok = { c: +node.dataset.c, t: node.dataset.t }; S.verdict = ""; S.delta = "";
      refresh(false).then(() => $("#explore").scrollIntoView({ behavior: still ? "auto" : "smooth" }));
      return;
    }
    const b = t.closest("button"); if (!b) return;
    const d = b.dataset;
    if (b.classList.contains("more")) { const p = b.previousElementSibling; p.classList.toggle("open"); b.textContent = p.classList.contains("open") ? "less" : "more"; return; }
    if (d.ov) { S.ovCond = d.ov; overview(); return; }
    if (d.mode) { S.ovMode = d.mode; overview(); return; }
    if (d.flow) { S.flowMode = d.flow; flowPanel(); return; }
    if (b.classList.contains("mx-rh")) { S.ovModel = d.model; matrix(); flowPanel(); return; }
    if (b.classList.contains("mx-c")) {
      S.cond = S.ovCond === "S1" ? "C2" : S.ovCond; S.model = d.model; S.ovModel = d.model; S.cell = d.cell;
      S.stepTok = null; S.verdict = ""; S.tools = ""; S.delta = ""; S.q = "";
      if (S.ovCond === "S1") S.cmp = "S1";
      refresh(false).then(() => $("#explore").scrollIntoView({ behavior: still ? "auto" : "smooth" }));
      return;
    }
    if (b.classList.contains("ep")) { openEpisode(d.id, 0).then(snapTop); return; }
    if (d.cond) { S.cond = d.cond; refresh(true); return; }
    if (d.f) { S[d.f] = d.v; refresh(true); return; }
    if (d.act === "clearTok") { S.stepTok = null; refresh(true); return; }
    if (d.step != null && (b.classList.contains("bar"))) { pause(); seek(+d.step); return; }
    if (d.act === "play") { S.playing ? pause() : play(); return; }
    if (d.act === "prev") { pause(); seek(S.step - 1); return; }
    if (d.act === "next") { pause(); seek(S.step + 1); return; }
    if (d.act === "first") { pause(); seek(0); return; }
    if (d.speed) { S.speed = +d.speed; $$("#tl [data-speed]").forEach(x => x.setAttribute("aria-pressed", String(+x.dataset.speed === S.speed))); if (S.playing) tick(); return; }
    if (d.view) { S.view = d.view; pause(); renderView(); onStep(false); return; }
    if (d.tab) { S.tab = d.tab; $$("#stage [data-tab]").forEach(x => x.setAttribute("aria-selected", String(x.dataset.tab === S.tab))); stageBody(); return; }
    if (d.act === "ovl") { S.overlay = !S.overlay; stageBody(); return; }
    if (d.act === "rb") { S.trueColour = !S.trueColour; root.classList.toggle("truecol", S.trueColour); renderEpisode(); renderList(); markList(); return; }
    if (d.fsel != null) { S.fsel = +d.fsel; stageBody(); return; }
    if (d.vs) { S.cmp = d.vs; S.view = "side"; refresh(true); return; }
    if (d.model && b.closest(".cc")) { S.model = d.model; refresh(true); return; }
    if (d.cc) { S.cond = d.cc; refresh(true); return; }
  });
  root.addEventListener("click", ev => { const h = ev.target.closest(".card > header[data-step]"); if (h && h.closest("#trs")) { pause(); seek(+h.dataset.step); } });
  root.addEventListener("keydown", ev => {
    const node = ev.target.closest && ev.target.closest(".fl-n");
    if (node && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); node.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
  });
  const hot = (ev, on) => { const p = ev.target.closest("[data-prop]"); if (!p) return; $$(`#stage [data-prop="${p.dataset.prop}"]`).forEach(x => x.classList.toggle("hot", on)); };
  root.addEventListener("mouseover", ev => hot(ev, true));
  root.addEventListener("mouseout", ev => hot(ev, false));
  $("#fModel").addEventListener("change", e => { S.model = e.target.value; refresh(true); });
  $("#fVs").addEventListener("change", e => { S.cmp = e.target.value; if (!S.cmp) S.view = "replay"; refresh(true); });
  $("#fTask").addEventListener("change", e => { S.cell = e.target.value; refresh(true); });
  let qt = 0;
  $("#fQ").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { S.q = e.target.value.trim(); refresh(true); }, 220); });
  document.addEventListener("keydown", ev => {
    if (!S.cur || ev.metaKey || ev.ctrlKey || ev.altKey || $("#lb").open) return;
    if (ev.target.closest && ev.target.closest("input, select, textarea, [contenteditable]")) return;
    const r = $("#explore").getBoundingClientRect();
    if (r.top > innerHeight * .6 || r.bottom < 120) return;
    if (ev.key === "ArrowRight") { pause(); seek(S.step + 1); }
    else if (ev.key === "ArrowLeft") { pause(); seek(S.step - 1); }
    else if (ev.key === " ") { S.playing ? pause() : play(); }
    else if (ev.key === "ArrowDown" || ev.key === "j") nextEp(1);
    else if (ev.key === "ArrowUp" || ev.key === "k") nextEp(-1);
    else return;
    ev.preventDefault();
  });
  const setBar = () => document.documentElement.style.setProperty("--barH", $("#xb").offsetHeight + "px");
  setBar(); addEventListener("resize", setBar);
  /* a pasted or followed #run=…&ep=… link while the page is open (writeHash's replaceState never fires this) */
  addEventListener("hashchange", async () => {
    if (!/(^|&)(run|ep)=/.test(location.hash.slice(1))) return;
    const want = (readHash(), S.step);
    await refresh(true);
    if (S.cur && S.id) { S.step = clamp(want, 0, S.cur.tr.steps.length); if (S.view === "replay") onStep(false); else renderView(); $("#explore").scrollIntoView(); }
  });
}
function reveal() {
  const els = $$(".land");
  if (still || !("IntersectionObserver" in window)) { els.forEach(e => e.classList.add("in")); return; }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .08 });
  els.forEach(e => io.observe(e));
}

/* ---------------------------------------------------------------- frames and licences */
function credits() {
  const src = S.ix.sources || [], pub = S.ix.public !== false, out = src.filter(s => pub ? !s.shown : !s.public);
  const name = s => s.home ? `<a href="${esc(s.home)}">${esc(s.name)}</a>` : esc(s.name);
  const lic = s => s.licence_url ? `<a href="${esc(s.licence_url)}">${esc(s.licence)}</a>` : esc(s.licence);
  $("#creditsBody").innerHTML = `
    <p class="cr-lede">${pub ? "" : `<b>Internal build: every frame is shown here.</b> The public site leaves out the sources marked “internal only” below. `}${pub ? "Frames appear here" : "On the public site, frames appear"} only when their source's licence lets anyone share them publicly, for non-commercial use, with attribution. Those frames are resized and re-encoded as JPEG (regions and boxes are drawn on top by the page, not into the image) and are shared under the same licence as their source. ${out.length ? `Frames from ${out.map(s => esc(s.name)).join(", ")} are ${pub ? "not shown" : "not shown there"}: a dot screen of the same shape takes their place, and their trajectories, answers and scores are unchanged.` : ""} Passages that retrieve() returned from textbooks, guidelines and tutorial-video transcripts are not reproduced ${pub ? "either" : "there either"}: each result names its document, section and page, and the copyright stays with the publisher.</p>
    <div class="crw"><table class="crt"><thead><tr><th>Source</th><th>Used here for</th><th>Licence</th><th>Frames</th><th>Credit</th></tr></thead>
    <tbody>${src.map(s => `<tr><th scope="row">${name(s)}</th><td>${esc(s.kind)}</td><td>${lic(s)}</td><td class="${(pub ? s.shown : s.public) ? "ok" : "no"}">${pub ? (s.shown ? "shown" : "not shown") : (s.public ? "public" : "internal only")}</td><td>${esc(s.cite)}${!s.public && s.note ? `<small>${esc(s.note)}</small>` : ""}</td></tr>`).join("")}</tbody></table></div>
    <p class="fine">No endorsement by the dataset authors is implied. Annotations and source videos remain with their datasets under their original terms; this page grants no licence to them.</p>`;
}

/* ---------------------------------------------------------------- boot */
async function boot() {
  try { S.ix = await getJSON("data/index.json"); }
  catch (e) { $("#epv").innerHTML = `<p class="empty">Could not load data/index.json (${esc(e.message)}). Serve this folder over HTTP: <code>python -m http.server 8765 --directory site</code>.</p>`; return; }
  const ix = S.ix;
  ix.episodes.forEach(e => { S.ep[e.id] = e; });
  ix.models.forEach(m => { S.models[m.tag] = m; });
  ix.runs.forEach(r => S.keys.add(r.key));
  const deep = readHash();
  if (!has(S.cond, S.model)) { const r = ix.runs.find(x => x.cond === S.cond) || ix.runs[0]; S.cond = r.cond; S.model = r.model; }
  S.ovModel = S.model;
  $("#fine").innerHTML = `Built ${esc(ix.built)} from the archived runs of <a href="${esc(ix.paper.url)}">${esc(ix.paper.title)}</a>. Episode scores here are per-episode (exact match, set F1, IoU ≥ 0.5 F1, per-criterion accuracy, 1 − MAE/4 for skill) and only guide browsing; the paper's numbers are the corpus-level metrics in the overview. Known deviations: <a href="${ISSUES}">docs/known_issues.md</a>.`;
  const C = window.VITAGENT;
  if (C && C.contact) $("#footMeta").innerHTML = `${esc(C.contact)} · <a href="https://github.com/VITAgent">github.com/VITAgent</a> · © ${new Date().getFullYear()}`;
  hero(); overview(); credits(); wire(); reveal();
  const wantStep = S.step;
  await refresh(true);
  if (deep && S.cur && S.id) { S.step = clamp(wantStep, 0, S.cur.tr.steps.length); if (S.view === "replay") onStep(false); $("#explore").scrollIntoView(); }
}
boot();
})();
