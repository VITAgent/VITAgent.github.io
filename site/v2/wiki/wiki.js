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
