/* VITAgent Explorer: step-by-step replays of our surgical agents. Plain JS, no build step.
   Agent v0 (benchmark harness): data/index.json, data/runs/<cond>__<model>.json, data/stage1/<model>.json.
   Agent v1 (new harness):       data/v2.json, data/runs/V2__initial.json (round 0 of the evolution run).
   Agent v2 (evolution):         data/v2.json, data/runs/V2__final.json (its last round). */
(() => {
"use strict";

/* ---------------------------------------------------------------- helpers */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fmtT = s => s == null || isNaN(s) ? "" : s < 60 ? `${s.toFixed(s < 10 ? 1 : 0)}s` : `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, "0")}s`;
const clock = s => s == null ? "" : s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const img = (tier, id) => id ? `img/${tier}/${id}.jpg` : "";
const ISSUES = "https://github.com/VITAgent/SurgAgent/blob/main/docs/known_issues.md";
async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.json(); }

/* tools of both harnesses; the step code letters match the builders' run summaries */
const TOOL = {
  perceive: { label: "perceive", k: "P", c: "var(--t-look)" },
  detect_regions: { label: "detect regions", k: "D", c: "var(--t-look)" },
  zoom: { label: "zoom", k: "Z", c: "var(--t-zoom)" },
  view_frames: { label: "view frames", k: "F", c: "var(--t-frames)" },
  load_skill: { label: "load skill", k: "K", c: "var(--t-skill)" },
  retrieve: { label: "retrieve", k: "R", c: "var(--t-know)" },
  retrieve_knowledge: { label: "retrieve", k: "R", c: "var(--t-know)" },
  web_search: { label: "web search", k: "W", c: "var(--t-know)" },
  submit: { label: "submit", k: "S", c: "var(--t-sub)" }
};
const CODE = { P: "perceive", D: "detect_regions", Z: "zoom", F: "view_frames", K: "load_skill", R: "retrieve", W: "web_search", S: "submit" };
const toolOf = s => TOOL[s.tool] || { label: s.tool && s.tool !== "—" ? s.tool : "no tool call", k: "?", c: "var(--t-rej)" };
const isRej = s => !!((s.obs && (s.obs.kind === "rejected" || s.obs.kind === "perceive_error")) || (s.err && !s.ok));
const seqItems = seq => { const out = [], re = /([A-Z?])(x?)/g; let m; while ((m = re.exec(seq || ""))) out.push({ k: m[1], x: !!m[2] }); return out; };
const seqHTML = seq => `<span class="seq" aria-hidden="true">${seqItems(seq).map(t => `<i class="${t.x ? "x" : ""}" style="--tc:${(TOOL[CODE[t.k]] || {}).c || "var(--t-rej)"}"></i>`).join("")}</span>`;
const VERD = { correct: "Correct", partial: "Partial", wrong: "Wrong", none: "No answer" };
const VSYM = { correct: "✓", partial: "◐", wrong: "✗", none: "∅" };
const pill = sc => `<span class="pill v-${sc.v}">${VSYM[sc.v] || ""} ${VERD[sc.v] || sc.v}${sc.s != null && sc.v === "partial" ? ` · ${sc.s.toFixed(2)}` : ""}</span>`;
const dot = (v, sm) => `<i class="vdot v-${v || "none"}${sm ? " sm" : ""}" title="${VERD[v] || ""}"></i>`;
/* perceive / detect_regions overlay palette, as drawn on the image the agent received (OVERLAY_PALETTE) */
const PROPC = ["#00ff00", "#ffff00", "#00ffff", "#ff00ff", "#ff8000", "#8000ff", "#0080ff", "#ffffff", "#80ff00", "#00ff80"];
const pcol = j => PROPC[j % PROPC.length];
const KEYLAB = { c1: "C1 two structures", c2: "C2 hepatocystic triangle", c3: "C3 cystic plate", depth_perception: "depth perception", bimanual_dexterity: "bimanual dexterity", efficiency: "efficiency", tissue_handling: "tissue handling", case_difficulty: "case difficulty" };
const SRC = { textbook: "textbook", guideline: "guideline", tutorial_video: "tutorial video", case_record: "case record" };
const REJ = { budget: "Budget exhausted", near_duplicate: "Near-duplicate query", repeated: "Repeated query", error: "Rejected by the environment" };

/* ---------------------------------------------------------------- state */
const S = {
  ver: "v2", P: null, E: null, ep: {}, runC: {}, s1C: {},
  cond: "C2", model: "qwen3_vl_32b_instruct", vs0: "S1", vsH: "", vsE: "V2__initial",
  cell: "", outcome: "", tool: "", q: "", tk: "", panel: "cases", evoTask: "", evoOpen: "",
  id: null, step: 0, cur: null, curKey: null, list: [],
  playing: false, timer: 0, speed: 1, view: "steps", overlay: true, trueColour: false, fsel: null
};
const isP = () => S.ver === "v0";
const ix = () => isP() ? S.P : S.E;
const has1 = (c, m) => !!(S.P && S.P.runs.some(r => r.key === `${c}__${m}`));
const mName = t => ((S.P && S.P.models.find(m => m.tag === t)) || {}).name || t;
const COND = { C2: "perceive + retrieve", C1: "perceive only", C2R: "retrieve only" };
const dsName = d => (S.P && S.P.datasets[d]) || { cholec80: "Cholec80", cholect50: "CholecT50", "cholec80-CVS": "Cholec80-CVS", multibypass140: "MultiBypass140", autolaparo: "AutoLaparo", grasp: "GraSP", cataracts: "CATARACTS", pitvis: "PitVis", heichole: "HeiChole", heico: "HeiCo", "cataract-101": "Cataract-101" }[d] || d;
const TNAME = { tool_detection: "Tool detection", triplet_detection: "Triplet detection", tool_localization: "Tool localization", phase_recognition: "Phase recognition", action_recognition: "Action recognition", cvs_assessment: "CVS assessment", skill_assessment: "Skill assessment" };
const tName = t => TNAME[t] || t;
const TSHORT = { tool_detection: "Tools", triplet_detection: "Triplets", tool_localization: "Tool boxes", phase_recognition: "Phase", action_recognition: "Action", cvs_assessment: "CVS", skill_assessment: "Skill" };
/* the tools the current agent can call (submit aside), in the order the harness lists them */
function toolsOf() {
  if (isP()) return S.cond === "C1" ? ["perceive"] : S.cond === "C2R" ? ["retrieve"] : ["perceive", "retrieve"];
  const t = ((S.E && S.E.agent && S.E.agent.tools) || []).filter(x => x !== "submit" && TOOL[x]);
  return S.ver === "v2" ? ["load_skill", ...t] : t;
}
const swatch = t => `<span class="tchip" style="--tc:${TOOL[t].c}">${esc(TOOL[t].label)}</span>`;
/* a tool call written the way the agent issued it: name(arg="value", ...) */
function sig(s) {
  const a = s.args && typeof s.args === "object" ? s.args : {};
  const v = x => typeof x === "string" ? `"${x}"` : JSON.stringify(x);
  const args = Object.entries(a).filter(([k]) => !(s.tool === "submit" && k === "answer"));
  return `<span class="fn-n">${esc(s.tool && s.tool !== "—" ? s.tool : "?")}</span>(${args.map(([k, x]) => `<span class="fn-k">${esc(k)}</span>=<span class="fn-v">${linkImgs(esc(v(x)))}</span>`).join(", ")})`;
}
const runKey = () => isP() ? `${S.cond}__${S.model}` : S.ver === "v1" ? "V2__initial" : "V2__final";
const sums = k => ((ix() && ix().summaries) || {})[k] || {};
const runLabel = () => isP() ? `${mName(S.model)} · ${COND[S.cond]}` : S.ver === "v1" ? "Agent v1 · new harness" : "Agent v2 · evolved skills";
const ftier = () => isP() ? "f" : "m";

function cmp() {
  if (S.ver === "v2") return S.vsE ? { kind: "run", key: "V2__initial", label: "Agent v1 · new harness", short: "v1" } : null;
  if (S.ver === "v1") return S.vsH ? { kind: "run", key: "V2__final", label: "Agent v2 · evolved skills", short: "v2" } : null;
  const c = S.vs0;
  if (!c || !S.P) return null;
  if (c === "S1") return S.P.stage1[S.model] ? { kind: "s1", label: `${mName(S.model)} · no tools (Stage I)`, short: "no tools", model: S.model } : null;
  if (c.startsWith("m:")) { const m = c.slice(2); return m !== S.model && has1(S.cond, m) ? { kind: "run", key: `${S.cond}__${m}`, label: `${mName(m)} · ${COND[S.cond]}`, short: mName(m) } : null; }
  return c !== S.cond && has1(c, S.model) ? { kind: "run", key: `${c}__${S.model}`, label: `${mName(S.model)} · ${COND[c]}`, short: COND[c] } : null;
}
function cmpRow(b, id) {
  if (!b) return null;
  if (b.kind === "s1") { const r = (S.P.stage1[b.model] || {})[id]; return r ? [r[0], r[1], "", ""] : null; }
  return sums(b.key)[id] || null;
}
/* how a case moved between the compared run and this one, by correct / not correct */
const TRANS = { fixed: "fixed", broken: "broken", kept: "kept right", still: "still wrong" };
const trans = (a, r) => { const x = r[0] === "correct", y = a[0] === "correct"; return x ? (y ? "kept" : "broken") : (y ? "fixed" : "still"); };
const runShort = () => isP() ? "this run" : S.ver;
const dScore = (a, r) => (a && a[1] != null ? a[1] : 0) - (r && r[1] != null ? r[1] : 0);
const loadRun = k => (S.runC[k] = S.runC[k] || getJSON(`data/runs/${k}.json`));
const loadS1 = m => (S.s1C[m] = S.s1C[m] || getJSON(`data/stage1/${m}.json`).catch(() => ({})));

/* licence: frames from sources that may not be redistributed are left out of the public build */
const sources = () => (S.P && S.P.sources) || [];
const srcOf = k => sources().find(s => s.key === k) || { name: k || "source" };
const gone = (src, ratio, cls = "", label = "") => `<span class="nofrm${cls ? " " + cls : ""}"${ratio ? ` style="aspect-ratio:${ratio}"` : ""} title="${esc(srcOf(src).name)} frames are not shown on this site (licence)."><span>${esc(label || srcOf(src).name)}${label ? "" : "<small>not shown (licence)</small>"}</span></span>`;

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
  const iw = Math.max(0, Math.min(a.x1 + a.w, b.x1 + b.w) - Math.max(a.x1, b.x1)), ih = Math.max(0, Math.min(a.y1 + a.h, b.y1 + b.h) - Math.max(a.y1, b.y1));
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
  if (task === "phase_recognition") { const s = typeof v === "string" ? v : JSON.stringify(v); return `<span class="lab ${ref != null ? (norm(s) === norm(ref) ? "hit" : "miss") : ""}">${esc(s)}</span>`; }
  if (task === "cvs_assessment" || task === "skill_assessment") {
    const d = asDict(v), g = ref ? asDict(ref) : null, keys = Object.keys(g || d);
    if (!keys.length) return `<span class="na">${esc(String(v).slice(0, 120))}</span>`;
    return `<span class="kv">${keys.map(k => `<span class="${g ? (numEq(d[k], g[k]) ? "hit" : "miss") : ""}"><i>${esc((KEYLAB[k] || k).split(" ")[0])}</i>${esc(d[k] == null ? "–" : d[k])}</span>`).join("")}</span>`;
  }
  const L = listOf(task, v), G = ref != null ? new Set(listOf(task, ref).map(norm)) : null;
  if (!L.length) return `<span class="na">none</span>`;
  return L.map(x => `<span class="lab ${G ? (G.has(norm(x)) ? "hit" : "miss") : ""}">${esc(x)}</span>`).join("");
}
function labelsFrom(prompt) {
  const m = /(?:following list|following labels|one of)[^:\n]*:\s*\n([\s\S]*?)(?:\n\s*\n|\n(?:Use|Reply|Return|Output|Answer|Example|Respond|Only|Copy|Each)\b|$)/i.exec(prompt || "");
  if (!m) return null;
  const L = m[1].split("\n").map(s => s.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim()).filter(Boolean);
  return L.length >= 2 && L.length <= 60 && L.every(s => s.length <= 90) ? L : null;
}

