/*
 * A tiny stand-in for the dashboard runtime the charts were first written for.
 *   dash.loader(id, {fn})   turn a raw data file into rows
 *   dash.calc(id, {inputs, fn})   derive a table from other tables
 *   dash.draw(name, fn)     register a drawing for every element with data-draw="name"
 *   dash.draw(name)         redraw it
 *   dash.data(id)           {status, data}
 *   dash.ready(fn)          run once the data is in, before the first draw
 */
window.dash = (() => {
  const SOURCES = { tracks: 'data/tracks.json', artists: 'data/artists.json', world: 'data/world.json', meta: 'data/meta.json', colours: 'data/colours.json', notes: 'notes.json' };
  const OPTIONAL = new Set(['colours', 'notes']); // the page still works without these
  const loaders = {}, calcs = {}, draws = {}, readyFns = [], store = {};

  const run = (name) => {
    const fn = draws[name];
    if (!fn) return;
    document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
      try { fn(el); } catch (e) { console.error(`[${name}]`, e); el.textContent = 'This part didn’t load.'; }
    });
  };
  const runAll = () => Object.keys(draws).forEach(run);

  const api = {
    colors: d3.schemeTableau10,
    meta: {},
    notes: {},
    colours: {},
    years: [],
    loader(id, o) { loaders[id] = o.fn; },
    calc(id, o) { calcs[id] = o; },
    data(id) { return store[id] || { status: 'loading' }; },
    draw(name, fn) { if (fn) draws[name] = fn; else run(name); },
    ready(fn) { readyFns.push(fn); },

    async start() {
      Object.keys(SOURCES).forEach((id) => { store[id] = { status: 'loading' }; });
      runAll();
      try {
        await Promise.all(Object.entries(SOURCES).map(async ([id, url]) => {
          let json;
          try {
            const res = await fetch(url, { cache: 'no-cache' });
            if (!res.ok) throw new Error(`${url}: ${res.status}`);
            json = await res.json();
          } catch (e) {
            if (!OPTIONAL.has(id)) throw e;
            console.warn(`${url} didn’t load; carrying on without it`, e);
            json = {};
          }
          const data = loaders[id] ? loaders[id]({ answer: json }) : (json.rows || json);
          store[id] = { status: 'ok', data };
        }));
      } catch (e) {
        console.error(e);
        Object.keys(SOURCES).forEach((id) => { if (store[id].status !== 'ok') store[id] = { status: 'error' }; });
        runAll();
        return;
      }
      api.meta = store.meta.data;
      api.notes = store.notes.data || {};
      api.colours = store.colours.data || {};
      api.years = [...new Set(store.tracks.data.map((t) => t.year))].sort((a, b) => a - b);

      // calcs, each once its inputs exist
      const left = new Set(Object.keys(calcs));
      while (left.size) {
        let moved = false;
        for (const id of left) {
          const c = calcs[id];
          if (!c.inputs.every((i) => store[i] && store[i].status === 'ok')) continue;
          try { store[id] = { status: 'ok', data: c.fn(...c.inputs.map((i) => store[i].data)) }; }
          catch (e) { console.error(`[calc ${id}]`, e); store[id] = { status: 'error' }; }
          left.delete(id); moved = true;
        }
        if (!moved) { left.forEach((id) => { store[id] = { status: 'error' }; }); break; }
      }

      readyFns.forEach((fn) => fn());
      runAll();

      // redraw charts when the page width changes
      let w = window.innerWidth, t = null;
      window.addEventListener('resize', () => {
        if (window.innerWidth === w) return;
        w = window.innerWidth;
        clearTimeout(t); t = setTimeout(runAll, 150);
      });
    },
  };
  return api;
})();
