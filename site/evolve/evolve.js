/* Presentation only: illustrates accepted changes; does not run an agent. */
(() => {
  const map = document.querySelector('.loop-map');
  const button = document.querySelector('.loop-toggle');
  const version = document.querySelector('[data-version]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const phases = ['agent', 'gym', 'trajectories', 'evolver', 'gate', 'return'];
  let step = 0, revision = 0, timer = null, visible = false, wantsPlayback = !motion.matches;

  function render() {
    map.querySelectorAll('[data-loop-node]').forEach(node => node.classList.toggle('is-active', node.dataset.loopNode === phases[step]));
    version.textContent = `v${revision}`;
  }
  function sync() {
    const running = wantsPlayback && visible && !document.hidden;
    map.dataset.running = String(running);
    button.textContent = wantsPlayback ? 'Pause loop' : 'Play loop';
    button.setAttribute('aria-pressed', String(wantsPlayback));
    if (running && timer === null) {
      timer = setInterval(() => {
        step = (step + 1) % phases.length;
        if (step === 0) revision++;
        render();
      }, 1200);
    } else if (!running && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }
  button.hidden = false;
  button.addEventListener('click', () => { wantsPlayback = !wantsPlayback; sync(); });
  motion.addEventListener('change', () => { if (motion.matches) { wantsPlayback = false; sync(); } });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => { wantsPlayback = false; sync(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: .15 }).observe(map);
  } else { visible = true; }
  render();
  sync();
})();