/* ---------------------------------------------------------------- episode facts */
const isRB = ep => isP() && ep.ds === "autolaparo" && ep.task === "phase_recognition";
const rbc = on => on ? " rb" : "";
function where(ep) {
  if (ep.variant && ep.task === "skill_assessment") return `${ep.video} · ${ep.variant}`;
  if (ep.interval) return `${ep.video} · ${clock(ep.interval[0])}–${clock(ep.interval[1])}`;
  const f = (ep.frames_meta || [])[0] || {};
  return `${ep.video} · ${f.t != null ? clock(f.t) : `frame ${f.i}`}`;
}
function notes(ep, tr) {
  const c = [];
  if (isP()) {
    const r = (S.P.runs.find(x => x.key === runKey()) || {}), h = r.health || {};
    const fl = (tr && tr.flags) || [];
    if (fl.includes("leak") || (h.eps_leak || 0) / (r.n || 1) > .3) c.push(`<b>Run fault</b>In this run the agent's first tool calls were often rejected as repeats or over budget, which only state carried over from other cases can cause, so its tools were largely unavailable.`);
    if (fl.includes("oom")) c.push(`<b>Run fault</b>Every perceive call in this case failed with a GPU out-of-memory error.`);
    if (isRB(ep)) c.push(`<b>Colour</b>These runs read AutoLaparo frames with red and blue swapped; frames are shown as the agent received them. <button type="button" class="lnk" data-act="rb">${S.trueColour ? "show as received" : "show true colours"}</button>`);
    if (ep.task === "cvs_assessment" || ep.task === "skill_assessment") c.push(`<b>Frames</b>The tool-using agent saw 4 frames of the interval; the no-tool answer saw up to 16.`);
  }
  return c.length ? `<div class="notes">${c.map(x => `<p>${x}</p>`).join("")}</div>` : "";
}
/* IMG ids the agent saw, so "[IMG17]" in a thought opens that image */
function imageIndex(ep, tr) {
  const m = {};
  (ep.frames_meta || []).forEach((f, i) => { const k = (f.label || "").replace(/[\[\]]/g, ""); if (k && ep.frames[i]) m[k] = [ftier(), ep.frames[i]]; });
  ((tr && tr.steps) || []).forEach(s => {
    const o = s.obs || {};
    if (o.kind === "frames") (o.items || []).forEach(it => { const k = ((it.label || "").match(/IMG\d+/) || [])[0]; if (k && it.img) m[k] = ["m", it.img]; });
    if (o.kind === "zoom") (o.items || []).forEach(it => { if (it.named && it.crop) m[it.named] = ["z", it.crop]; });
  });
  return m;
}
function linkImgs(html) {
  const m = S.imgIx || {};
  return html.replace(/\bIMG(\d+)\b/g, (w) => m[w] ? `<button type="button" class="imgref" data-zoom="${img(m[w][0], m[w][1])}" data-cap="${w}">${w}</button>` : w);
}

