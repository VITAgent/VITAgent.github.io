/* VITAgent v2 (variant G): data, drawing helpers, page chrome and behaviours shared by every v2 page.
   Needs assets/config.js and assets/team.js (paths relative to the page) loaded first. */
/* Site root, from this script's own URL, so links work from any page. */
const SITE = new URL("./", document.currentScript.src).href, V2 = SITE;
const C = window.VITAGENT, T = window.VITAGENT_TEAM;
const L = k => C.links[k];
const PAPER = L("bench.paper");
const year = new Date().getFullYear();
const ART = [
  { id: "bench", ic: "bench", name: "SurgKnowBench", kind: "benchmark", meta: "NeurIPS 2026", metaLong: "NeurIPS 2026, Evaluations and Datasets Track", desc: "The boundary of generalist models in surgery.", res: [["paper", "bench.paper"], ["code", "bench.code"]] },
  { id: "gym", ic: "gym", name: "SurgAgentGym", kind: "environment", desc: "An interaction environment connecting surgical visual input, perception tools and SurgWiki.", relation: ["Knowledge from", "wiki"], res: [["code", "gym.code"]], metaLong: "NeurIPS 2026, Evaluations and Datasets Track", pageRes: [["paper", "bench.paper"], ["code", "gym.code"]] },
  { id: "wiki", ic: "wiki", name: "SurgWiki", kind: "knowledge base", desc: "A regulated, multimodal surgical knowledge base that agents consult through SurgAgentGym.", res: [["code", "wiki.code"]], pageRes: [["paper", "bench.paper"], ["code", "wiki.code"]] },
  { id: "agent", ic: "agent", name: "SurgAgent", kind: "agent replay", desc: "Follow InternVL3-14B as it inspects a test frame, retrieves a case image and locates a grasper tip.", pageDesc: "Generalist agents in SurgAgentGym.", res: [["code", "agent.code"]], pageRes: [["paper", "bench.paper"]] },
  { id: "evolve", ic: "evolve", name: "SurgAgentEvolve", heroTitle: "SurgAgent<wbr>Evolve", kind: "self-improvement", desc: "Exploring how agents can learn from their own trajectories.", metaLong: "Research preview · In development", res: [["paper", "evolve.paper"]], pageRes: [] }
];
const PATH = [
  { t: "benchmarking", d: "We measure what general multimodal models already know about surgery, on their own.", s: "done" },
  { t: "agentic harness", d: "We give the agent tools to perceive the video and retrieve knowledge, and measure how much of the gap it closes.", s: "done" },
  { t: "recursive surgical superintelligence", d: "Our research direction: agents that use their own trajectories to improve how they approach surgical tasks.", s: "now" }
];
const PEOPLE = T.people.map(p => ({ ...p, initials: p.name.split(" ").map(w => w[0]).join("") }));
const SHORT = { lmu: "LMU", tum: "TUM", zeiss: "ZEISS" };
/* Monochrome logos (site/assets/logos/mono/*.png), one ink colour like the NeurIPS poster */
const ORG_NAME = { lmu: "LMU Munich", tum: "Technical University of Munich", mcml: "Munich Center for Machine Learning", oxford: "University of Oxford", zeiss: "Carl Zeiss AG", stuttgart: "University of Stuttgart", relai: "Konrad Zuse School of Excellence in Reliable AI (relAI)", neurips: "NeurIPS" };
const ORG_H = { lmu: 34, tum: 30, mcml: 17, oxford: 34, zeiss: 34, stuttgart: 26, relai: 32, neurips: 34 };
const logo = (k, scale = 1) => k === "independent"
  ? `<span class="lg missing"><span class="lg-t">Independent</span></span>`
  : `<span class="lg" title="${ORG_NAME[k]}"><img src="${SITE}assets/logos/mono/${k}.png" alt="${ORG_NAME[k]}" style="height:${Math.round((ORG_H[k] || 30) * scale)}px" onerror="this.parentNode.classList.add('missing')"><span class="lg-t">${SHORT[k] || k}</span></span>`;
const NAV = [["explorer", V2 + "explorer/"], ["research", V2 + "research/"], ["about us", V2 + "about/"], ["github", "https://github.com/VITAgent"]];
const navLinks = () => NAV.map(([t, h]) => {
  const url = new URL(h), path = location.pathname.replace(/index\.html$/, "");
  const current = url.origin === location.origin && (path === url.pathname.slice(0, -1) || path.startsWith(url.pathname));
  return `<a href="${h}"${current ? ' aria-current="page"' : ""}>${t}</a>`;
}).join("");
const res = (a, fmt) => a.res.map(([l, k]) => fmt(l, L(k))).join("");

const TASKF = { "tool detection": "spatial", "tool localization": "spatial", "triplet detection": "spatial", "phase recognition": "temporal", "action recognition": "temporal", "CVS assessment": "workflow", "skill assessment": "workflow" };
/* procedures, datasets and tasks as listed in the paper's dataset appendix */
const PROC = [
  { k: "gallbladder", ic: "gallbladder", name: "Cholecystectomy", sub: "laparoscopic", data: ["Cholec80", "Cholec80-CVS", "CholecT50", "HeiChole"], tasks: ["tool detection", "tool localization", "triplet detection", "phase recognition", "action recognition", "CVS assessment", "skill assessment"] },
  { k: "stomach", ic: "stomach", name: "Gastric bypass", sub: "laparoscopic Roux-en-Y", data: ["MultiBypass140"], tasks: ["phase recognition"] },
  { k: "uterus", ic: "uterus", name: "Hysterectomy", sub: "laparoscopic", data: ["AutoLaparo"], tasks: ["phase recognition", "tool detection"] },
  { k: "colon", ic: "colon", name: "Colorectal", sub: "laparoscopic proctocolectomy", data: ["HeiCo"], tasks: ["phase recognition"] },
  { k: "prostate", ic: "prostate", name: "Prostatectomy", sub: "robot-assisted radical", data: ["GraSP"], tasks: ["phase recognition", "tool detection"] },
  { k: "pituitary", ic: "pituitary", name: "Pituitary", sub: "endoscopic transsphenoidal", data: ["PitVis"], tasks: ["phase recognition", "tool detection"] },
  { k: "eye", ic: "eye", name: "Cataract", sub: "phacoemulsification", data: ["Cataract-101", "CATARACTS"], tasks: ["phase recognition", "tool detection"] }
];
/* the 17 models of the paper's Stage I table (Table 1): name, group, mean rank */
const MODELS = [
  ["GPT-4o-mini", "Proprietary", 7.7], ["Claude-Haiku-4.5", "Proprietary", 8.9],
  ["InternVL2.5-8B", "Open-source", 11.7], ["Qwen2.5-VL-7B-Instruct", "Open-source", 11.6], ["Qwen3-VL-8B-Instruct", "Open-source", 8.1], ["Qwen3-VL-8B-Thinking", "Open-source", 6.3],
  ["Pixtral-12B-2409", "Open-source", 10.7], ["InternVL3-14B", "Open-source", 9.7], ["InternVL2.5-26B", "Open-source", 12.6], ["Gemma-3-27B-it", "Open-source", 10.0],
  ["Qwen2.5-VL-32B-Instruct", "Open-source", 10.9], ["Qwen3-VL-32B-Instruct", "Open-source", 3.6], ["Qwen2.5-VL-72B-Instruct", "Open-source", 8.3], ["InternVL2.5-78B", "Open-source", 7.0],
  ["HuatuoGPT-Vision-34B-hf", "Medical-domain", 7.6], ["Lingshu-32B", "Medical-domain", 9.2], ["MedGemma-27B-it", "Medical-domain", 9.1]
];

