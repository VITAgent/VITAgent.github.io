/* SurgWiki v2 page: the source switcher. One sample is shown at a time; no autoplay.
   Without JavaScript all four samples stay listed one after another. */
document.querySelectorAll(".wiki-sources").forEach(box => {
  const tabs = [...box.querySelectorAll('[role="tab"]')], samples = box.querySelector(".wiki-samples");
  const show = (tab, focus) => {
    tabs.forEach(t => { const on = t === tab; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; });
    samples.dataset.src = tab.dataset.src;
    if (focus) tab.focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => show(tab, true));
    tab.addEventListener("keydown", e => {
      const columns = getComputedStyle(tab.parentElement).gridTemplateColumns.split(" ").length;
      const rowStep = columns < tabs.length ? columns : 0;
      const step = { ArrowRight: 1, ArrowDown: rowStep, ArrowLeft: -1, ArrowUp: -rowStep }[e.key];
      const to = step ? tabs[(i + step + tabs.length) % tabs.length] : e.key === "Home" ? tabs[0] : e.key === "End" ? tabs[tabs.length - 1] : null;
      if (to) { e.preventDefault(); show(to, true); }
    });
  });
  box.classList.add("js");
  show(tabs.find(t => t.getAttribute("aria-selected") === "true") || tabs[0]);
});

document.querySelectorAll(".wiki-trace").forEach(trace => {
  const criteria = trace.querySelector(".wiki-criteria");
  const buttons = criteria.querySelectorAll("button");
  const fragments = trace.querySelectorAll("[data-query], [data-clause]");
  let timer;
  let visible = false;
  let activeIndex = 0;
  function highlight(term) {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.term === term));
    for (const fragment of fragments) {
      fragment.classList.toggle("matched", (fragment.dataset.query || fragment.dataset.clause) === term);
    }
  }
  function cycle() {
    clearInterval(timer);
    if (!visible) return;
    timer = setInterval(() => {
      activeIndex = (activeIndex + 1) % buttons.length;
      highlight(buttons[activeIndex].dataset.term);
    }, 3000);
  }
  buttons.forEach((button, index) => button.addEventListener("click", () => {
    activeIndex = index;
    highlight(button.dataset.term);
    cycle();
  }));
  criteria.hidden = false;
  highlight("1");
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const film = trace.querySelector(".retrieval-film");
    const routeObserver = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        for (const animation of film.querySelectorAll("animateMotion, set")) animation.beginElement();
      }
    }, { threshold: .6 });
    routeObserver.observe(film);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cycle();
    }, { threshold: .35 });
    observer.observe(trace.querySelector(".retrieval-leaf .wiki-text"));
  }
});