/* ---------------------------------------------------------------- filters, list */
function seg(items, cur, f, disabled = []) {
  return `<div class="seg" role="group">${items.map(([v, l]) => `<button type="button" data-f="${f}" data-v="${v}" aria-pressed="${cur === v}"${disabled.includes(v) ? " disabled" : ""}>${l}</button>`).join("")}</div>`;
}
function cells() {
  const seen = new Map();
  ix().episodes.forEach(e => { const k = `${e.ds}/${e.task}`; if (!seen.has(k)) seen.set(k, [e.ds, e.task]); });
  return [...seen.values()].sort((a, b) => tName(a[1]).localeCompare(tName(b[1])) || dsName(a[0]).localeCompare(dsName(b[0])));
}
function bar() {
  const b = cmp();
  let h = "";
  /* every agent shows the same fields; those its harness fixes are shown but cannot be changed */
  const ro = (label, html) => `<div class="fld"><span class="l">${label}</span><div class="ro" title="Fixed for Agent ${S.ver}">${html}</div></div>`;
  const show = isP() ? "" : `<div class="fld"><span class="l">Show</span>${seg([["cases", "cases"], ["evo", "what evolution changed"]], S.panel, "panel")}</div>`;
  if (!isP() && S.panel === "evo") {
    $("#bar").innerHTML = ro("Backbone", esc((S.E.agent && S.E.agent.actor) || "Qwen3.6-27B")) + ro("Tools", toolsOf().map(swatch).join("")) + show
      + `<p class="note">Agent v1 against Agent v2 on the same validation cases: the skills and prompt sections ${esc(S.E.agent.evolver)} wrote, where the agent used them, and how its tool use changed.</p>`;
    return;
  }
  if (isP()) {
    const models = S.P.models.filter(m => has1(S.cond, m.tag));
    const conds = ["C2", "C1", "C2R"].filter(c => has1(c, S.model));
    const others = S.P.models.filter(m => m.tag !== S.model && has1(S.cond, m.tag));
    h += `<div class="fld"><label for="fModel">Backbone</label><select class="sel" id="fModel">${models.map(m => `<option value="${m.tag}"${m.tag === S.model ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</select></div>`;
    h += `<div class="fld"><label for="fCond">Tools</label><select class="sel" id="fCond">${conds.map(c => `<option value="${c}"${c === S.cond ? " selected" : ""}>${COND[c]}</option>`).join("")}</select></div>`;
    h += `<div class="fld"><label for="fVs">Compare with</label><select class="sel" id="fVs"><option value=""${S.vs0 ? "" : " selected"}>nothing</option>${S.P.stage1[S.model] ? `<option value="S1"${S.vs0 === "S1" ? " selected" : ""}>same backbone, no tools</option>` : ""}${["C2", "C1", "C2R"].filter(c => c !== S.cond && has1(c, S.model)).map(c => `<option value="${c}"${S.vs0 === c ? " selected" : ""}>same backbone, ${COND[c]}</option>`).join("")}<optgroup label="another backbone">${others.map(m => `<option value="m:${m.tag}"${S.vs0 === "m:" + m.tag ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</optgroup></select></div>`;
  } else {
    h += ro("Backbone", esc((S.E.agent && S.E.agent.actor) || "Qwen3.6-27B"));
    h += ro("Tools", toolsOf().map(swatch).join(""));
    const on = S.ver === "v2" ? S.vsE : S.vsH, other = S.ver === "v2" ? ["V2__initial", "Agent v1 · new harness"] : ["V2__final", "Agent v2 · evolved skills"];
    h += show;
    h += `<div class="fld"><label for="fVs">Compare with</label><select class="sel" id="fVs"><option value="${other[0]}"${on ? " selected" : ""}>${other[1]}</option><option value=""${on ? "" : " selected"}>nothing</option></select></div>`;
  }
  const tks = [...new Set(cells().map(([, t]) => t))];
  h += `<div class="fld"><label for="fTask">Task</label><select class="sel" id="fTask"><option value="">all tasks</option>${tks.length > 1 ? `<optgroup label="one task, every dataset">${tks.map(t => `<option value="tk:${t}"${S.tk === t ? " selected" : ""}>${esc(tName(t))}</option>`).join("")}</optgroup><optgroup label="one task on one dataset">` : ""}${cells().map(([d, t]) => `<option value="${d}/${t}"${S.cell === `${d}/${t}` ? " selected" : ""}>${esc(tName(t))} · ${esc(dsName(d))}</option>`).join("")}${tks.length > 1 ? "</optgroup>" : ""}</select></div>`;
  const toolOpts = isP() ? [["", "any"], ["P", "used perceive"], ["R", "used retrieve"], ["x", "had a rejected call"], ["0", "no tool call"]]
    : [["", "any"], ["K", "loaded a skill"], ["Z", "zoomed in"], ["D", "detected regions"], ["F", "viewed more frames"], ["R", "searched knowledge"], ["x", "had a rejected call"]];
  h += `<div class="fld"><label for="fTool">Steps</label><select class="sel" id="fTool">${toolOpts.map(([v, l]) => `<option value="${v}"${S.tool === v ? " selected" : ""}>${l}</option>`).join("")}</select></div>`;
  h += `<div class="fld"><span class="l">Outcome</span>${seg([["", "all"], ["correct", "✓ correct"], ["wrong", "✗ not correct"], ["up", "▲ better"], ["down", "▼ worse"]], S.outcome, "outcome", b ? [] : ["up", "down"])}</div>`;
  h += `<div class="fld"><label for="fQ">Search</label><input class="qi" id="fQ" type="search" placeholder="video, label, id" value="${esc(S.q)}"></div>`;
  if (isP()) h += `<p class="note">Archived Stage II runs from our NeurIPS 2026 paper (SurgKnowBench): each backbone answers on its own, with the tools chosen above, on the 952 hardest SurgKnowBench cases.</p>`;
  else if (S.E) {
    const t = S.E.tasks, n = Object.values(t).reduce((a, x) => a + x.n_shown, 0), tot = Object.values(t).reduce((a, x) => a + x.n_val, 0);
    h += S.ver === "v1"
      ? `<p class="note">Qwen3.6-27B in the new harness, before any skill evolution; its scores are not directly comparable with Agent v0, whose backbones differ. The same ${n} validation cases as Agent v2, out of ${tot.toLocaleString("en")}.</p>`
      : `<p class="note">Load skill gives the agent the skills that ${esc(S.E.agent.evolver)} wrote from its earlier trajectories; prompt sections were revised the same way. ${n} of ${tot.toLocaleString("en")} validation cases, chosen so that cases evolution fixed, broke and left unchanged all appear. One sampled run per case, so a single case can also change by chance.</p>`;
  }
  $("#bar").innerHTML = h;
  $("#fQ").addEventListener("input", e => { clearTimeout(S.qt); S.qt = setTimeout(() => { S.q = e.target.value.trim(); refresh(true); }, 220); });
}
function filtered(skipOutcome) {
  const A = sums(runKey()), b = cmp(), q = S.q.toLowerCase();
  return ix().episodes.filter(e => {
    const a = A[e.id];
    if (!a) return false;
    if (S.cell && `${e.ds}/${e.task}` !== S.cell) return false;
    if (S.tk && e.task !== S.tk) return false;
    const it = seqItems(a[2]);
    if (S.tool === "x" ? !it.some(t => t.x) : S.tool === "0" ? it.some(t => t.k !== "S") : S.tool && !it.some(t => t.k === S.tool)) return false;
    if (!skipOutcome && S.outcome) {
      if (S.outcome === "correct" && a[0] !== "correct") return false;
      if (S.outcome === "wrong" && a[0] === "correct") return false;
      if (S.outcome === "up" || S.outcome === "down") { const r = cmpRow(b, e.id); if (!r) return false; const d = dScore(a, r); if (S.outcome === "up" ? !(d > 1e-9) : !(d < -1e-9)) return false; }
      if (TRANS[S.outcome]) { const r = cmpRow(b, e.id); if (!r || trans(a, r) !== S.outcome) return false; }
    }
    if (q && !(e.id.toLowerCase().includes(q) || String(e.video).toLowerCase().includes(q) || JSON.stringify(e.gt).toLowerCase().includes(q))) return false;
    return true;
  });
}
function list() {
  const A = sums(runKey()), b = cmp(), L = S.list = filtered();
  const nC = L.filter(e => A[e.id][0] === "correct").length;
  let up = 0, dn = 0;
  if (b) filtered(true).forEach(e => { const d = dScore(A[e.id], cmpRow(b, e.id)); if (d > 1e-9) up++; else if (d < -1e-9) dn++; });
  $("#listHead").innerHTML = `<span><b>${L.length}</b>cases · ${nC} correct</span>${b ? `<span><span class="up">▲${up}</span> <span class="dn">▼${dn}</span> score vs ${esc(b.short)}</span>` : ""}`;
  $("#listMx").innerHTML = b ? matrix(b) : "";
  const mixed = new Set(L.map(e => `${e.ds}/${e.task}`)).size > 1;
  $("#list").innerHTML = L.map(e => {
    const a = A[e.id], r = b ? cmpRow(b, e.id) : null;
    const th = e.thumbs[e.thumbs.length - 1];
    return `<button type="button" class="row" data-id="${esc(e.id)}"${e.id === S.id ? ' aria-current="true"' : ""} title="${esc(tName(e.task))} · ${esc(dsName(e.ds))} · ${esc(where(e))}">`
      + (th ? `<img src="${img("t", th)}" alt="" loading="lazy" class="${isRB(e) && !S.trueColour ? "rbi" : ""}">` : gone(e.ds, null, "", " "))
      + `<span class="rt"><b>${esc(where(e))}</b><span class="rs">${seqHTML(a[2])}${mixed ? `<small>${esc(TSHORT[e.task] || tName(e.task))} · ${esc(dsName(e.ds))}</small>` : ""}</span></span>`
      + `<span class="rv">${r ? dot(r[0], true) + "<s>›</s>" : ""}${dot(a[0])}</span></button>`;
  }).join("") || `<p class="empty">No case matches these filters.</p>`;
  legend(b);
}
/* 2×2: right or not in the compared run (rows) against this run (columns); each cell filters the list */
function matrix(b) {
  const A = sums(runKey()), n = { fixed: 0, broken: 0, kept: 0, still: 0 };
  filtered(true).forEach(e => { const r = cmpRow(b, e.id); if (r) n[trans(A[e.id], r)]++; });
  const c = k => `<button type="button" class="mx-c mx-${k}" data-f="outcome" data-v="${S.outcome === k ? "" : k}" aria-pressed="${S.outcome === k}" title="${S.outcome === k ? "Show all cases" : `Only the ${n[k]} cases ${TRANS[k]}`}"><b>${n[k]}</b>${TRANS[k]}</button>`;
  const a = esc(b.short), t = esc(runShort());
  return `<div class="mx" role="group" aria-label="${a} against ${t}"><span></span><span class="mx-h">${t} ✓</span><span class="mx-h">${t} ✗</span>
    <span class="mx-h mx-r" title="${a}, correct"><i>${a}</i> ✓</span>${c("kept")}${c("broken")}<span class="mx-h mx-r" title="${a}, not correct"><i>${a}</i> ✗</span>${c("fixed")}${c("still")}</div>`;
}
/* the key at the foot of the case list: step colours, outcome dots, keys */
function legend(b) {
  const t = toolsOf().concat("submit");
  $("#listKey").innerHTML = `<p><span class="kh">Steps</span>${t.map(k => `<span><i class="ks" style="--tc:${TOOL[k].c}"></i>${esc(TOOL[k].label)}</span>`).join("")}<span><i class="ks x"></i>rejected</span></p>
    <p><span class="kh">Outcome</span><span>${dot("correct", true)}correct</span><span>${dot("partial", true)}partial</span><span>${dot("wrong", true)}wrong</span>${b ? `<span class="kcmp">${dot("", true)}<s>›</s>${dot("")} ${esc(b.short)} › this run</span>` : ""}</p>
    <p class="kk"><span><kbd>←</kbd><kbd>→</kbd> step</span><span><kbd>↑</kbd><kbd>↓</kbd> case</span><span><kbd>space</kbd> play</span></p>`;
}
function markList() {
  $$("#list .row").forEach(el => el.toggleAttribute("aria-current", el.dataset.id === S.id));
  const on = $(`#list .row[aria-current]`);
  if (on) { const L = $("#list"), r = on.getBoundingClientRect(), lr = L.getBoundingClientRect(); if (r.top < lr.top || r.bottom > lr.bottom) L.scrollTop += r.top - lr.top - lr.height / 3; }
}
function normalize() {
  if (isP()) S.panel = "cases";
  if (isP()) {
    if (!has1(S.cond, S.model)) { const r = S.P.runs.find(x => x.cond === S.cond) || S.P.runs[0]; S.cond = r.cond; S.model = r.model; }
    if (S.vs0 && !cmp()) S.vs0 = S.P.stage1[S.model] ? "S1" : "";
  }
  if (S.cell && !cells().some(([d, t]) => `${d}/${t}` === S.cell)) S.cell = "";
  if (!cmp()) { if (S.outcome === "up" || S.outcome === "down") S.outcome = ""; if (S.view === "side") S.view = "steps"; }
}
async function refresh(keep = true) {
  normalize(); bar();
  const evoOn = !isP() && S.panel === "evo";
  $("#app").hidden = evoOn; $("#evo").hidden = !evoOn;
  if (evoOn) { pause(); writeHash(); return evo(); }
  list();
  const ids = S.list.map(e => e.id);
  const id = keep && S.id && ids.includes(S.id) ? S.id : ids[0];
  if (!id) { pause(); S.cur = null; $("#ep").innerHTML = `<p class="empty">No case matches these filters.</p>`; writeHash(); return; }
  await openEpisode(id, id === S.id && runKey() === S.curKey ? S.step : 0);
}

/* ---------------------------------------------------------------- episode */
async function openEpisode(id, step = 0) {
  pause();
  S.id = id; S.fsel = null;
  const ep = S.ep[id], k = runKey(), b = cmp();
  $("#ep").classList.add("loading");
  let run, s1, bRun;
  try {
    [run, s1, bRun] = await Promise.all([loadRun(k), isP() ? loadS1(S.model) : null, b ? (b.kind === "run" ? loadRun(b.key) : loadS1(b.model)) : null]);
  } catch (err) { $("#ep").classList.remove("loading"); $("#ep").innerHTML = `<p class="empty">Could not load this run: ${esc(err.message)}</p>`; return; }
  if (S.id !== id) return;
  const tr = run.episodes[id];
  S.cur = { ep, tr, s1: s1 ? s1[id] || null : null, b, bTr: b ? (b.kind === "run" ? (bRun.episodes || {})[id] : bRun[id]) : null };
  S.curKey = k;
  S.step = clamp(step, 0, tr.steps.length);
  S.imgIx = imageIndex(ep, tr);
  $("#ep").classList.remove("loading");
  renderEpisode(); markList(); writeHash();
}
function renderEpisode() {
  const { ep, tr, b, bTr, s1 } = S.cur;
  const third = b ? (b.kind === "run" ? { lab: b.label, v: bTr ? predOf(bTr, ep) : null, sc: bTr && bTr.score, none: !bTr }
    : { lab: b.label, v: s1 ? (ep.task === "tool_localization" ? s1.boxes : s1.pred) : null, sc: (() => { const r = (S.P.stage1[S.model] || {})[ep.id]; return r ? { v: r[0], s: r[1] } : null; })(), none: !s1 }) : null;
  const fm = ep.frames_meta || [];
  const sub = ep.interval ? `${clock(ep.interval[0])}–${clock(ep.interval[1])} · ${ep.frames.length} frame${ep.frames.length > 1 ? "s" : ""}` : `${fm[0] && fm[0].t != null ? clock(fm[0].t) : `frame ${fm[0] ? fm[0].i : "?"}`}`;
  let others = "";
  if (isP()) {
    const ms = S.P.models.filter(m => has1(S.cond, m.tag));
    const n = ms.filter(m => (sums(`${S.cond}__${m.tag}`)[ep.id] || [])[0] === "correct").length;
    others = `<div class="others"><span>${n} of ${ms.length} backbones got this case right</span><span class="oc">${ms.map(m => { const r = sums(`${S.cond}__${m.tag}`)[ep.id]; return `<button type="button" data-model="${m.tag}"${m.tag === S.model ? ' aria-current="true"' : ""} title="${esc(m.name)} · ${esc(VERD[r && r[0]] || "no answer")}" aria-label="${esc(m.name)}, ${esc(VERD[r && r[0]] || "no answer")}">${dot(r && r[0])}</button>`; }).join("")}</span></div>`;
  }
  $("#ep").innerHTML = `
    <div class="eh">
      <div class="eh-top"><div><p class="eh-k">${esc(tName(ep.task))} · ${esc(dsName(ep.ds))}${ep.procedure ? ` · ${esc(ep.procedure)}` : ""}</p>
        <h3>${esc(ep.video)}<small>${esc(sub)}</small></h3></div>${pill(tr.score)}</div>
      <dl class="ans">
        <div class="gt"><dt>Ground truth</dt><dd>${ansHTML(ep, ep.gt, null)}</dd></div>
        <div><dt><span>${esc(runLabel())}</span>${dot(tr.score.v, true)}</dt><dd>${ansHTML(ep, predOf(tr, ep), ep.gt)}</dd></div>
        ${third ? `<div><dt><span>${esc(third.lab)}</span>${third.sc ? dot(third.sc.v, true) : ""}</dt><dd>${third.none ? `<span class="na">not available</span>` : ansHTML(ep, third.v, ep.gt)}</dd></div>` : ""}
      </dl>${notes(ep, tr)}${others}
    </div>
    <div class="sb" id="sb"></div>
    <div id="body"></div>`;
  stepBar(); body();
}
/* the step track: every step fits in one row, coloured by tool; the answer step is labelled as such */
const stepName = s => s.tool === "submit" ? "answer" : toolOf(s).label;
function stepBar() {
  const { tr, b } = S.cur;
  const st = (i, label, c, x, tip) => `<li style="--tc:${c}"><button type="button" class="st${x ? " x" : ""}${i === S.step ? " on" : i > S.step ? " fut" : ""}" data-step="${i}" title="${esc(tip)}"><span class="sn">${i}</span><span class="sl">${esc(label)}</span></button></li>`;
  $("#sb").innerHTML = `<div class="sb-ctl"><button type="button" class="ib" data-act="prev" aria-label="Previous step">‹</button><button type="button" class="ib play${S.playing ? " on" : ""}" data-act="play" aria-label="${S.playing ? "Pause" : "Play"}">${S.playing ? "❚❚" : "▶"}</button><button type="button" class="ib" data-act="next" aria-label="Next step">›</button></div>
    <ol class="track" aria-label="Steps">${st(0, "input", "var(--ink)", false, "Step 0 · the input the agent received")}${tr.steps.map((s, i) => st(i + 1, stepName(s), toolOf(s).c, isRej(s), `Step ${i + 1} · ${stepName(s)}${isRej(s) ? " (rejected)" : ""}`)).join("")}</ol>
    ${b ? `<div class="seg" role="group" aria-label="View"><button type="button" data-view="steps" aria-pressed="${S.view === "steps"}">replay</button><button type="button" data-view="side" aria-pressed="${S.view === "side"}">side by side</button></div>` : ""}${timeBar(tr)}`;
}
/* how long each step took, to scale; only for runs that logged time */
function timeBar(tr) {
  const sp = spans(tr.steps);
  if (!sp.length || !sp[0].timed) return "";
  const tot = sp[sp.length - 1][1] || 1;
  return `<div class="tl" aria-label="Time per step"><span class="tl-k">time</span><ol>${tr.steps.map((s, i) => { const d = sp[i][1] - sp[i][0]; return `<li style="flex-grow:${Math.max(d, tot / 200)};--tc:${toolOf(s).c}"><button type="button" class="${i + 1 === S.step ? "on" : ""}${isRej(s) ? " x" : ""}" data-step="${i + 1}" title="Step ${i + 1} · ${esc(stepName(s))} · ${fmtT(d)}" aria-label="Step ${i + 1}, ${fmtT(d)}"></button></li>`; }).join("")}</ol><span class="tl-t">${fmtT(tot)}</span></div>`;
}
function markSteps(scroll = true) {
  $$("#sb .st").forEach(c => { const n = +c.dataset.step; c.classList.toggle("on", n === S.step); c.classList.toggle("fut", n > S.step); });
  $$("#sb .tl button").forEach(c => c.classList.toggle("on", +c.dataset.step === S.step));
  const pb = $("#sb .play"); if (pb) { pb.classList.toggle("on", S.playing); pb.textContent = S.playing ? "❚❚" : "▶"; pb.setAttribute("aria-label", S.playing ? "Pause" : "Play"); }
  const box = $("#trs"); if (!box) return;
  let cur = null;
  $$(".stp", box).forEach(c => { const n = +c.dataset.card; c.classList.toggle("on", n === S.step); c.classList.toggle("fut", n > S.step); if (n === S.step) cur = c; });
  if (cur && scroll) { const d = cur.getBoundingClientRect().top - box.getBoundingClientRect().top; if (d < 0 || d > box.clientHeight - 60) box.scrollBy({ top: d - 40, behavior: still ? "auto" : "smooth" }); }
}
function body() {
  if (S.view === "side" && S.cur.b) return side();
  $("#body").className = "eb";
  $("#body").innerHTML = `<div class="tcol"><div class="colh"><b>Agent</b>${roleKey()}</div><ol class="trs" id="trs">${taskCard()}${S.cur.tr.steps.map((s, i) => card(s, i + 1)).join("")}</ol></div><div class="vcol"><div class="colh" id="viewH"></div><div class="view" id="view"></div></div>`;
  markSteps(false); view();
}
/* the five kinds of content in a trajectory, each with one look everywhere */
const ROLE = { in: "Input", think: "Reasoning", call: "Tool call", out: "Answer", env: "Tool output" };
const role = (k, txt) => `<span class="role r-${k}">${esc(txt || ROLE[k])}</span>`;
const roleKey = () => `<span class="rkey">${role("think")}${role("call")}${role("env")}</span>`;
function spans(steps) {
  const timed = steps.length > 0 && steps.every(s => s.dt != null) && steps[steps.length - 1].dt >= 1;
  let prev = 0;
  return steps.map((s, i) => { const end = timed ? Math.max(prev, s.dt) : i + 1; const o = [prev, end]; o.timed = timed; prev = end; return o; });
}
function clampP(text, n = 220) {
  const t = String(text || "");
  return `<p class="why clamp">${linkImgs(esc(t))}</p>${t.length > n ? `<button type="button" class="more">more</button>` : ""}`;
}
function resLine(s, ep) {
  const o = s.obs;
  if (!o) return s.err ? `<p class="res err">${esc(s.err).slice(0, 240)}</p>` : s.raw ? `<p class="res err">no valid tool call</p>` : "";
  switch (o.kind) {
    case "perceive": return `<p class="res">${o.proposals.length} regions on frame ${o.frame != null ? o.frame + 1 : "?"}</p>`;
    case "regions": return `<p class="res">${o.proposals.length} regions</p>`;
    case "frames": { const n = (o.items || []).filter(x => x.new).length; return `<p class="res">${n} new frame${n === 1 ? "" : "s"}</p>`; }
    case "zoom": return `<p class="res">enlarged ${(o.items || []).length > 1 ? `${o.items.length} regions` : "part of " + linkImgs(esc((o.items[0] || {}).of || "the image"))}</p>`;
    case "skill": return `<p class="res">skill loaded</p>`;
    case "evidence": return `<p class="res">${esc(o.type || "")} · ${esc(o.title || o.src || "")}${o.rel != null ? ` · relevance ${o.rel.toFixed(2)}` : ""}</p>`;
    case "web": return `<p class="res">${(o.results || []).length} web results</p>`;
    case "rejected": case "perceive_error": return `<p class="res err">${esc(REJ[o.reason] || "rejected")}: ${esc(String(o.text || "").replace(/^ERROR:\s*/, "")).slice(0, 200)}</p>`;
    case "submit": return `<p class="res">episode ends; the answer is scored</p>`;
    default: return `<p class="res">${esc(String(o.text || "").slice(0, 200))}</p>`;
  }
}
function card(s, n, compact) {
  const t = toolOf(s), sp = S.cur.sp || (S.cur.sp = spans(S.cur.tr.steps)), span = compact ? null : sp[n - 1];
  const a = s.tool === "submit" && s.args ? s.args.answer : null;
  let thumbs = "";
  if (compact && s.obs) {
    const o = s.obs, ep = S.cur.ep;
    if (o.kind === "perceive" || o.kind === "regions") { const fid = o.kind === "regions" ? o.img : (o.frame != null ? ep.frames[o.frame] : o.frame_img), tier = o.kind === "regions" ? "m" : ftier(); if (fid) thumbs = `<span class="mini${rbc(isRB(ep))}"><img src="${img(tier, fid)}" alt="" loading="lazy" data-zoom="${img(tier, fid)}">${props(o.proposals, false)}</span>`; }
    if (o.kind === "zoom") thumbs = `<div class="fs">${(o.items || []).filter(x => x.crop).map(x => `<img src="${img("z", x.crop)}" alt="" loading="lazy" data-zoom="${img("z", x.crop)}">`).join("")}</div>`;
    if (o.kind === "frames") thumbs = `<div class="fs">${(o.items || []).filter(x => x.new && x.th).map(x => `<img src="${img("t", x.th)}" alt="" loading="lazy" data-zoom="${img("m", x.img)}">`).join("")}</div>`;
    if (o.kind === "evidence" && (o.frames || []).length) thumbs = `<div class="fs">${o.frames.slice(0, 6).map(f => `<img src="${img("e", f)}" alt="" loading="lazy" data-zoom="${img("e", f)}">`).join("")}</div>`;
  }
  /* agent: reasoning, then either a tool call or the final answer; environment: what the tool returned */
  const agentOut = a != null
    ? `<div class="blk">${role("out")}<p class="ans-o">${esc(typeof a === "string" ? a : JSON.stringify(a))}</p></div>`
    : s.tool && s.tool !== "—" ? `<div class="blk">${role("call")}<code class="fn">${sig(s)}</code></div>`
    : `<div class="blk">${role("call")}<p class="res err">no valid tool call</p></div>`;
  const ret = resLine(s, S.cur.ep);
  return `<li class="stp${isRej(s) ? " x" : ""}" data-card="${n}" style="--tc:${t.c}">
    <button type="button" class="stp-h" data-step="${n}"><span class="n">${n}</span><span class="tn">${esc(stepName(s))}</span><span class="tt">${span && span.timed ? "+" + fmtT(span[1] - span[0]) : ""}</span></button>
    <div class="stp-b">${s.why ? `<div class="blk">${role("think")}${clampP(s.why)}</div>` : ""}${agentOut}
      ${ret || thumbs ? `<div class="blk env">${role("env")}${ret}${thumbs}</div>` : ""}</div></li>`;
}
function taskCard() {
  const { ep } = S.cur;
  return `<li class="stp in" data-card="0" style="--tc:var(--ink)"><button type="button" class="stp-h" data-step="0"><span class="n">0</span><span class="tn">input</span><span class="tt">${ep.frames.length} frame${ep.frames.length > 1 ? "s" : ""}</span></button>
    <div class="stp-b"><div class="blk">${role("in", "Input")}<p class="why">${esc(tName(ep.task))} in ${esc(ep.procedure || dsName(ep.ds))}: the question and ${ep.frames.length > 1 ? `${ep.frames.length} frames` : "one frame"}.</p></div></div></li>`;
}

/* ---------------------------------------------------------------- the view of one step */
function props(list, labels = true) {
  return `<span class="props">${(list || []).map((p, j) => `<span class="prop" data-prop="${j}" style="--pc:${pcol(j)};left:${p.b[0] * 100}%;top:${p.b[1] * 100}%;width:${p.b[2] * 100}%;height:${p.b[3] * 100}%">${labels ? `<b>${j + 1}</b>` : ""}</span>`).join("")}</span>`;
}
const frame = (tier, id, ep, cap, extra = "") => `<figure class="frm${rbc(isRB(ep))}${S.overlay ? "" : " nov"}">${id ? `<img src="${img(tier, id)}" alt="${esc(cap || "frame")}" data-zoom="${img(tier, id)}" data-cap="${esc(cap || "")}">` : gone(ep.ds, ep.aspect)}${extra}</figure>`;
function view() {
  const box = $("#view"); if (!box || !S.cur) return;
  const { ep, tr } = S.cur, i = S.step, st = i ? tr.steps[i - 1] : null;
  box.style.setProperty("--tc", i ? toolOf(st).c : "var(--ink)");
  $("#viewH").innerHTML = i === 0 ? `<b>Step 0 · input</b><span class="rkey">${role("in")}</span>`
    : `<b>Step ${i} · ${esc(stepName(st))}</b><span class="rkey">${st.tool === "submit" ? role("out") + role("env", "Scoring") : role("call", "Tool input") + role("env")}</span>`;
  box.innerHTML = i === 0 ? taskView(ep, tr) : stepView(ep, tr, st, i);
  box.scrollTop = 0;
}
/* a section of the detail pane; its heading names whose content it is */
const sec = (k, title, html, cls = "") => `<div class="vs ${k}${cls ? " " + cls : ""}"><p class="vh">${role(k, title)}</p>${html}</div>`;
function taskView(ep, tr) {
  const n = ep.frames.length, k = S.fsel == null ? n - 1 : clamp(S.fsel, 0, n - 1), fm = (ep.frames_meta || [])[k] || {};
  const P = (ix().prompts || {})[tr.prompt] || "", sys = (ix().prompts || {})[tr.sys] || "";
  const labels = labelsFrom(P);
  return sec("in", `Input · ${n > 1 ? `${n} frames` : "one frame"}`, `${frame(ftier(), ep.frames[k], ep, `${ep.video} · frame ${k + 1}`)}
    <p class="cap">${n > 1 ? `frame ${k + 1} of ${n}${k === n - 1 ? " (the latest)" : ""} · ` : ""}${fm.t != null ? clock(fm.t) : ""}${fm.label ? ` · ${esc(fm.label)}` : ""}</p>
    ${n > 1 ? `<div class="strip${rbc(isRB(ep))}">${ep.thumbs.map((t, j) => `<button type="button" data-fsel="${j}" aria-pressed="${j === k}" aria-label="frame ${j + 1}">${t ? `<img src="${img("t", t)}" alt="">` : gone(ep.ds, null, "", " ")}<span>${j + 1}</span></button>`).join("")}</div>` : ""}`)
    + sec("in", labels ? `Input · question, answer from ${labels.length} labels` : "Input · question", `${labels ? `<div class="chipset">${labels.map(l => `<span class="lab">${esc(l)}</span>`).join("")}</div>` : ""}
    <details class="pr"><summary>Question as the agent read it</summary><pre class="stage-pre">${esc(P)}</pre></details>
    ${sys ? `<details class="pr"><summary>System prompt${S.ver === "v2" ? ", after evolution" : ""}</summary><pre class="stage-pre">${esc(sys)}</pre></details>` : ""}`);
}
function stepView(ep, tr, s, i) {
  const o = s.obs || {}, t = toolOf(s);
  if (s.tool === "submit" || o.kind === "submit") return outView(ep, tr, s, i);
  const input = sec("call", "Tool input", s.tool && s.tool !== "—" ? `<code class="fn">${sig(s)}</code>${inputNote(s, o, ep)}` : `<p class="res err">The model output no valid tool call.</p>`);
  const out = (html, cls) => input + sec("env", "Tool output", html, cls);
  if (isRej(s)) {
    const msg = String(o.text || s.err || "").replace(/^ERROR:\s*/, "");
    return out(`<span class="rej">${/CUDA/.test(msg) ? "Failed" : "Rejected"} · ${esc(REJ[o.reason] || (/budget/.test(msg) ? "Budget exhausted" : /Repeated/.test(msg) ? "Repeated call" : "Rejected"))}</span>
      <p class="mono">${esc(msg)}</p>${o.sim != null ? `<p class="note">similarity to an earlier query on the same source: ${o.sim.toFixed(3)} (limit 0.95)</p>` : ""}
      ${s.raw ? `<details class="pr"><summary>raw model output</summary><pre class="stage-pre">${esc(s.raw)}</pre></details>` : ""}`, "bad");
  }
  switch (o.kind) {
    case "perceive": case "regions": {
      const fid = o.kind === "regions" ? o.img : (o.frame != null ? ep.frames[o.frame] : o.frame_img), tier = o.kind === "regions" ? "m" : ftier();
      const P = o.proposals || [], idCol = P.some((p, j) => String(p.id) !== String(j + 1)), cut = 8;
      return out(`${frame(tier, fid, ep, `${t.label} · step ${i}`, props(P))}
        <p class="cap">${P.length} regions${o.granularity ? ` · ${esc(o.granularity)}` : ""} · numbered and coloured as on the overlay the agent received <button type="button" class="tog" data-act="ovl">${S.overlay ? "hide boxes" : "show boxes"}</button></p>
        ${P.length ? `<table class="ptab${S.allProps ? " all" : ""}"><thead><tr><th>region</th>${idCol ? "<th>id in text</th>" : ""}<th>score</th><th>area</th></tr></thead><tbody>${P.map((p, j) => `<tr data-prop="${j}" style="--pc:${pcol(j)}"${j >= cut ? ' class="xtra"' : ""}><td><i class="sw"></i>${j + 1}</td>${idCol ? `<td>${esc(p.id)}</td>` : ""}<td>${p.s.toFixed(2)}</td><td>${(p.a * 100).toFixed(1)}%</td></tr>`).join("")}</tbody></table>
          ${P.length > cut ? `<button type="button" class="tog" data-act="allprops">${S.allProps ? `top ${cut} only` : `all ${P.length} regions`}</button>` : ""}` : ""}
        ${o.scene ? `<p class="scene">${esc(o.scene)}</p>` : ""}`);
    }
    case "frames": {
      const items = o.items || [];
      return out(`<div class="grid">${items.map(x => `<figure>${x.img ? `<img src="${img("m", x.img)}" alt="" loading="lazy" data-zoom="${img("m", x.img)}" data-cap="${esc(x.label || "")}">` : gone(ep.ds, ep.aspect)}<figcaption>${esc(x.label || "")}${x.new ? "" : " · seen before"}</figcaption></figure>`).join("")}</div>`);
    }
    case "zoom": {
      return out((o.items || []).map(x => `<div class="pair"><figure class="frm">${x.src ? `<img src="${img("m", x.src)}" alt="" data-zoom="${img("m", x.src)}" data-cap="${esc(x.of || "")}">` : gone(ep.ds, ep.aspect)}${x.box && x.box.length === 4 ? `<span class="zbox" style="left:${x.box[0] * 100}%;top:${x.box[1] * 100}%;width:${(x.box[2] - x.box[0]) * 100}%;height:${(x.box[3] - x.box[1]) * 100}%"></span>` : ""}</figure>
        <figure class="frm">${x.crop ? `<img src="${img("z", x.crop)}" alt="enlarged part" data-zoom="${img("z", x.crop)}" data-cap="${esc(x.said || "")}">` : gone(ep.ds, ep.aspect)}</figure></div><p class="cap">${x.of ? `${linkImgs(esc(x.of))}, enlarged` : "enlarged"}${x.said ? ` · ${esc(x.said)}` : ""}</p>`).join(""));
    }
    case "skill": {
      const sk = ((S.E && S.E.skills[ep.task]) || []).find(x => x.name === o.name);
      if (!sk) return out(`<div class="skill"><h5>${esc(o.name)}</h5></div>`);
      return out(`<div class="skill"><h5>${esc(sk.name)}</h5><p class="sd">${esc(sk.desc || "")}</p>${skillBody(sk)}</div>
        <p class="note">Written during evolution from the agent's earlier trajectories; the agent loads it when a case calls for it. <button type="button" class="lnk" data-evo-skill="${esc(sk.name)}" data-evo-task="${esc(ep.task)}">See where it was used</button></p>`);
    }
    case "evidence": {
      const type = (o.type || "TEXT").toUpperCase();
      const meta = type === "TEXT" ? [o.doc && o.doc !== o.title ? o.doc : "", o.section, o.page != null ? `p. ${o.page}` : ""].filter(Boolean).join(" · ")
        : type === "VIDEO" ? `${o.span ? `${o.span[0]}–${o.span[1]} s` : ""}` : [o.case_ds, o.case_task, o.case_video ? `video ${o.case_video}` : ""].filter(Boolean).join(" · ");
      const text = String(o.text || "").replace(/^[a-z_]+ > [^\n]*\n+/, "");
      return out(`<div class="evc"><div class="evh"><span class="evb">${type}</span><b>${esc(o.title || "")}</b>${o.rel != null ? `<small>relevance ${o.rel.toFixed(2)}</small>` : ""}</div>${meta ? `<p class="evm">${esc(meta)}</p>` : ""}
        ${(o.frames || []).length || o.withheld ? `<div class="evf">${(o.frames || []).map(f => `<img src="${img("e", f)}" alt="" loading="lazy" data-zoom="${img("e", f)}">`).join("")}${o.withheld ? gone(o.fsrc, null, "wide", `${o.withheld} frame${o.withheld > 1 ? "s" : ""} not shown (licence)`) : ""}</div>` : ""}
        ${o.text_withheld ? `<p class="evt na">${o.text_withheld.toLocaleString("en")} characters of text were returned; they are not reproduced here (copyright stays with the source).</p>` : text ? `<p class="evt">${esc(text)}</p>` : ""}</div>`);
    }
    case "web":
      return out(`<ol class="web">${(o.results || []).map(r => `<li><a href="${esc(r.url)}" rel="noopener nofollow">${esc(r.title)}</a><small>${esc(r.url)}</small></li>`).join("")}</ol><p class="note">Titles and links only; the snippets the agent read are not reproduced.</p>`);
    default:
      return out(`${o.text ? `<pre class="stage-pre">${esc(o.text)}</pre>` : `<p class="na">nothing returned</p>`}${s.raw ? `<details class="pr" open><summary>raw model output</summary><pre class="stage-pre">${esc(s.raw)}</pre></details>` : ""}`);
  }
}
/* what the environment resolved from the call, where that adds a fact the arguments do not state */
function inputNote(s, o, ep) {
  if (o.kind === "perceive" && o.frame != null) return `<p class="cap">run on frame ${o.frame + 1} of ${ep.frames.length}</p>`;
  if (s.tool === "retrieve" || s.tool === "retrieve_knowledge") return `<p class="cap">searches ${esc(SRC[(s.args || {}).source_type] || "the knowledge base")}</p>`;
  return "";
}
function skillBody(sk) {
  return `<div class="skill-body">${md(sk.body)}</div>
    ${(sk.figures || []).length ? `<div class="grid">${sk.figures.map(f => `<figure>${f.img ? `<img src="${img("m", f.img)}" alt="" loading="lazy" data-zoom="${img("m", f.img)}" data-cap="${esc(f.caption || "")}">` : gone(f.src, null, "wide", "figure not shown (licence)")}<figcaption>${esc(f.caption || "")}</figcaption></figure>`).join("")}</div>` : ""}`;
}
function md(text) {
  const inline = x => esc(x).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>");
  let h = "", ul = false;
  for (const raw of String(text || "").split("\n")) {
    const ln = raw.trimEnd();
    if (/^\s*!\[/.test(ln)) continue;
    const li = ln.match(/^\s*(?:[-*]|\d+[.)])\s+(.*)/);
    if (li) { if (!ul) { h += "<ul>"; ul = true; } h += `<li>${inline(li[1])}</li>`; continue; }
    if (ul) { h += "</ul>"; ul = false; }
    const hd = ln.match(/^#{1,4}\s+(.*)/);
    if (hd) { h += `<h5>${inline(hd[1])}</h5>`; continue; }
    if (ln.trim()) h += `<p>${inline(ln)}</p>`;
  }
  return h + (ul ? "</ul>" : "");
}

/* outputs against the ground truth */
function outView(ep, tr, s, i) {
  const { s1, b, bTr } = S.cur;
  const rows = [["agent", runLabel(), predOf(tr, ep), "a"]];
  if (b && b.kind === "s1" && s1) rows.push(["no tools", b.label, ep.task === "tool_localization" ? s1.boxes : s1.pred, "s1"]);
  if (b && b.kind === "run" && bTr) rows.push([b.short, b.label, predOf(bTr, ep), "b"]);
  const P = (ix().prompts || {})[tr.prompt] || "";
  let out;
  if (ep.task === "tool_localization") out = locOut(ep, rows);
  else if (ep.task === "phase_recognition") out = phaseOut(ep, P, rows);
  else if (ep.task === "cvs_assessment" || ep.task === "skill_assessment") out = kvOut(ep, rows);
  else out = setOut(ep, rows);
  const a = s.args && s.args.answer != null ? s.args.answer : predOf(tr, ep);
  return sec("out", "Answer", `<p class="ans-o big">${ep.task === "tool_localization" ? ansHTML(ep, predOf(tr, ep), null) : esc(typeof a === "string" ? a : JSON.stringify(a))}</p>`)
    + sec("env", "Scoring", `<div class="out-h">${pill(tr.score)}<span class="note" style="margin:0">${tr.term && tr.term !== "success" ? `ended by ${esc(tr.term)} · ` : ""}scored against the ground truth</span></div>${out}`);
}
function locOut(ep, rows) {
  const gt = Array.isArray(ep.gt) ? ep.gt : [];
  const bx = (q, cls, lab) => `<div class="bx ${cls}" style="left:${q.x1 * 100}%;top:${q.y1 * 100}%;width:${q.w * 100}%;height:${q.h * 100}%"><b>${esc(lab)}</b></div>`;
  const boxes = rows.map(r => [r, Array.isArray(r[2]) ? r[2] : []]);
  return `${frame(ftier(), ep.frames[0], ep, ep.id, gt.map(q => bx(q, "gt", q.instrument)).join("") + boxes.map(([r, L]) => L.map(q => bx(q, r[3], `${r[0]} · ${q.instrument}`)).join("")).join(""))}
    <div class="xkey"><span><i class="k-gt"></i>ground truth</span>${rows.map(r => `<span><i class="k-${r[3]}"></i>${esc(r[1])}</span>`).join("")}</div>
    <table class="otab" style="margin-top:10px"><tr><th>run</th><th>instrument</th><th>best IoU</th><th>hit (IoU ≥ 0.5)</th></tr>${boxes.map(([r, L]) => L.length ? L.map(q => { const u = bestIoU(q, gt); return `<tr><td>${esc(r[1])}</td><td>${esc(q.instrument)}</td><td>${u.toFixed(2)}</td><td class="${u >= .5 ? "hit" : "miss"}">${u >= .5 ? "yes" : "no"}</td></tr>`; }).join("") : `<tr><td>${esc(r[1])}</td><td colspan="3" class="miss">no valid box</td></tr>`).join("")}</table>`;
}
function phaseOut(ep, prompt, rows) {
  const labels = labelsFrom(prompt) || [...new Set([ep.gt, ...rows.map(r => r[2]).filter(x => typeof x === "string")])];
  const gt = norm(ep.gt), inList = new Set(labels.map(norm));
  const off = rows.filter(r => r[2] != null && !inList.has(norm(r[2])));
  return `<div class="ll">${labels.map(l => {
    const n = norm(l), mk = (n === gt ? `<i class="mk gt">truth</i>` : "") + rows.map(r => norm(r[2]) === n ? `<i class="mk ${r[3]}">${esc(r[0])}</i>` : "").join("");
    return `<div class="${n === gt ? "g" : mk ? "p" : ""}"><span>${esc(l)}</span><span>${mk}</span></div>`;
  }).join("")}</div>${off.map(r => `<p class="note">${esc(r[1])} answered outside the label list: “${esc(String(r[2]).slice(0, 200))}”</p>`).join("")}`;
}
function kvOut(ep, rows) {
  const g = asDict(ep.gt);
  return `<table class="otab"><tr><th>criterion</th><th>truth</th>${rows.map(r => `<th>${esc(r[0])}</th>`).join("")}</tr>${Object.keys(g).map(k => `<tr><td>${esc(KEYLAB[k] || k)}</td><td>${esc(g[k])}</td>${rows.map(r => { const d = asDict(r[2]); return `<td class="${numEq(d[k], g[k]) ? "hit" : "miss"}">${esc(d[k] == null ? "–" : d[k])}</td>`; }).join("")}</tr>`).join("")}</table>`;
}
function setOut(ep, rows) {
  const G = listOf(ep.task, ep.gt), Gn = new Set(G.map(norm)), An = new Set(listOf(ep.task, rows[0][2]).map(norm));
  let h = `<div class="orow"><span>ground truth</span><div>${G.length ? G.map(x => `<span class="lab ${An.has(norm(x)) ? "hit" : "fn"}">${esc(x)}</span>`).join("") : `<span class="na">none</span>`}</div></div>`;
  rows.forEach(r => { const L = listOf(ep.task, r[2]); h += `<div class="orow"><span>${esc(r[1])}</span><div>${L.length ? L.map(x => `<span class="lab ${Gn.has(norm(x)) ? "hit" : "miss"}">${esc(x)}</span>`).join("") : `<span class="na">none</span>`}</div></div>`; });
  return h + `<div class="xkey"><span><i class="k-hit"></i>in the ground truth</span><span><i class="k-miss"></i>not in the ground truth</span><span><i class="k-fn"></i>missed by the agent</span></div>`;
}

/* side by side */
/* align two trajectories step by step: steps that call the same tool in the same order share a row (LCS) */
function align(A, B) {
  const k = s => s.tool === "submit" ? "submit" : toolOf(s).label, n = A.length, m = B.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = k(A[i]) === k(B[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && k(A[i]) === k(B[j])) out.push([i++, j++]);
    else if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) out.push([i++, null]);
    else out.push([null, j++]);
  }
  /* a stretch where both runs did something different: pair those steps up rather than leave two gaps */
  const rows = [];
  for (let r = 0; r < out.length;) {
    if (out[r][0] != null && out[r][1] != null) { rows.push(out[r++]); continue; }
    const a = [], b = [];
    while (r < out.length && (out[r][0] == null || out[r][1] == null)) { if (out[r][0] != null) a.push(out[r][0]); else b.push(out[r][1]); r++; }
    for (let q = 0; q < Math.max(a.length, b.length); q++) rows.push([a[q] ?? null, b[q] ?? null, true]);
  }
  return rows;
}
function side() {
  const { ep, tr, b, bTr } = S.cur;
  const head = (label, t, sub) => `<div class="sc-h"><b>${esc(label)}</b>${t ? pill(t.score) : ""}<small>${sub}</small></div>`;
  if (b.kind === "s1" || !bTr) {
    const col = (label, t) => {
      const keep = S.cur.sp; S.cur.sp = spans(t.steps);
      const h = `<div class="sc">${head(label, t, `${t.steps.length} steps`)}<ol class="trs">${t.steps.map((s, i) => card(s, i + 1, true)).join("")}</ol><div class="sc-out"><span class="l">final answer</span>${ansHTML(ep, predOf(t, ep), ep.gt)}</div></div>`;
      S.cur.sp = keep; return h;
    };
    let right;
    if (b.kind === "s1") {
      const a = S.cur.s1, r = (S.P.stage1[b.model] || {})[ep.id];
      right = `<div class="sc"><div class="sc-h"><b>${esc(b.label)}</b>${r ? pill({ v: r[0], s: r[1] }) : ""}<small>one direct answer, no tools</small></div>${a && a.why ? `<ol class="trs"><li class="stp" style="--tc:var(--ink)"><div class="stp-h"><span class="n">1</span><span class="tn">answer</span></div><div class="stp-b"><div class="blk">${role("think")}${clampP(a.why, 400)}</div></div></li></ol>` : ""}<div class="sc-out"><span class="l">final answer</span>${a ? ansHTML(ep, ep.task === "tool_localization" ? a.boxes : a.pred, ep.gt) : `<span class="na">not available</span>`}</div></div>`;
    } else right = `<div class="sc">${head(b.label, null, "")}<p class="empty">No trajectory for this case.</p></div>`;
    $("#body").className = "side";
    $("#body").innerHTML = col(runLabel(), tr) + right;
    return;
  }
  /* both runs have trajectories: one scroll, rows aligned, the first difference marked */
  const rows = align(tr.steps, bTr.steps), first = rows.findIndex(r => r[2]);
  const same = first < 0;
  const cell = (t, i) => i == null ? `<div class="gap">no matching step</div>` : `<ol class="trs">${card(t.steps[i], i + 1, true)}</ol>`;
  $("#body").className = "side al";
  $("#body").innerHTML = `<div class="al-h">${head(runLabel(), tr, `${tr.steps.length} steps`)}${head(b.label, bTr, `${bTr.steps.length} steps`)}</div>
    <p class="al-k">${same ? "Both runs call the same tools in the same order." : `Steps that call the same tool in the same order share a row; where the runs did different things, their steps sit side by side. They first differ at the marked row.`}</p>
    <div class="al-b">${rows.map(([i, j], r) => `${r === first ? `<p class="al-d">first difference</p>` : ""}<div class="al-r${r === first ? " d" : ""}">${cell(tr, i)}${cell(bTr, j)}</div>`).join("")}
    <div class="al-r"><div class="sc-out"><span class="l">final answer</span>${ansHTML(ep, predOf(tr, ep), ep.gt)}</div><div class="sc-out"><span class="l">final answer</span>${ansHTML(ep, predOf(bTr, ep), ep.gt)}</div></div></div>`;
}

/* ---------------------------------------------------------------- player */
function seek(i) {
  if (!S.cur) return;
  S.step = clamp(i, 0, S.cur.tr.steps.length);
  if (S.view !== "steps") { S.view = "steps"; stepBar(); body(); }
  markSteps(); view(); writeHash();
}
function play() {
  if (!S.cur) return;
  if (S.view !== "steps") { S.view = "steps"; stepBar(); body(); }
  if (S.step >= S.cur.tr.steps.length) seek(0);
  S.playing = true; markSteps(false); tick();
}
function tick() {
  clearTimeout(S.timer);
  S.timer = setTimeout(() => {
    if (!S.playing || !S.cur) return;
    seek(S.step + 1);
    if (S.step >= S.cur.tr.steps.length) pause(); else tick();
  }, 2400 / S.speed);
}
function pause() { S.playing = false; clearTimeout(S.timer); if (S.cur) markSteps(false); }
function nextEp(d) {
  const i = S.list.findIndex(e => e.id === S.id), j = clamp(i + d, 0, S.list.length - 1);
  if (S.list[j] && j !== i) openEpisode(S.list[j].id, 0);
}

/* ---------------------------------------------------------------- url state */
function writeHash() {
  const p = new URLSearchParams();
  p.set("agent", S.ver);
  if (isP()) { p.set("run", `${S.cond}/${S.model}`); p.set("vs", S.vs0 || "none"); } else p.set("vs", (S.ver === "v2" ? S.vsE : S.vsH) ? "on" : "none");
  if (S.cell) p.set("task", S.cell);
  if (S.outcome) p.set("outcome", S.outcome);
  if (S.tk) p.set("tk", S.tk);
  if (!isP() && S.panel === "evo") { p.set("panel", "evo"); if (S.evoTask) p.set("evotask", S.evoTask); }
  if (S.id) { p.set("case", S.id); p.set("step", S.step); }
  if (S.view === "side") p.set("view", "side");
  try { history.replaceState(null, "", "#" + p.toString()); } catch (e) { /* sandboxed frames may refuse */ }
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  /* Links made before the agent versions existed (#run=…&vs=…&ep=…&s=…) all point at Agent v0;
     their run, vs, task and view mean the same there, and ep / s are today's case / step. */
  const legacy = !p.has("agent") && (p.has("ep") || p.has("run"));
  const ver = legacy ? "v0" : p.get("agent");
  if (["v0", "v1", "v2"].includes(ver)) S.ver = ver;
  const run = p.get("run"); if (run) { const [c, m] = run.split("/"); S.cond = c || S.cond; S.model = m || S.model; }
  const vs = p.get("vs");
  if (vs) { if (isP()) S.vs0 = vs === "none" ? "" : vs; else if (S.ver === "v2") S.vsE = vs === "none" ? "" : "V2__initial"; else S.vsH = vs === "none" ? "" : "V2__final"; }
  if (p.get("task")) S.cell = p.get("task");
  if (p.get("tk")) S.tk = p.get("tk");
  if (p.get("panel") === "evo") { S.panel = "evo"; S.evoTask = p.get("evotask") || ""; }
  if (p.get("view") === "side") S.view = "side";
  if (["correct", "wrong", "up", "down", ...Object.keys(TRANS)].includes(p.get("outcome"))) S.outcome = p.get("outcome");
  S.id = p.get("case") || p.get("ep"); S.step = +(p.get("step") || p.get("s")) || 0;
  return !!S.id;
}

/* ---------------------------------------------------------------- versions, events */
async function setVersion(v, keepId = false) {
  pause();
  S.ver = v;
  $$(".ver button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.ver === v)));
  spine();
  if (!ix()) { $("#ep").innerHTML = `<p class="empty">Loading…</p>`; await (v === "v0" ? loadP() : loadE()); }
  if (!keepId) { S.id = null; S.cell = ""; S.tk = ""; S.outcome = ""; S.tool = ""; S.q = ""; S.view = "steps"; }
  if (v === "v0") S.panel = "cases";
  await refresh(keepId);
}
/* the line from the chosen agent through the rule into the panel below: same x as the selected card */
function spine() {
  const b = $(".ver button[aria-selected=\"true\"]"), w = $("#main > .wrap");
  if (!b || !w) return;
  const r = b.getBoundingClientRect(), o = w.getBoundingClientRect();
  w.style.setProperty("--vx", `${r.left + r.width / 2 - o.left}px`);
}
function zoomTo(src, cap, rb) {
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
    if (z) { zoomTo(z.dataset.zoom, z.dataset.cap, !!z.closest(".rb") || z.classList.contains("rbi")); return; }
    const b = t.closest("button"); if (!b) return;
    const d = b.dataset;
    if (b.classList.contains("more")) { const p = b.previousElementSibling; p.classList.toggle("open"); b.textContent = p.classList.contains("open") ? "less" : "more"; return; }
    if (d.ver) { if (d.ver !== S.ver) setVersion(d.ver); return; }
    if (b.classList.contains("row")) { openEpisode(d.id, 0); return; }
    if (d.f) { S[d.f] = d.v; refresh(true); return; }
    if (d.step != null) { pause(); seek(+d.step); return; }
    if (d.act === "play") { S.playing ? pause() : play(); return; }
    if (d.act === "prev") { pause(); seek(S.step - 1); return; }
    if (d.act === "next") { pause(); seek(S.step + 1); return; }
    if (d.view) { S.view = d.view; pause(); stepBar(); body(); writeHash(); return; }
    if (d.act === "ovl") { S.overlay = !S.overlay; $$("#view .frm").forEach(f => f.classList.toggle("nov", !S.overlay)); b.textContent = S.overlay ? "hide boxes" : "show boxes"; return; }
    if (d.act === "allprops") { S.allProps = !S.allProps; const tb = $("#view .ptab"); if (tb) tb.classList.toggle("all", S.allProps); b.textContent = S.allProps ? "top 8 only" : `all ${$$("#view .ptab tbody tr").length} regions`; return; }
    if (d.act === "rb") { S.trueColour = !S.trueColour; root.classList.toggle("truecol", S.trueColour); renderEpisode(); list(); markList(); return; }
    if (d.fsel != null) { S.fsel = +d.fsel; view(); return; }
    if (d.evoSkill) { S.panel = "evo"; S.evoTask = d.evoTask; S.evoOpen = d.evoSkill; refresh(true).then(() => { const c = $(`#evo [data-skill="${CSS.escape(d.evoSkill)}"]`); if (c) c.scrollIntoView({ block: "start" }); }); return; }
    if (d.evoCase) { S.panel = "cases"; S.tk = ""; S.outcome = ""; S.cell = ""; S.q = ""; S.view = "steps"; S.id = d.evoCase; refresh(true).then(() => { seek(+d.evoStep || 0); $("#app").scrollIntoView(); }); return; }
    if (d.evoJump) { S.panel = "cases"; S.tk = d.evoTask; S.cell = ""; S.outcome = d.evoJump; S.q = ""; S.id = null; refresh(false).then(() => $("#app").scrollIntoView()); return; }
    if (d.model && b.closest(".others")) { S.othersOpen = true; S.model = d.model; refresh(true); return; }
  });
  root.addEventListener("toggle", ev => { if (ev.target.classList && ev.target.classList.contains("others")) S.othersOpen = ev.target.open; }, true);
  root.addEventListener("change", ev => {
    const id = ev.target.id, v = ev.target.value;
    if (id === "fModel") { S.model = v; refresh(true); }
    else if (id === "fCond") { S.cond = v; refresh(true); }
    else if (id === "fVs") { if (isP()) S.vs0 = v; else if (S.ver === "v2") S.vsE = v; else S.vsH = v; if (!v) S.view = "steps"; refresh(true); }
    else if (id === "fTask") { if (v.startsWith("tk:")) { S.tk = v.slice(3); S.cell = ""; } else { S.cell = v; S.tk = ""; } refresh(true); }
    else if (id === "fTool") { S.tool = v; refresh(true); }
  });
  const hot = (ev, on) => { const p = ev.target.closest && ev.target.closest("[data-prop]"); if (!p) return; $$(`#view [data-prop="${p.dataset.prop}"]`).forEach(x => x.classList.toggle("hot", on)); };
  root.addEventListener("mouseover", ev => hot(ev, true));
  root.addEventListener("mouseout", ev => hot(ev, false));
  document.addEventListener("keydown", ev => {
    if (!S.cur || ev.metaKey || ev.ctrlKey || ev.altKey || $("#lb").open) return;
    if (ev.target.closest && ev.target.closest("input, select, textarea, [contenteditable]")) return;
    const r = $("#app").getBoundingClientRect();
    if (r.top > innerHeight * .7 || r.bottom < 120) return;
    if (ev.key === "ArrowRight") { pause(); seek(S.step + 1); }
    else if (ev.key === "ArrowLeft") { pause(); seek(S.step - 1); }
    else if (ev.key === " ") { S.playing ? pause() : play(); }
    else if (ev.key === "ArrowDown" || ev.key === "j") nextEp(1);
    else if (ev.key === "ArrowUp" || ev.key === "k") nextEp(-1);
    else return;
    ev.preventDefault();
  });
}

/* ---------------------------------------------------------------- what evolution changed (v1 against v2) */
/* line diff by longest common subsequence; the prompts are a few hundred lines at most */
function lineDiff(a, b) {
  const A = a.split("\n"), B = b.split("\n"), n = A.length, m = B.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { out.push([" ", A[i]]); i++; j++; }
    else if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) out.push(["-", A[i++]]);
    else out.push(["+", B[j++]]);
  }
  return out;
}
/* unchanged stretches fold away; added and removed lines stay open */
function diffHTML(d) {
  let h = "", r = 0;
  while (r < d.length) {
    const k = d[r][0]; let e = r; while (e < d.length && d[e][0] === k) e++;
    const lines = d.slice(r, e).map(x => x[1]);
    if (k === " ") h += lines.length > 4 ? `<details class="df-same"><summary>${lines.length} unchanged lines</summary><pre>${esc(lines.join("\n"))}</pre></details>` : `<pre class="df-ctx">${esc(lines.join("\n"))}</pre>`;
    else h += `<pre class="df-${k === "+" ? "add" : "del"}">${esc(lines.join("\n"))}</pre>`;
    r = e;
  }
  return h;
}
async function evo() {
  const box = $("#evo");
  if (!box.firstChild) box.innerHTML = `<p class="empty">Loading…</p>`;
  let r1, r2;
  try { [r1, r2] = await Promise.all([loadRun("V2__initial"), loadRun("V2__final")]); }
  catch (err) { box.innerHTML = `<p class="empty">Could not load the runs: ${esc(err.message)}</p>`; return; }
  const tasks = Object.keys(S.E.tasks);
  if (!tasks.includes(S.evoTask)) S.evoTask = tasks[0];
  writeHash();
  const T = S.evoTask, info = S.E.tasks[T], eps = S.E.episodes.filter(e => e.task === T && r2.episodes[e.id] && r1.episodes[e.id]);
  const a1 = sums("V2__initial"), a2 = sums("V2__final"), N = eps.length || 1;
  const n = { fixed: 0, broken: 0, kept: 0, still: 0 };
  eps.forEach(e => n[trans(a2[e.id], a1[e.id])]++);
  const right = A => eps.filter(e => (A[e.id] || [])[0] === "correct").length;
  const jump = k => `<button type="button" class="mx-c mx-${k}" data-evo-jump="${k}" data-evo-task="${T}" title="Open these ${n[k]} cases"><b>${n[k]}</b>${TRANS[k]}</button>`;

  /* skills: which cases loaded each one, and how those cases moved from v1 to v2 */
  const loads = {};
  eps.forEach(e => r2.episodes[e.id].steps.forEach((s, i) => {
    if (s.tool !== "load_skill") return;
    const nm = (s.obs && s.obs.name) || (s.args && s.args.skill); if (!nm) return;
    const L = loads[nm] = loads[nm] || [];
    if (!L.some(x => x.id === e.id)) L.push({ id: e.id, step: i + 1 });
  }));
  const used = eps.filter(e => r2.episodes[e.id].steps.some(s => s.tool === "load_skill")).length;
  const sk = (S.E.skills[T] || []).slice().sort((x, y) => (loads[y.name] || []).length - (loads[x.name] || []).length);
  const skills = sk.map(k => {
    const L = loads[k.name] || [], m = { fixed: 0, broken: 0, kept: 0, still: 0 };
    L.forEach(x => m[trans(a2[x.id], a1[x.id])]++);
    const open = S.evoOpen === k.name;
    return `<article class="ev-sk${open ? " open" : ""}" data-skill="${esc(k.name)}">
      <div class="ev-skh"><h5>${esc(k.name)}</h5><span class="ev-n">${L.length ? `loaded in <b>${L.length}</b> of ${eps.length}` : "never loaded here"}</span></div>
      <p class="sd">${esc(k.desc || "")}</p>
      ${L.length ? `<p class="ev-mv">${["fixed", "broken", "kept", "still"].filter(x => m[x]).map(x => `<span class="ev-t ev-${x}"><b>${m[x]}</b> ${TRANS[x]}</span>`).join("")}</p>` : ""}
      <details${open ? " open" : ""}><summary>${L.length ? "Read the skill and open its cases" : "Read the skill"}</summary>${skillBody(k)}
        ${L.length ? `<p class="ev-sub">Cases that loaded it, opened at the load step</p><div class="ev-cases">${L.map(x => { const e = S.ep[x.id], t = trans(a2[x.id], a1[x.id]), th = e.thumbs[e.thumbs.length - 1];
          return `<button type="button" class="ev-case" data-evo-case="${esc(x.id)}" data-evo-step="${x.step}" title="Open at step ${x.step}">${th ? `<img src="${img("t", th)}" alt="" loading="lazy" class="${isRB(e) && !S.trueColour ? "rbi" : ""}">` : gone(e.ds, null, "", " ")}<span class="ev-w">${esc(where(e))}</span><span class="ev-t ev-${t}">${TRANS[t]}</span></button>`; }).join("")}</div>` : ""}
      </details></article>`;
  }).join("");

  /* the system prompt before and after evolution */
  const sysOf = r => { const c = {}; eps.forEach(e => { const k = r.episodes[e.id].sys; c[k] = (c[k] || 0) + 1; }); return Object.keys(c).sort((x, y) => c[y] - c[x])[0]; };
  const P = S.E.prompts || {}, s1 = sysOf(r1), s2 = sysOf(r2);
  const d = s1 && s2 && s1 !== s2 && P[s1] != null && P[s2] != null ? lineDiff(P[s1], P[s2]) : null;
  const add = d ? d.filter(x => x[0] === "+" && x[1].trim()).length : 0, del = d ? d.filter(x => x[0] === "-" && x[1].trim()).length : 0;
  const prompt = d ? `<p class="ev-lede"><span class="df-k add">+${add} lines</span>${del ? ` <span class="df-k del">−${del} lines</span>` : ""} in the system prompt, v1 → v2.</p><div class="df">${diffHTML(d)}</div>`
    : `<p class="ev-lede">The system prompt for this task did not change; evolution changed only its skills.</p>`;

  /* tool use per case, before and after */
  const use = r => {
    const o = { steps: 0, time: 0, timed: 0, t: {} };
    eps.forEach(e => {
      const st = r.episodes[e.id].steps; o.steps += st.length;
      const sp = spans(st); if (sp.length && sp[0].timed) { o.time += sp[sp.length - 1][1]; o.timed++; }
      st.forEach(s => { if (s.tool === "submit") return; const k = toolOf(s).label, x = o.t[k] = o.t[k] || { n: 0, x: 0, c: toolOf(s).c }; x.n++; if (isRej(s)) x.x++; });
    });
    return o;
  };
  const u1 = use(r1), u2 = use(r2), cnt = (u, k) => ((u.t[k] || {}).n || 0) / N;
  const names = [...new Set([...Object.keys(u2.t), ...Object.keys(u1.t)])].sort((x, y) => cnt(u1, y) + cnt(u2, y) - cnt(u1, x) - cnt(u2, x));
  const max = Math.max(0.01, ...names.map(k => Math.max(cnt(u1, k), cnt(u2, k))));
  const pct = x => x && x.n ? `${Math.round(100 * x.x / x.n)}%` : "–";
  const bars = (u, k, cls, c) => `<div class="ev-bar"><span class="${cls}" style="--tc:${c};width:${(100 * cnt(u, k) / max).toFixed(1)}%"></span><em>${cnt(u, k).toFixed(1)}</em></div>`;
  const tools = `<table class="ev-tab"><thead><tr><th>Tool</th><th>Calls per case <span class="ev-key"><i class="b1"></i>v1 <i class="b2"></i>v2</span></th><th class="num">Rejected</th></tr></thead>
    <tbody>${names.map(k => { const c = (u2.t[k] || u1.t[k]).c; return `<tr><th scope="row"><i class="ks" style="--tc:${c}"></i>${esc(k)}</th><td>${bars(u1, k, "b1", c)}${bars(u2, k, "b2", c)}</td><td class="num">${pct(u1.t[k])} → ${pct(u2.t[k])}</td></tr>`; }).join("")}</tbody></table>
    <p class="ev-lede">Per case on average: ${(u1.steps / N).toFixed(1)} → ${(u2.steps / N).toFixed(1)} steps${u1.timed && u2.timed ? `, ${fmtT(u1.time / u1.timed)} → ${fmtT(u2.time / u2.timed)}` : ""}.</p>`;

  box.innerHTML = `<div class="ev-head">${seg(tasks.map(t => [t, tName(t)]), T, "evoTask")}
      <p class="ev-meta">${info.rounds} rounds of evolution by ${esc(S.E.agent.evolver)} on ${info.n_val.toLocaleString("en")} validation cases. ${eps.length} are shown, chosen so that cases evolution fixed, broke and left unchanged all appear; one sampled run per case, so a single case can also change by chance.</p></div>
    <div class="ev-sum"><div><span class="ev-big">${right(a1)}<s>→</s>${right(a2)}</span><span class="ev-cap">of ${eps.length} cases right, v1 → v2</span></div>
      <div class="ev-mx">${jump("fixed")}${jump("broken")}${jump("kept")}${jump("still")}</div></div>
    <div class="ev-grid">
      <div class="ev-col"><p class="ev-h">Skills it wrote <small>${sk.length} · loaded in ${used} of ${eps.length} cases</small></p>${skills || `<p class="ev-lede">No skills for this task.</p>`}</div>
      <div class="ev-col">
        <div class="ev-sec"><p class="ev-h">Prompt sections it added</p>${prompt}</div>
        <div class="ev-sec"><p class="ev-h">How it uses its tools</p>${tools}</div>
      </div>
    </div>`;
}

