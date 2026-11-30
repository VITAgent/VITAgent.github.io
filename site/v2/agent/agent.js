(() => {
  const replay = document.getElementById("agent-replay");
  if (!replay) return;

  const beats = [...replay.querySelectorAll("[data-beat]")];
  const jumps = [...replay.querySelectorAll("[data-jump]")];
  const linkedSteps = new Map();
  beats.forEach((beat, index) => { if (beat.id) linkedSteps.set(`#${beat.id}`, index); });
  const timeline = replay.querySelector(".run-index");
  const panel = replay.querySelector("#episode-view");
  const evidence = [...replay.querySelectorAll("[data-seen-at]")];
  const play = replay.querySelector("[data-play]");
  const back = replay.querySelector("[data-back]");
  const next = replay.querySelector("[data-next]");
  const status = replay.querySelector("[data-status]");
  const position = replay.querySelector("[data-position]");
  const mode = replay.querySelector("[data-playback-mode]");
  const description = replay.querySelector("[data-description]");
  const channel = replay.querySelector("[data-channel-label]");
  const gym = replay.querySelector("[data-gym-state]");
  const packet = replay.querySelector("[data-packet]");
  if (!beats.length || !timeline || !panel || jumps.length !== beats.length || !play || !back || !next || !status || !position || !mode || !description || !channel || !gym) return;

  const stepDuration = 8000;
  const transferDuration = 1600;
  replay.style.setProperty("--demo-duration", `${stepDuration}ms`);
  const routes = {
    incoming: "SurgAgentGym to the agent",
    outgoing: "Agent to SurgAgentGym",
    exchange: "The agent sends a request and SurgAgentGym returns an observation"
  };
  const last = beats.length - 1;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let wantsPlayback = !motion.matches;
  let inView = !("IntersectionObserver" in window);
  let current = 0;
  let timer = null;
  let transferTimer = null;
  let transferPending = false;

  function resetTransfer() {
    window.clearTimeout(transferTimer);
    transferTimer = null;
    delete replay.dataset.transfer;
    const beat = beats[current].dataset;
    const exchange = beat.direction === "exchange";
    replay.dataset.direction = exchange ? "incoming" : beat.direction;
    const exchangeLabel = beat.exchanges ? `${beat.exchanges} exchanges` : "Exchange";
    channel.textContent = exchange ? exchangeLabel : beat.channel;
  }

  function animateTransfer(direction, label, repeat = false) {
    replay.dataset.direction = direction;
    channel.textContent = label;
    replay.dataset.transfer = repeat ? "loop" : "once";
    for (const animation of packet?.getAnimations?.() ?? []) {
      animation.currentTime = 0;
    }
  }

  function animateExchanges(count, number = 1) {
    const suffix = count > 1 ? ` ${number}` : "";
    animateTransfer("outgoing", `Request${suffix}`);
    transferTimer = window.setTimeout(() => {
      animateTransfer("incoming", `Observation${suffix}`);
      transferTimer = number < count
        ? window.setTimeout(() => animateExchanges(count, number + 1), transferDuration)
        : null;
    }, transferDuration);
  }

  function syncPlayback() {
    const visible = inView && !document.hidden;
    const running = wantsPlayback && visible && current < last;
    if (running && timer === null) {
      timer = window.setInterval(() => show(current + 1), stepDuration);
    } else if (!running && timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
    status.setAttribute("aria-live", running ? "off" : "polite");
    replay.dataset.playing = String(running && !motion.matches);
    if (running) mode.textContent = ` · Autoplay · ${stepDuration / 1000} s per step`;
    else if (current === last) mode.textContent = " · Episode complete";
    else mode.textContent = wantsPlayback ? " · Ready" : " · Paused";
    if (!visible || motion.matches) {
      if (transferTimer !== null) transferPending = true;
      resetTransfer();
    } else if (transferPending) {
      transferPending = false;
      const beat = beats[current].dataset;
      if (beat.direction === "exchange") {
        animateExchanges(Number(beat.exchanges || 1));
      } else {
        animateTransfer(beat.direction, beat.channel, running);
      }
    }
    if (running) play.textContent = "Pause";
    else if (current === last) play.textContent = "Replay";
    else play.textContent = current === 0 ? "Play episode" : "Resume";
  }

  function pause() {
    wantsPlayback = false;
    transferPending = false;
    resetTransfer();
    syncPlayback();
  }

  function show(index) {
    current = index;
    const beat = beats[index];
    if (replay.hasAttribute("data-enhanced") && linkedSteps.has(location.hash) && linkedSteps.get(location.hash) !== index) {
      history.replaceState(null, "", "#agent-replay");
    }
    beats.forEach((item, i) => { item.hidden = i !== index; });
    evidence.forEach(item => { item.hidden = Number(item.dataset.seenAt) > index; });
    jumps.forEach((button, i) => {
      button.setAttribute("aria-selected", String(i === index));
      button.tabIndex = i === index ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", jumps[index].id);
    if (timeline.scrollWidth > timeline.clientWidth) {
      const strip = timeline.getBoundingClientRect();
      const active = jumps[index].getBoundingClientRect();
      if (active.left < strip.left) timeline.scrollLeft += active.left - strip.left;
      else if (active.right > strip.right) timeline.scrollLeft += active.right - strip.right;
    }
    resetTransfer();
    transferPending = true;
    gym.textContent = [beat.dataset.gymRequest, beat.dataset.gym].filter(Boolean).join(" ");
    position.textContent = `${index + 1} / ${beats.length}`;
    const route = beat.dataset.exchanges
      ? `${beat.dataset.exchanges} requests, each followed by an observation from SurgAgentGym`
      : routes[beat.dataset.direction];
    description.textContent = `. ${beat.dataset.label}. ${route}.`;
    back.disabled = index === 0;
    next.disabled = index === last;
    if (index === last) wantsPlayback = false;
    syncPlayback();
  }

  function select(index) {
    wantsPlayback = false;
    show(index);
  }

  const viewer = document.querySelector(".frame-viewer");
  if (viewer && typeof viewer.showModal === "function") {
    const photo = viewer.querySelector("img");
    const caption = viewer.querySelector("#frame-viewer-caption");
    document.querySelectorAll("[data-full-frame]").forEach(link => {
      link.addEventListener("click", event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        pause();
        photo.src = link.href;
        photo.alt = link.querySelector("img").alt;
        caption.textContent = link.getAttribute("aria-label").replace(/^Enlarge /, "");
        viewer.showModal();
      });
    });
  }

  function showLinkedStep() {
    const index = linkedSteps.get(location.hash);
    if (index === undefined) return;
    select(index);
    replay.scrollIntoView({ block: "start" });
  }

  document.querySelectorAll('a[href^="#"]').forEach(link => {
    const hash = link.getAttribute("href");
    if (!linkedSteps.has(hash)) return;
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.hash !== hash) history.pushState(null, "", hash);
      showLinkedStep();
      jumps[linkedSteps.get(hash)].focus({ preventScroll: true });
    });
  });
  window.addEventListener("hashchange", showLinkedStep);

  back.addEventListener("click", () => select(current - 1));
  next.addEventListener("click", () => select(current + 1));
  jumps.forEach((button, index) => {
    button.addEventListener("click", () => select(index));
    button.addEventListener("keydown", event => {
      let target;
      switch (event.key) {
        case "ArrowRight": target = (index + 1) % jumps.length; break;
        case "ArrowLeft": target = (index + last) % jumps.length; break;
        case "Home": target = 0; break;
        case "End": target = last; break;
        default: return;
      }
      event.preventDefault();
      select(target);
      jumps[target].focus({ preventScroll: true });
    });
  });
  timeline.addEventListener("focusin", () => { if (timer !== null) pause(); });
  play.addEventListener("click", () => {
    if (timer !== null) {
      pause();
      return;
    }
    wantsPlayback = true;
    resetTransfer();
    transferPending = true;
    if (current === last) show(0);
    else syncPlayback();
  });
  document.addEventListener("toggle", event => {
    if (event.target instanceof HTMLDetailsElement && event.target.open) pause();
  }, true);
  document.addEventListener("visibilitychange", () => syncPlayback());
  window.addEventListener("pagehide", pause);
  motion.addEventListener("change", () => { if (motion.matches) pause(); });

  panel.setAttribute("role", "tabpanel");
  panel.tabIndex = 0;
  show(0);
  replay.dataset.enhanced = "true";
  showLinkedStep();
  if ("IntersectionObserver" in window) {
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncPlayback();
    }, { rootMargin: "0px 0px -48px 0px" });
    visibility.observe(panel);
  }
})();