const GP = { blue: "#1d5fbf", cyan: "#19b3c9", hi: "#cdeef4", signal: "#ff5a5f", paper: "#f3f6f7", ink: "#0c1f33", cyanL: "#9fdbe6", signalL: "#ffd9da" };


const HERO_STAGES = [
  { name: "Understand", line: "Can a general model understand surgery?" },
  { name: "Solve", line: "Can an agent solve it with tools?" },
  { name: "Evolve", line: "Can it evolve toward competence?" }
];
const heroConcept = () => `<figure class="hero-concept" aria-label="Understand, Solve, Evolve: the surgical agent pathway">
  <div class="hero-matrix-disc"><canvas id="hero-matrix" aria-hidden="true"></canvas>
    <a class="sticker" href="${PAPER}">NeurIPS<br>2026 ✦<br>preprint<br>out</a></div>
  <figcaption class="hero-caption"><h2 class="hero-stage-name">${HERO_STAGES[0].name}</h2>
    <p class="hero-stage-line">${HERO_STAGES[0].line}</p>
    <div class="hero-steps" role="group" aria-label="Animation stages">${HERO_STAGES.map((s, i) => `<button type="button" data-hero-step="${i}" aria-label="${s.name}: ${s.line}" aria-pressed="${i === 0}"></button>`).join("")}</div></figcaption>
</figure>`;

/* The legacy eye, tool calls and helix, rendered in the current site's two inks. */
function heroAnimation() {
  const canvas = document.getElementById("hero-matrix"), ctx = canvas?.getContext("2d");
  if (!ctx) return;
  const figure = canvas.closest(".hero-concept"), reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const name = figure.querySelector(".hero-stage-name"), line = figure.querySelector(".hero-stage-line");
  const buttons = [...figure.querySelectorAll("[data-hero-step]")];
  const R = 15, N = R * 2 + 1, STEP_MS = 5200, cells = [];
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    if (x * x + y * y <= (R + .3) ** 2) cells.push({ x, y, delay: ((x + R) * 73 + (y + R) * 137) % 480 });
  }
  const tools = [[-9, -8], [9, -8], [9, 8], [-9, 8]];
  const scenes = [
    (x, y, t) => { // Understand: an eye looking around.
      const half = 7.2 * (1 - (x / 13.5) ** 2), px = 4 * Math.sin(t * 1.3), py = 1.2 * Math.sin(t * .7);
      if (Math.abs(x) <= 13.5 && Math.abs(Math.abs(y) - half) < .62) return 1;
      const d = Math.hypot(x - px, y - py);
      if (Math.abs(y) < half - .4 && d <= 4.6) return d <= 1.6 ? 0 : (Math.hypot(x - px - 1.6, y - py + 1.6) < .8 ? 2 : 1);
      return 0;
    },
    (x, y, t) => { // Solve: four complete agent → tool → agent exchanges per stage.
      const k = Math.floor(t / 1.3) % tools.length, f = (t / 1.3) % 1, [tx, ty] = tools[k];
      const g = f < .4 ? f / .4 : f < .6 ? 1 : 1 - (f - .6) / .4;
      if ((f < .4 || f > .6) && x === Math.round(tx * g * .78) && y === Math.round(ty * g * .78)) return 2;
      for (let i = 0; i < tools.length; i++) {
        const [qx, qy] = tools[i], dx = Math.abs(x - qx), dy = Math.abs(y - qy);
        if (dx <= 2 && dy <= 2) {
          if (i === k && f >= .4 && f <= .6) return 2;
          if (dx === 2 || dy === 2) return 1;
          return i === k && f > .6 && dx + dy === 0 ? 2 : 0;
        }
      }
      const d = Math.abs(x) + Math.abs(y);
      if (d <= 3) return d === 3 || d === 0 ? 1 : 0;
      for (const [qx, qy] of tools) {
        const u = (x * qx + y * qy) / (qx * qx + qy * qy);
        if (u >= .22 && u <= .78 && Math.hypot(x - u * qx, y - u * qy) < .5 && d % 2 === 0) return 3;
      }
      return 0;
    },
    (x, y, t) => { // Evolve: a rotating double helix.
      if (Math.abs(x) > 13) return 0;
      const f = u => 6.5 * Math.sin(u * .3 + t * 1.8), front = Math.cos(x * .3 + t * 1.8) > 0;
      const lo = Math.min(f(x - .5), f(x + .5)) - .55, hi = Math.max(f(x - .5), f(x + .5)) + .55;
      if (y >= lo && y <= hi) return front ? 1 : 3;
      if (-y >= lo && -y <= hi) return front ? 3 : 1;
      if (x % 4 === 0 && Math.abs(f(x)) > 2.5 && Math.abs(y) < Math.abs(f(x)) - 1.2) return 3;
      return 0;
    }
  ];
  const colors = ["#c8dce6", GP.blue, GP.signal, GP.cyan];
  let step = 0, previous = 0, elapsed = 0, previousTime = 0;
  let visible = false, frame = 0, last = null, lastDraw = 0;
  function draw() {
    const width = canvas.getBoundingClientRect().width;
    if (!width) return;
    const size = Math.round(width * Math.min(devicePixelRatio || 1, 2));
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    const cell = size / N, radius = cell * .34;
    ctx.clearRect(0, 0, size, size);
    for (const p of cells) {
      const old = !reduced.matches && elapsed < p.delay;
      const level = scenes[old ? previous : step](p.x, p.y, old ? previousTime : elapsed / 1000);
      const x = (p.x + R + .5) * cell, y = (p.y + R + .5) * cell;
      if (level === 1) {
        ctx.fillStyle = GP.cyan; ctx.globalAlpha = .65;
        ctx.beginPath(); ctx.arc(x + cell * .18, y + cell * .11, radius, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = colors[level]; ctx.beginPath(); ctx.arc(x, y, level ? radius : radius * .76, 0, Math.PI * 2); ctx.fill();
    }
  }
  function setStep(next) {
    previous = step; previousTime = elapsed / 1000; step = next; elapsed = 0;
    name.textContent = HERO_STAGES[step].name; line.textContent = HERO_STAGES[step].line;
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === step)));
    draw();
  }
  function tick(now) {
    frame = 0;
    if (!canvas.isConnected) return;
    elapsed += last === null ? 0 : Math.min(now - last, 120); last = now;
    if (elapsed >= STEP_MS) setStep((step + 1) % scenes.length);
    if (now - lastDraw >= 66) { draw(); lastDraw = now; }
    frame = requestAnimationFrame(tick);
  }
  function playback() {
    if (visible && !document.hidden && !reduced.matches) {
      if (!frame) frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame); frame = 0; last = null;
    }
  }
  buttons.forEach((button, i) => button.addEventListener("click", () => { setStep(i); last = null; }));
  new ResizeObserver(draw).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; playback(); }).observe(canvas);
  document.addEventListener("visibilitychange", playback);
  reduced.addEventListener("change", () => { playback(); draw(); });
  draw();
}