/* ---------------------------------------------------------------- frames and licences */
function credits() {
  const src = sources(), used2 = new Set(((S.E && S.E.sources) || []).map(s => s.key));
  if (!src.length) return;
  const name = s => s.home ? `<a href="${esc(s.home)}">${esc(s.name)}</a>` : esc(s.name);
  const lic = s => s.licence_url ? `<a href="${esc(s.licence_url)}">${esc(s.licence)}</a>` : esc(s.licence);
  const shown = s => s.shown || (used2.has(s.key) && s.public);
  $("#creditsBody").innerHTML = `<p class="cr-lede">Frames appear here only when their source's licence lets anyone share them publicly, for non-commercial use, with attribution. They are resized and re-encoded (regions and boxes are drawn by the page) and are shared under their source's licence. Sources marked "not shown" keep their trajectories and answers, with a dot screen in place of each frame. Passages that retrieval returned from textbooks, guidelines and tutorial-video transcripts are not reproduced.</p>
    <div class="crw"><table class="crt"><thead><tr><th>Source</th><th>Used for</th><th>Licence</th><th>Frames</th><th>Credit</th></tr></thead>
    <tbody>${src.map(s => `<tr><th scope="row">${name(s)}</th><td>${esc(s.kind)}${used2.has(s.key) ? `${s.kind ? "; " : ""}Agent v2 validation frames` : ""}</td><td>${lic(s)}</td><td class="${shown(s) ? "ok" : "no"}">${shown(s) ? "shown" : "not shown"}</td><td>${esc(s.cite)}${!s.public && s.note ? `<small>${esc(s.note)}</small>` : ""}</td></tr>`).join("")}</tbody></table></div>
    <p class="fine">No endorsement by the dataset authors is implied. Annotations and source videos remain with their datasets under their original terms.</p>`;
}

