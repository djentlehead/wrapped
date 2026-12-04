/*
 * Small motion helpers. Everything plays once, when a chart first scrolls into view,
 * and nothing moves at all for visitors whose device asks for reduced motion.
 *
 *   ww.reveal(el, hide, play, replay)  hide() now, play() when el is first seen.
 *                                      replay=true: later redraws play() again (for year switches).
 *   ww.drawIn(el, paths)               lines trace themselves
 *   ww.fadeIn(el, nodes)               nodes fade in, one after another
 *   ww.rise(el, nodes)                 nodes fade in while sliding up a little
 *   ww.countUp(el, value, fmt)         a number counts up to its value
 */
window.ww = (() => {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pending = new Map();
  const done = new WeakSet();
  const io = !reduce && 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const plays = pending.get(e.target) || [];
      pending.delete(e.target);
      done.add(e.target);
      requestAnimationFrame(() => requestAnimationFrame(() => plays.forEach((p) => p())));
    }), { threshold: 0.2, rootMargin: '0px 0px -8% 0px' })
    : null;

  function reveal(el, hide, play, replay) {
    if (!io) { if (replay) play(); return; }
    if (done.has(el)) { if (replay) requestAnimationFrame(() => requestAnimationFrame(play)); return; }
    hide();
    if (!pending.has(el)) { io.observe(el); pending.set(el, []); }
    pending.get(el).push(play);
  }

  const ease = 'cubic-bezier(.25,.75,.2,1)';

  function drawIn(el, paths, { dur = 1400, stagger = 90, delay = 0 } = {}) {
    paths = [...paths];
    reveal(el, () => paths.forEach((p) => {
      const L = p.getTotalLength ? p.getTotalLength() : 0;
      p.style.transition = 'none';
      p.style.strokeDasharray = `${L} ${L}`;
      p.style.strokeDashoffset = L;
    }), () => paths.forEach((p, i) => {
      p.style.transition = `stroke-dashoffset ${dur}ms ${ease} ${delay + i * stagger}ms`;
      p.style.strokeDashoffset = 0;
    }));
  }

  function fadeIn(el, nodes, { dur = 500, stagger = 30, delay = 0 } = {}) {
    nodes = [...nodes];
    reveal(el, () => nodes.forEach((n) => { n.style.transition = 'none'; n.style.opacity = 0; }),
      () => nodes.forEach((n, i) => { n.style.transition = `opacity ${dur}ms ease ${delay + i * stagger}ms`; n.style.opacity = ''; }));
  }

  function rise(el, nodes, { dur = 650, stagger = 90, delay = 0 } = {}) {
    nodes = [...nodes];
    reveal(el, () => nodes.forEach((n) => { n.style.transition = 'none'; n.style.opacity = 0; n.style.transform = 'translateY(14px)'; }),
      () => nodes.forEach((n, i) => {
        n.style.transition = `opacity ${dur}ms ease ${delay + i * stagger}ms, transform ${dur}ms ${ease} ${delay + i * stagger}ms`;
        n.style.opacity = ''; n.style.transform = '';
      }));
  }

  function countUp(el, value, fmt = String) {
    el.textContent = fmt(value);
    if (typeof value !== 'number' || !isFinite(value)) return;
    reveal(el, () => { el.textContent = fmt(0); }, () => {
      const t0 = performance.now(), dur = 1100;
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        el.textContent = fmt(k < 1 ? Math.round(value * e) : value);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  return { reduce, reveal, drawIn, fadeIn, rise, countUp };
})();