/* Organ map in a flat, warm illustration style (drawn for this prototype), no body outline */
/* Hand-drawn organ illustrations (flat, warm, thin dark-red outline), arranged anatomically without a body outline. */
function organsArt() {
  /* AI-generated organ illustrations (Google Gemini), background removed and cropped per organ.
     Placed in the composite's own coordinates: x = 447 + (px - 142) * .62, y = 40 + (py - 81) * .62 */
  const B = { pituitary: [295, 80, 109, 145], eye: [477, 82, 185, 148], stomach: [373, 254, 270, 261], gallbladder: [261, 288, 133, 175], colon: [262, 486, 372, 406], uterus: [142, 870, 309, 248], prostate: [518, 891, 150, 188] };
  const s = .62, X = px => 447 + (px - 142) * s, Y = py => 40 + (py - 81) * s;
  return Object.entries(B).map(([k, [x, y, w, h]]) => `<image class="og" data-k="${k}" href="${SITE}assets/organs-ai/${k}.png?v=2" x="${X(x).toFixed(1)}" y="${Y(y).toFixed(1)}" width="${(w * s).toFixed(1)}" height="${(h * s).toFixed(1)}"/>`).join("");
}

function bodyMap() {
  const cx = 600, sm = (pts, closed = true) => { // Catmull-Rom through points -> cubic Béziers
    const P = closed ? [pts[pts.length - 1], ...pts, pts[0], pts[1]] : [pts[0], ...pts, pts[pts.length - 1]];
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < P.length - 2; i++) { const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]]; d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0]} ${p2[1]}`; }
    return d + (closed ? "Z" : "");
  };
  const half = [[18, 138], [20, 166], [62, 182], [106, 196], [130, 226], [140, 276], [144, 336], [142, 392], [120, 394], [118, 334], [112, 284], [104, 268], [100, 330], [94, 404], [96, 456], [92, 478], [112, 544], [120, 604], [110, 664], [46, 700], [0, 706]];
  const R = half.map(([x, y]) => [cx + x, y]), Lf = half.slice(0, -1).reverse().map(([x, y]) => [cx - x, y]);
  const outline = sm([...R, ...Lf]);
  const ORG = {
    pituitary: { at: [559, 108], side: "L", ly: 70 },
    eye: { at: [756, 83], side: "R", ly: 60 },
    gallbladder: { at: [539, 238], side: "L", ly: 210 },
    stomach: { at: [731, 238], side: "R", ly: 210 },
    colon: { at: [539, 393], side: "L", ly: 385 },
    uterus: { at: [542, 585], side: "L", ly: 565 },
    prostate: { at: [728, 616], side: "R", ly: 565 }
  };
  const tcol = { spatial: GP.blue, temporal: GP.cyan, workflow: GP.signal };
  const chip = (t, x, y) => { const lab = t.replace(" recognition", "").replace(" detection", " det.").replace(" localization", " loc.").replace(" assessment", "").toUpperCase(), w = lab.length * 7.25 + 12, c = tcol[TASKF[t]]; return [`<rect x="${x}" y="${y}" width="${w}" height="19" fill="#fff" stroke="${c}" stroke-width="1.5"/><text x="${x + 6}" y="${y + 14}" font-family="Space Mono, monospace" font-size="11.5" font-weight="700" fill="${c}">${lab}</text>`, w]; };
  const label = (p, i) => {
    const o = ORG[p.k], L = o.side === "L", x0 = L ? 110 : 830, w = 290;
    const dl = []; for (let j = 0; j < p.data.length; j += 2) dl.push(p.data.slice(j, j + 2).join(" · "));
    let chips = "", cxp = x0, cy = o.ly + 56 + (dl.length - 1) * 18, maxw = x0 + w;
    p.tasks.forEach(t => { const [svg, wd] = chip(t, cxp, cy); if (cxp + wd > maxw) { cxp = x0; cy += 24; } const [svg2] = chip(t, cxp, cy); chips += svg2; cxp += wd + 6; });
    const ax = L ? x0 + w + 8 : x0 - 8, ay = o.ly + 8, [ox, oy] = o.at, ex = L ? Math.min(ox - 24, 470) : Math.max(ox + 24, 790);
    return `<g class="bl" data-k="${p.k}" tabindex="0" aria-label="${p.name}: ${p.data.join(", ")}">
      <path class="ld" d="M${ax} ${ay}H${ex}L${ox} ${oy}" fill="none"/><circle class="dot" cx="${ox}" cy="${oy}" r="5"/>
      <text x="${x0}" y="${o.ly}" font-family="Space Mono, monospace" font-size="13" font-weight="700" fill="${GP.blue}">0${i + 1}</text>
      <text class="nm" x="${x0 + 32}" y="${o.ly + 2}" font-family="Bricolage Grotesque, sans-serif" font-size="26" font-weight="800" letter-spacing="-.5">${p.name}</text>
      <text x="${x0}" y="${o.ly + 24}" font-family="Space Mono, monospace" font-size="12" letter-spacing="1" fill="#5a6b7d">${p.sub.toUpperCase()}</text>
      ${dl.map((ln, j) => `<text x="${x0}" y="${o.ly + 45 + j * 18}" font-family="Space Mono, monospace" font-size="13" fill="${GP.ink}">${ln}</text>`).join("")}
      ${chips}</g>`;
  };
  return `<figure class="bodymap"><svg viewBox="100 20 1020 700" role="img" aria-label="Organ map of the seven procedures, arranged as in the body: pituitary gland and eye at the top, gallbladder and stomach, large intestine, then uterus and prostate">
    ${organsArt()}
    ${PROC.map(label).join("")}
    
  </svg>
  <figcaption class="bkey"><b>7 procedures, 7 tasks.</b>${[["spatial", "recognition", "tool det. · tool loc. · triplet det."], ["temporal", "reasoning", "phase · action"], ["workflow", "assessment", "CVS · skill"]].map(([f, n, t]) => `<i style="border-color:${tcol[f]};color:${tcol[f]}">${f}</i><em>${n}</em><span>${t}</span>`).join("")}<small class="cred">Organ illustrations: AI-generated, for orientation only.</small></figcaption></figure>`;
}
/* Stage I leaderboard: bar length = mean rank (out of 17), lower is better */
function modelRanks() {
  const K = { "Open-source": "var(--c1)", Proprietary: "var(--ink)", "Medical-domain": "var(--c2)" };
  return `<figure class="ranks"><ol>${[...MODELS].sort((a, b) => a[2] - b[2]).map(([n, g, r]) => `<li style="--k:${K[g]}"><span>${n}</span><em><i style="width:${(r / 17 * 100).toFixed(1)}%"></i>${r.toFixed(1)}</em></li>`).join("")}</ol>
  <figcaption><b>17 models.</b><span>Mean rank, lower is better</span>${Object.entries(K).map(([g, c]) => `<span><i style="--k:${c}"></i>${g}</span>`).join("")}</figcaption></figure>`;
}

/* ---------- page chrome, shared by every v2 page ---------- */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches, alive = () => true;
const header = () => `<header><a class="logo" href="${V2}" aria-label="VITAgent home">VITAgent</a><nav aria-label="Main">${navLinks()}</nav></header>`;
/* Funding: a white card under the claim (official funder marks must sit on white) and a line in the footer */
const fundCard = () => { const F = C.funding; if (!F) return "";
  return `<aside class="fund" aria-label="Funding">
    <p class="fund-k">Funded project</p>
    <p class="fund-amt"><b>${F.amount}</b><span>${F.program ? `a <a href="${F.programUrl}">${F.program}</a> project` : ""}</span></p>
    <div class="fund-by">${F.logo ? `<img src="${SITE}${F.logo}" alt="With funding from the ${F.funderName}">` : `<p><span class="fund-l">With funding from the</span><b>${F.funderName}</b><span class="fund-l">${F.funder}${F.code ? ` · ${F.code}` : ""}</span></p>`}</div>
    <dl class="fund-who"><div><dt>Team lead</dt><dd>${F.lead.url ? `<a href="${F.lead.url}">${F.lead.name}</a>` : F.lead.name}${F.lead.org ? `, ${F.lead.org}` : ""}</dd></div>${F.partner ? `<div><dt>Industry partner</dt><dd>${F.partner}</dd></div>` : ""}</dl>
  </aside>`; };
const fundLine = () => { const F = C.funding; return F ? `<p class="fund-note">VITAgent is a ${F.program} project funded by the ${F.funderName} (${F.funder})${F.code ? ` under grant ${F.code}` : ""}.</p>` : ""; };
const footer = () => `<footer><div class="wrap"><p class="big">VITAgent</p><p>${C.contact} · <a href="https://github.com/VITAgent">github.com/VITAgent</a> · © ${year}</p>${fundLine()}</div></footer>`;
/* where each artifact card leads */
const pageOf = id => `${SITE}${id}/`;
const resLinks = a => res(a, (l, u) => u ? `<a href="${u}">${l}</a>` : `<i>${l} ${a.unavailable || "soon"}</i>`);

/* Team list with institution filter, shared by Home and About us */
const teamSection = () => `<section class="land" id="team"><div class="wrap"><h2>Team</h2>
      <div class="filt" role="group" aria-label="Filter by institution"><button type="button" data-aff="" aria-pressed="true">All</button>${Object.keys(T.institutions).map(k => `<button type="button" data-aff="${k}" aria-pressed="false">${k === "independent" ? "Independent" : logo(k, .7)}</button>`).join("")}</div>
      <ul class="credits">${PEOPLE.map(p => `<li data-aff="${p.affiliations.join(" ")}"><b>${p.url ? `<a href="${p.url}">${p.name}</a>` : p.name}</b><span class="dots"></span>${p.affiliations.map(k => logo(k, .7)).join("")}</li>`).join("")}</ul></div></section>`;

const homeBody = () => `
    <div class="wrap">
      ${header()}
      <div class="hero">
        <div>
          <h1 class="mis" aria-label="VITAgent"><span class="l1" aria-hidden="true"><span class="vita">VIT</span><span class="a">A</span>gent</span><span class="l2" aria-hidden="true"><span class="vita">VIT</span><span class="a">A</span>gent</span></h1>
          <p class="claim">Surgical agents for <mark>surgical understanding</mark>.</p>
          ${fundCard()}
        </div>
        ${heroConcept()}
      </div>
      <div class="vitals">
        <dl class="dict" aria-label="Where the name comes from"><div><dt>vīta</dt><dd><i>Latin, noun</i>life</dd></div><div><dt>agent</dt><dd><i>noun</i>one that perceives, decides and acts</dd></div></dl>
        <canvas id="gvitals" aria-hidden="true"></canvas>
      </div>
    </div>
    <section class="land" id="pathway"><div class="wrap"><h2>Pathway</h2>
      <ol class="path">${PATH.map((p, i) => `<li><div class="num mis"><span class="l1">${i + 1}</span><span class="l2" aria-hidden="true">${i + 1}</span></div>
        <h3>${p.t}</h3>${p.s === "now" ? `<span class="now-tag">Now printing</span>` : ""}<p>${p.d}</p></li>`).join("")}</ol></div></section>
    <section class="land" id="news"><div class="wrap"><h2>News</h2>
      <ul class="news">${C.news.map(n => `<li><span class="date">${n.date}</span><p>${n.text}</p>${n.resource && L(n.resource) ? `<a href="${L(n.resource)}">${n.label} →</a>` : ""}</li>`).join("")}</ul></div></section>
    <section class="land" id="artifacts"><div class="wrap"><h2>Artifacts</h2>
      <div class="cards">${ART.map((a, i) => `<article class="card" data-node="${a.id}"><canvas class="emb" data-emblem="${a.id}"${i === 0 ? ' data-on="blue"' : ""} aria-hidden="true"></canvas><h3><a class="go" href="${pageOf(a.id)}">${a.name}</a></h3>${a.meta ? `<p class="meta">${a.meta}</p>` : ""}<p>${a.desc}</p>
        ${a.relation ? `<div class="relation"><span>${a.relation[0]}</span> <a href="${pageOf(a.relation[1])}">${ART.find(x => x.id === a.relation[1]).name} →</a></div>` : ""}
        <div class="r">${resLinks(a)}</div></article>`).join("")}</div>
      <figure class="sysw" aria-label="How the artifacts fit together. SurgAgentGym exposes a ToolBox of tools and access to the SurgWiki reference knowledge base. SurgAgent sends actions to the Gym and receives observations. SurgKnowBench evaluates on top of the Gym. Trajectories from the Gym feed SurgAgentEvolve, which produces the next version of SurgAgent."><svg id="gsystem" aria-hidden="true"></svg></figure>
    </div></section>
    ${teamSection()}
    ${footer()}`;

/* Home: renders into <div class="vG" id="root">. */
function renderHome() {
  document.getElementById("root").innerHTML = homeBody();
  heroAnimation(); vitals(); emblems(); systemMap(); teamFilter(); reveal();
}
/* About us: page hero, team, contact. */
function renderAbout() {
  document.getElementById("root").innerHTML = `<a class="gym-skip" href="#main">Skip to content</a>
    <div class="wrap">${header()}</div>
    <main id="main">
    <div class="wrap"><div class="phero"><div>
        <h1 class="mis page" aria-label="About us"><span class="l1" aria-hidden="true">About us</span><span class="l2" aria-hidden="true">About us</span></h1>
        <p class="lede">The people behind surgical agents for surgical understanding.</p>
        <div class="reading-links"><a href="${V2}research/">Our research</a><a href="${V2}explorer/">Explore the trajectories</a></div></div>
      <canvas class="emb" data-emblem="agent" aria-hidden="true"></canvas></div></div>
    ${teamSection()}
    <section class="land" id="contact"><div class="wrap research-resources"><div><h2>Contact</h2></div>
      <div>
      <div class="reading-links">${C.contact ? `<a href="mailto:${C.contact}">${C.contact}</a>` : ""}<a href="https://github.com/VITAgent">VITAgent on GitHub</a></div></div></div></section>
    </main>
    ${footer()}`;
  teamFilter(); emblems(); reveal();
}
/* Research pages keep their readable content in HTML and share the v2 navigation. */
function renderEditorial() {
  const root = document.getElementById("root");
  root.querySelector("[data-slot=header]").outerHTML = header();
  root.insertAdjacentHTML("beforeend", footer());
  emblems(); reveal();
}
/* Artifact page: the page's own static sections stay; header, hero, optional organ map and footer are filled in. */
function renderArtifact(id) {
  const a = ART.find(x => x.id === id), root = document.getElementById("root");
  root.querySelector("[data-slot=header]").outerHTML = header();
  root.querySelector("[data-slot=hero]").outerHTML = `<div class="phero">
        <div><h1 class="mis page" aria-label="${a.name}"><span class="l1" aria-hidden="true">${a.heroTitle || a.name}</span><span class="l2" aria-hidden="true">${a.heroTitle || a.name}</span></h1>
          ${a.metaLong ? `<p class="meta">${a.metaLong}</p>` : ""}<p class="lede">${a.pageDesc || a.desc}</p>${a.motivation ? `<p class="gym-motivation">${a.motivation}</p>` : ""}<div class="r">${resLinks({ res: a.pageRes || a.res })}</div></div>
        <canvas class="emb" data-emblem="${a.id}" aria-hidden="true"></canvas></div>`;
  const map = root.querySelector("[data-slot=bodymap]"); if (map) map.outerHTML = bodyMap();
  const ranks = root.querySelector("[data-slot=models]"); if (ranks) ranks.outerHTML = modelRanks();
  root.insertAdjacentHTML("beforeend", footer());
  emblems(); bodymapHover(); gymEnvironmentDemo(); reveal();
}
/* The environment interface, illustrated with a generic agent. This does not run tools. */
function gymEnvironmentDemo() {
  const demo = document.querySelector(".gym-demo");
  if (!demo) return;
  const tabs = [...demo.querySelectorAll('[role="tab"]')];
  const panel = demo.querySelector('[role="tabpanel"]');
  const playButton = demo.querySelector(".gym-play-toggle");
  const live = demo.querySelector(".gym-live");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const stepDuration = 6000, actionDuration = 900; // Illustration pacing, not measured tool latency.
  demo.style.setProperty("--demo-duration", `${stepDuration}ms`);
  const views = [
    { title: "Task + visual input", detail: "The agent receives the question and the original image or sampled frames." },
    { action: "perceive()", request: "The agent requests regions in the current visual input.", title: "Region proposals", detail: "The environment returns geometric regions and their IDs. The agent interprets what they show." },
    { action: "retrieve()", request: "The agent sends a query and selects a knowledge source type.", title: "Reference evidence", detail: "The environment returns retrieved text and provenance, with representative images when available." }
  ];
  let current = 0, timer = null, phaseTimer = null, inView = false, autoplay = !motion.matches;
  function stopTimer() {
    clearTimeout(timer); timer = null;
    demo.dataset.playing = "false";
  }
  function response() {
    clearTimeout(phaseTimer); phaseTimer = null;
    const view = views[current];
    demo.dataset.phase = "observation";
    demo.querySelector(".gym-proposals").hidden = current !== 1;
    demo.querySelector(".gym-frame-label").textContent = current === 1
      ? "Region proposals · reconstructed" : "Input frame";
    demo.querySelector(".gym-knowledge-ready").hidden = current === 2;
    demo.querySelector(".gym-knowledge-return").hidden = current !== 2;
    demo.querySelector("[data-response-label]").textContent = "Environment returns";
    demo.querySelector("[data-response-title]").textContent = view.title;
    demo.querySelector("[data-response-detail]").textContent = view.detail;
    live.textContent = `${view.title}. ${view.detail}`;
  }
  function syncPlayback() {
    playButton.textContent = autoplay ? "Pause" : "Play";
    playButton.setAttribute("aria-label", autoplay ? "Pause automatic illustration" : "Play automatic illustration");
    live.setAttribute("aria-live", autoplay ? "off" : "polite");
    if (!autoplay || !inView || document.hidden) { stopTimer(); return; }
    if (timer !== null) return;
    demo.dataset.playing = "true";
    timer = setTimeout(() => {
      timer = null;
      if (autoplay && inView && !document.hidden) show((current + 1) % tabs.length);
    }, stepDuration);
  }
  function pause() {
    autoplay = false;
    if (phaseTimer !== null) response();
    syncPlayback();
  }
  function show(i, focus = false) {
    stopTimer();
    clearTimeout(phaseTimer); phaseTimer = null;
    current = i;
    demo.dataset.step = i;
    tabs.forEach((tab, n) => {
      tab.setAttribute("aria-selected", String(n === i));
      tab.tabIndex = n === i ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", tabs[i].id);
    if (focus) tabs[i].focus({ preventScroll: true });
    if (i === 0 || motion.matches) response();
    else {
      demo.dataset.phase = "action";
      demo.querySelector(".gym-proposals").hidden = true;
      demo.querySelector(".gym-frame-label").textContent = "Input frame";
      demo.querySelector(".gym-knowledge-ready").hidden = false;
      demo.querySelector(".gym-knowledge-return").hidden = true;
      demo.querySelector("[data-response-label]").textContent = "Agent action";
      demo.querySelector("[data-response-title]").textContent = views[i].action;
      demo.querySelector("[data-response-detail]").textContent = views[i].request;
      live.textContent = views[i].request;
      phaseTimer = setTimeout(response, actionDuration);
    }
    syncPlayback();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => { pause(); show(i); });
    tab.addEventListener("keydown", e => {
      let target;
      if (e.key === "ArrowRight") target = (i + 1) % tabs.length;
      if (e.key === "ArrowLeft") target = (i + tabs.length - 1) % tabs.length;
      if (e.key === "Home") target = 0;
      if (e.key === "End") target = tabs.length - 1;
      if (target !== undefined) { e.preventDefault(); pause(); show(target, true); }
    });
  });
  playButton.addEventListener("click", () => {
    autoplay = !autoplay;
    if (!autoplay && phaseTimer !== null) response();
    syncPlayback();
  });
  demo.addEventListener("focusin", e => { if (e.target !== playButton) pause(); });
  if ("IntersectionObserver" in window) {
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .2;
      if (!inView && phaseTimer !== null) response();
      syncPlayback();
    }, { threshold: [0, .2] });
    visibility.observe(demo.querySelector(".gym-flow"));
  } else { inView = true; }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && phaseTimer !== null) response();
    syncPlayback();
  });
  addEventListener("pagehide", () => { stopTimer(); if (phaseTimer !== null) response(); });
  addEventListener("pageshow", syncPlayback);
  motion.addEventListener("change", () => { if (motion.matches) pause(); });

  const example = document.querySelector(".gym-perception-example");
  example.querySelectorAll("[data-show]").forEach(button => button.addEventListener("click", () => {
    const regions = button.dataset.show === "regions";
    example.dataset.view = button.dataset.show;
    example.querySelector(".gym-proposals").hidden = !regions;
    example.querySelector("[data-example-caption]").textContent = regions
      ? "Six returned regions; boxes redrawn from the log." : "Original input · CholecT50 VID92 / 001148.";
    example.querySelectorAll("[data-show]").forEach(option => {
      option.setAttribute("aria-pressed", String(option === button));
    });
  }));

  document.querySelectorAll('a[href="#credits"]').forEach(link => link.addEventListener("click", () => {
    document.getElementById("credits").open = true;
  }));
  const code = document.querySelector("[data-gym-code]");
  if (code && L("gym.code")) {
    const a = document.createElement("a");
    a.href = L("gym.code"); a.textContent = "Code"; code.replaceWith(a);
  }
  const visitHash = () => {
    const key = location.hash.slice(1);
    if (key === "credits" || key === "tool-examples") {
      document.getElementById("credits").open = true;
      document.getElementById("credits").scrollIntoView();
    }
  };
  show(0);
  addEventListener("hashchange", visitHash);
  visitHash();
}

/* ---------- behaviours ---------- */
function vitals() {
      const cv = document.getElementById("gvitals"); if (!cv) return;
      const ctx = cv.getContext("2d"); let W, H, P, cols, rows, head = 0, buf = [], n = 0, last = 0;
      const beat = t => { if (t < .08) return Math.sin(t / .08 * Math.PI) * .12; if (t > .16 && t < .2) return -(t - .16) / .04 * .16; if (t >= .2 && t < .25) return -.16 + (t - .2) / .05 * 1.16; if (t >= .25 && t < .3) return 1 - (t - .25) / .05 * 1.3; if (t >= .3 && t < .34) return -.3 + (t - .3) / .04 * .3; if (t > .5 && t < .66) return Math.sin((t - .5) / .16 * Math.PI) * .2; return 0; };
      const period = () => Math.max(40, Math.round(cols / 2.6)), level = i => Math.round(rows * .66) - Math.round(beat((i % period()) / period()) * rows * .56);
      const size = () => { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; W = cv.width = Math.round(r.width * d); H = cv.height = Math.round(r.height * d); P = Math.round(5 * d); cols = Math.ceil(W / P); rows = Math.floor(H / P); buf = Array.from({ length: cols }, (_, i) => level(i)); head = cols - 1; n = cols; };
      const draw = () => { ctx.clearRect(0, 0, W, H); const rad = P * .36; ctx.fillStyle = "#d3dde3";
        for (let y = 0; y < rows; y += 2) for (let x = 0; x < cols; x += 2) { ctx.beginPath(); ctx.arc(x * P + P / 2, y * P + P / 2, rad * .6, 0, 7); ctx.fill(); }
        for (let i = 0; i < cols; i++) { const age = (head - i + cols) % cols; if (!still && age > cols * .92) continue; ctx.globalAlpha = still ? 1 : Math.max(.18, 1 - age / cols); ctx.fillStyle = GP.blue;
          const a = Math.min(buf[i], buf[(i + 1) % cols]), b = Math.max(buf[i], buf[(i + 1) % cols]); for (let y = a; y <= b; y++) { ctx.beginPath(); ctx.arc(i * P + P / 2, y * P + P / 2, rad, 0, 7); ctx.fill(); } }
        ctx.globalAlpha = 1; if (!still) { ctx.fillStyle = GP.signal; ctx.beginPath(); ctx.arc(head * P + P / 2, buf[head] * P + P / 2, rad * 1.7, 0, 7); ctx.fill(); } };
      const tick = ts => { if (!alive()) return; if (ts - last > 22) { last = ts; n++; head = (head + 1) % cols; buf[head] = level(n); draw(); } requestAnimationFrame(tick); };
      size(); draw(); addEventListener("resize", () => { if (alive()) { size(); draw(); } }); if (!still) requestAnimationFrame(tick);
    }
function emblems() {
      const EMB = {
        bench: (x, y, t) => { const H = [5, 9, 6, 12, 8], col = Math.floor((x + 7) / 3), inBar = (x + 7) % 3 < 2; if (y === 7) return 3; if (!inBar || col > 4) return 0; const grow = t ? Math.min(1, Math.max(0, (t % 4) * 1.4 - col * .18)) : 1, h = Math.round(H[col] * grow); return y <= 6 && y > 6 - h ? (col === 3 ? 2 : 1) : 0; },
        gym: (() => { const tools = [[-4, -3], [4, -4], [2, 4]], path = [[-5, 4], ...tools, [-5, 4]]; return (x, y, t) => { const k = (t * .9) % (path.length - 1), i = Math.floor(k), f = k - i; const ax = Math.round(path[i][0] + (path[i + 1][0] - path[i][0]) * f), ay = Math.round(path[i][1] + (path[i + 1][1] - path[i][1]) * f); if (x === ax && y === ay) return 2; for (const [tx, ty] of tools) if (Math.abs(x - tx) <= 1 && Math.abs(y - ty) <= 1 && !(x === tx && y === ty)) return 1; if (Math.abs(x) === 7 || Math.abs(y) === 7) return 3; return 0; }; })(),
        wiki: (x, y, t) => { const ax = Math.abs(x); if (x === 0 && y >= -5 && y <= 6) return 1; if (ax >= 1 && ax <= 6 && (y === -6 + (ax > 3 ? 0 : 1) || y === 6)) return 1; if (ax === 7 && y >= -5 && y <= 5) return 1; if (ax >= 2 && ax <= 5 && y >= -4 && y <= 4 && (y + 4) % 2 === 0) { const line = (y + 4) / 2 + (x > 0 ? 5 : 0), reading = Math.floor(t * 3) % 10; return t && line === reading ? 2 : 3; } return 0; },
        agent: (x, y, t) => { const d = Math.abs(x) + Math.abs(y); if (d <= 2) return d === 2 ? 1 : (d === 0 ? 1 : 0); const r = Math.hypot(x, y), o = t * 2.2 - Math.PI / 4, ox = Math.round(Math.cos(o) * 5.5), oy = Math.round(Math.sin(o) * 5.5); if (x === ox && y === oy) return 2; if (Math.abs(r - 5.5) < .5) return 3; return 0; },
        evolve: (x, y, t) => { const f = u => 4.8 * Math.sin(u * .45 + t * 1.8 + .6); const lo = Math.min(f(x - .5), f(x + .5)) - .5, hi = Math.max(f(x - .5), f(x + .5)) + .5, front = Math.cos(x * .45 + t * 1.8 + .6) > 0; if (y >= lo && y <= hi) return front ? 1 : 3; if (-y >= lo && -y <= hi) return front ? 3 : 1; return 0; }
      };
      document.querySelectorAll(".vG canvas[data-emblem]").forEach(cv => {
        const scene = EMB[cv.dataset.emblem]; if (!scene) return;
        const onBlue = cv.dataset.on === "blue", col = onBlue ? ["#3b77cf", "#ffffff", GP.signal, "#8fb6ea"] : ["rgba(12,31,51,.12)", GP.blue, GP.signal, GP.cyan];
        const ctx = cv.getContext("2d"), N = 15, Rr = 7; let t = 0, last = 0, start = performance.now(), speed = 1, vis = false;
        const size = () => { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); };
        const draw = () => { const c = cv.width / N, rad = c * .34; ctx.clearRect(0, 0, cv.width, cv.height); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const lv = scene(i - Rr, j - Rr, t); ctx.fillStyle = col[lv]; ctx.beginPath(); ctx.arc((i + .5) * c, (j + .5) * c, lv ? rad : rad * .8, 0, 7); ctx.fill(); } };
        const loop = now => { if (!alive()) return; if (vis && now - last > 80) { t += (now - last) / 1000 * speed; last = now; draw(); } else if (!vis) last = now; requestAnimationFrame(loop); };
        const card = cv.closest(".card"); if (card) card.addEventListener("mouseenter", () => speed = 2); if (card) card.addEventListener("mouseleave", () => speed = 1);
        new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(cv);
        size(); t = still ? 0 : .001; draw(); addEventListener("resize", () => { if (alive()) { size(); draw(); } });
        if (!still) { last = performance.now(); requestAnimationFrame(loop); }
      });
    }
function systemMap() {
      const sys = document.getElementById("gsystem"); if (!sys) return; const NS = "http://www.w3.org/2000/svg";
      const narrow = matchMedia("(max-width: 900px)");
      const Rg = [{ id: "bench", x: 0, y: 0, w: 520, h: 68, name: "SurgKnowBench" }, { id: "gym", x: 0, y: 120, w: 520, h: 228, name: "SurgAgentGym", room: true }, { id: "video", x: 24, y: 200, w: 224, h: 124, name: "ToolBox", minor: true }, { id: "wiki", x: 272, y: 200, w: 224, h: 124, name: "SurgWiki" }, { id: "agent", x: 680, y: 144, w: 220, h: 96, name: "SurgAgent" }, { id: "evolve", x: 680, y: 320, w: 220, h: 84, name: "SurgAgentEvolve" }];
      const E = [{ d: "M680 176 H520", label: "actions", lx: 552, ly: 164 }, { d: "M520 212 H680", label: "observations", lx: 552, ly: 236 }, { d: "M260 120 V68", label: "" }, { d: "M260 348 V362 H680", label: "trajectories", lx: 290, ly: 388, live: true }, { d: "M790 320 V240", label: "next version", lx: 804, ly: 284 }];
      // Stack the same nodes on phones; route trajectories around the Agent.
      const narrowBoxes = {
        bench: { x: 32, y: 8, w: 312, h: 64 },
        gym: { x: 32, y: 128, w: 312, h: 264 },
        video: { x: 52, y: 192, w: 272, h: 72 },
        wiki: { x: 52, y: 288, w: 272, h: 72 },
        agent: { x: 72, y: 492, w: 272, h: 80 },
        evolve: { x: 72, y: 692, w: 272, h: 80 }
      };
      const narrowEdges = [
        { d: "M148 492 V392", lx: 136, ly: 448, anchor: "end" },
        { d: "M228 392 V492", lx: 240, ly: 448 },
        { d: "M188 128 V72" },
        { d: "M32 376 H8 V732 H72", lx: 32, ly: 582, anchor: "middle", rotate: -90 },
        { d: "M208 692 V572", lx: 220, ly: 636 }
      ];
      const packets = [], GAP = 10;
      const place = () => packets.forEach(p => { const pt = p.path.getPointAtLength((p.k % p.n) * GAP); p.c.setAttribute("cx", pt.x); p.c.setAttribute("cy", pt.y); });
      const render = () => {
        sys.setAttribute("viewBox", narrow.matches ? "0 0 360 784" : "0 0 900 404");
        const regions = Rg.map(r => narrow.matches ? { ...r, ...narrowBoxes[r.id] } : r);
        const edges = E.map((e, i) => narrow.matches ? { ...e, ...narrowEdges[i] } : e);
        let html = `<defs><pattern id="gpd" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.25" class="pd"/></pattern><pattern id="gpdm" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.25" class="pdm"/></pattern><pattern id="gpdh" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.5" class="pdh"/></pattern></defs>`;
        regions.forEach(r => { html += `<g class="reg${r.room ? " room" : ""}${r.minor ? " minor" : ""}" data-r="${r.id}"><rect class="base" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="6"/><rect class="tex" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="6"/><text class="rn" x="${r.x + 20}" y="${r.y + 36}">${r.name}</text></g>`; });
        edges.forEach((e, i) => { html += `<path id="gsx${i}" class="edge" d="${e.d}"/>` + (e.label ? `<text class="el" x="${e.lx}" y="${e.ly}" text-anchor="${e.anchor || "start"}"${e.rotate ? ` transform="rotate(${e.rotate} ${e.lx} ${e.ly})"` : ""}>${e.label}</text>` : ""); });
        sys.innerHTML = html + `<g id="gpk"></g>`;
        const pk = sys.querySelector("#gpk");
        packets.length = 0;
        edges.forEach((e, i) => { const path = sys.querySelector("#gsx" + i), Lp = path.getTotalLength(), n = Math.floor(Lp / GAP / 5) * 5; for (let k = 0; k < n; k += 5) { const c = document.createElementNS(NS, "circle"); c.setAttribute("r", "3.6"); c.setAttribute("class", "pk" + (e.live ? " live" : "")); pk.appendChild(c); packets.push({ c, path, n, k }); } });
        place();
      };
      render();
      narrow.addEventListener("change", render);
      let vis = false, last = 0; new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(sys);
      const step = now => { if (!alive()) return; if (vis && now - last > 140) { packets.forEach(p => p.k++); place(); last = now; } requestAnimationFrame(step); };
      if (!still) requestAnimationFrame(step);
      const hl = (id, on) => sys.querySelector(`.reg[data-r="${id}"]`)?.classList.toggle("hl", on);
      document.querySelectorAll(".vG .card[data-node]").forEach(card => { const id = card.dataset.node; card.addEventListener("mouseenter", () => hl(id, true)); card.addEventListener("mouseleave", () => hl(id, false)); });
    }
function bodymapHover() { const fig = document.querySelector(".vG .bodymap"); if (!fig) return;
      const set = k => { fig.classList.toggle("dim", !!k); fig.querySelectorAll(".bl").forEach(g => g.classList.toggle("on", g.dataset.k === k)); fig.querySelectorAll(".og[data-k]").forEach(g => g.classList.toggle("on", g.dataset.k === k)); };
      fig.querySelectorAll(".bl, .og[data-k]").forEach(el => { el.addEventListener("mouseenter", () => set(el.dataset.k)); el.addEventListener("mouseleave", () => set(null)); el.addEventListener("focus", () => set(el.dataset.k)); el.addEventListener("blur", () => set(null)); });
    }
function teamFilter() {
    document.querySelectorAll(".vG .filt button").forEach(b => b.onclick = () => { const k = b.dataset.aff; document.querySelectorAll(".vG .filt button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); document.querySelectorAll(".vG .credits li").forEach(li => li.classList.toggle("dim", !!k && !li.dataset.aff.split(" ").includes(k))); });
}
function reveal() {
    const els = document.querySelectorAll(".vG .land");
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) { els.forEach(e => e.classList.add("in")); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .12 });
    els.forEach(e => io.observe(e));
}