/* ---------------------------------------------------------------- boot */
function index(list) { list.forEach(e => { S.ep[e.id] = e; }); }
async function loadP() { if (!S.P) { S.P = await getJSON("data/index.json"); index(S.P.episodes); credits(); } return S.P; }
async function loadE() {
  if (!S.E) {
    S.E = await getJSON("data/v2.json");
    index(S.E.episodes);
  }
  return S.E;
}
async function boot() {
  const deep = readHash();
  wire();
  try { await (isP() ? loadP() : loadE()); }
  catch (e) { $("#ep").innerHTML = `<p class="empty">Could not load the data (${esc(e.message)}).</p>`; return; }
  $$(".ver button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.ver === S.ver)));
  spine(); addEventListener("resize", spine);
  $("#fine").innerHTML = `Agent v0: the archived Stage II runs of our NeurIPS 2026 paper, <a href="https://arxiv.org/abs/2611.11437">arXiv:2611.11437</a>, on SurgKnowBench-Hard. Agents v1 and v2: validation rollouts of SurgAgentEvolve, before and after evolution. A case counts as correct by exact match, set F1, IoU ≥ 0.5 or per-criterion agreement; these per-case scores guide browsing only. Code: <a href="https://github.com/VITAgent/SurgAgent">github.com/VITAgent/SurgAgent</a>.`;
  const wantStep = S.step;
  await refresh(true);
  if (deep && S.cur && S.id && S.panel !== "evo") {
    const st = clamp(wantStep, 0, S.cur.tr.steps.length);
    /* seek() switches to the replay; a side-by-side link keeps its view and only marks the step */
    if (S.view === "side") { S.step = st; stepBar(); writeHash(); } else seek(st);
    $("#app").scrollIntoView();
  }
  /* the licence table needs the v0 index; fetch it after the first case is shown */
  loadP().catch(() => {});
}
boot();
})();
