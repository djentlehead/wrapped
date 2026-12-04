/*
 * Hand-drawn marks: a loose pen loop around something, and a slightly wobbly arrow.
 * Shapes come from a seed (the year), so they look hand-made but stay the same on every visit.
 */
window.sketch = (() => {
  const rng = (seed) => () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const line = d3.line().curve(d3.curveBasis);

  // a loop around a box that overshoots its start, like a quick pen circle
  function circle(cx, cy, rx, ry, seed) {
    const r = rng(seed * 7 + 1);
    const a0 = -Math.PI * (0.6 + r() * 0.25);
    const turn = Math.PI * 2 + 0.5 + r() * 0.35;
    const tilt = (r() - 0.5) * 0.08;
    const pts = [];
    for (let k = 0; k <= 30; k++) {
      const a = a0 + (turn * k) / 30;
      const grow = 1 + 0.08 * (k / 30);
      const j = 1 + (r() - 0.5) * 0.045;
      const px = Math.cos(a) * rx * grow * j, py = Math.sin(a) * ry * grow * j;
      pts.push([cx + px - py * tilt, cy + py + px * tilt]);
    }
    return line(pts);
  }

  // an arrow from (x1, y1) to (x2, y2), bowed sideways by `bend`; returns [shaft, head] path strings
  function arrow(x1, y1, x2, y2, seed, bend = 0.3) {
    const r = rng(seed * 13 + 5);
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    const pts = [];
    for (let k = 0; k <= 14; k++) {
      const t = k / 14, s = Math.sin(Math.PI * t);
      const off = s * L * bend + s * (r() - 0.5) * 2.2;
      pts.push([x1 + dx * t + nx * off, y1 + dy * t + ny * off]);
    }
    const [px, py] = pts[pts.length - 3];
    const ang = Math.atan2(y2 - py, x2 - px), hl = 9 + r() * 3;
    const h1 = [x2 - hl * Math.cos(ang - 0.48), y2 - hl * Math.sin(ang - 0.48)];
    const h2 = [x2 - hl * Math.cos(ang + 0.42), y2 - hl * Math.sin(ang + 0.42)];
    return [line(pts), `M${h1[0]},${h1[1]}L${x2},${y2}L${h2[0]},${h2[1]}`];
  }

  // an arrow along waypoints [[x, y], ...], with a little hand wobble; returns [shaft, head]
  function route(way, seed) {
    const r = rng(seed * 17 + 3);
    const pts = way.map(([x, y], i) => (i === 0 || i === way.length - 1 ? [x, y] : [x + (r() - 0.5) * 3, y + (r() - 0.5) * 3]));
    const curve = d3.line().curve(d3.curveCatmullRom.alpha(0.6));
    const [px, py] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1];
    const ang = Math.atan2(y2 - py, x2 - px), hl = 9 + r() * 3;
    const h1 = [x2 - hl * Math.cos(ang - 0.48), y2 - hl * Math.sin(ang - 0.48)];
    const h2 = [x2 - hl * Math.cos(ang + 0.42), y2 - hl * Math.sin(ang + 0.42)];
    return [curve(pts), `M${h1[0]},${h1[1]}L${x2},${y2}L${h2[0]},${h2[1]}`];
  }

  return { rng, circle, arrow, route };
})();
