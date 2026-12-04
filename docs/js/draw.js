{
const FAMS = ['Metal & Hardcore', 'Hip hop & Rap', 'Rock & Alt', 'Classical', 'Pop', 'Electronic', 'R&B & Soul', 'Other', 'Unknown'];
const COVER = (y) => `img/covers_${y}.jpg`;
const PHOTOS = 'img/photos.jpg', P_COLS = 8;
const P_ROWS = () => dash.meta.photo_rows || 5;
let YEARS = [];
const FIRST = () => YEARS[0], LAST = () => YEARS[YEARS.length - 1];
const span = () => `${FIRST()} to ${LAST()}`;
const col = (i) => { const c = dash.colors || []; return c.length ? c[i % c.length] : 'gray'; };
const famColor = (f) => (f === 'Unknown' ? 'var(--chart-muted)' : col(FAMS.indexOf(f)));
const wh = (o) => Object.entries(o).map(([k, v]) => k + '=' + encodeURIComponent(String(v))).join('&');
const fmtN = d3.format(',');
const S = { year: null, a: null, b: null };
const pairKey = () => Math.min(S.a, S.b) + '-' + Math.max(S.a, S.b);

function ready(el, ids, table) {
  const ds = ids.map((i) => dash.data(i));
  const bad = ds.find((d) => d.status !== 'ok');
  if (bad) {
    el.classList.toggle('dash-skeleton', bad.status === 'loading');
    el.textContent = table ? '' : (bad.status === 'error' ? 'This part didn’t load.' : '—');
    return null;
  }
  el.classList.remove('dash-skeleton');
  return ds.map((d) => d.data);
}
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };

function avatar(name, photoIdx, small) {
  const a = mk('span', 'ww-av' + (small ? ' sm' : ''));
  const i = photoIdx.get(name);
  if (i != null) {
    a.style.backgroundImage = `url(${PHOTOS})`;
    a.style.backgroundSize = `${P_COLS * 100}% ${P_ROWS() * 100}%`;
    a.style.backgroundPosition = `${(i % P_COLS) / (P_COLS - 1) * 100}% ${Math.floor(i / P_COLS) / Math.max(1, P_ROWS() - 1) * 100}%`;
  } else {
    a.textContent = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  }
  a.setAttribute('aria-hidden', 'true');
  return a;
}
const photoMap = (artists) => new Map(artists.filter((a) => a.photo != null).map((a) => [a.artist, a.photo]));

function tipIn(el) { return d3.select(el).append('div').attr('class', 'ww-tip').style('display', 'none'); }
function showTip(tip, el, ev, text, W) {
  const [px, py] = d3.pointer(ev, el);
  tip.style('display', null).text(text);
  const tw = tip.node().offsetWidth;
  tip.style('left', Math.min((W || el.clientWidth) - tw - 4, Math.max(0, px + 12)) + 'px').style('top', Math.max(0, py - 36) + 'px');
}

/* ---------- single values ---------- */
const one = (name, id, field, fmt, where) => dash.draw(name, (el) => {
  const d = ready(el, [id]); if (!d) return;
  const want = (v) => (v === 'first' ? FIRST() : v === 'last' ? LAST() : v);
  const r = where ? d[0].find((q) => Object.entries(where).every(([k, v]) => q[k] === want(v))) : d[0][0];
  const v = r ? r[field] : null;
  if (v == null) el.textContent = '—'; else ww.countUp(el, v, fmt || String);
});
one('leadFam', 'headline', 'lead_family');
one('leadYears', 'headline', 'lead_family_years');
one('newLatest', 'headline', 'latest_new_artists');
one('kSongs', 'headline', 'unique_songs', fmtN);
one('kArtists', 'headline', 'unique_artists', fmtN);
one('kRepeat', 'headline', 'repeat_songs');
one('kLoyal', 'headline', 'loyal_artist');
one('kLoyalYears', 'headline', 'loyal_years');
one('tLenV', 'yearly', 'avg_length', null, { year: 'last' });
one('tLenF', 'yearly', 'avg_length', null, { year: 'first' });
one('tAgeV', 'yearly', 'median_song_age', null, { year: 'last' });
one('tNewV', 'yearly', 'new_artists', null, { year: 'last' });
one('tOldV', 'yearly', 'oldest_year', null, { year: 'last' });
one('tLongV', 'yearly', 'longest_length', null, { year: 'last' });
one('tGripV', 'yearly', 'top_artist_songs', null, { year: 'last' });
// "Song" by Artist for the latest year, linking to the song on Spotify
const songOf = (name, pre) => dash.draw(name, (el) => {
  const d = ready(el, ['yearly']); if (!d) return;
  const r = d[0].find((q) => q.year === LAST());
  if (!r || !r[pre + '_song']) { el.textContent = '—'; return; }
  const a = mk('a', 'ww-song-link', '“' + r[pre + '_song'] + '”');
  a.href = 'https://open.spotify.com/track/' + r[pre + '_id']; a.target = '_blank'; a.rel = 'noopener';
  el.replaceChildren(a, ' by ' + r[pre + '_artist']);
});
songOf('tOldS', 'oldest');
songOf('tLongS', 'longest');
dash.draw('tGripA', (el) => {
  const d = ready(el, ['yearly']); if (!d) return;
  const r = d[0].find((q) => q.year === LAST());
  el.textContent = r ? r.top_artist : '—';
});

/* ---------- eras ---------- */
dash.draw('eras', (el) => {
  const d = ready(el, ['eras', 'artists']); if (!d) return;
  const pm = photoMap(d[1]);
  el.replaceChildren(...d[0].map((e) => {
    const card = mk('article', 'ww-card ww-era');
    card.style.setProperty('--era-c', famColor(e.family));
    const y = mk('div', 'ww-era-y', e.years);
    Object.assign(y.dataset, { source: 'eras', field: 'years', where: wh({ era: e.era }) });
    const en = ((dash.notes || {}).eras || {})[String(e.from)] || {};
    const t = mk('div', 'ww-era-t', en.title || e.family);
    Object.assign(t.dataset, { source: 'eras', field: 'family', where: wh({ era: e.era }) });
    const share = mk('p');
    const sv = mk('b', null, e.family_share + '%');
    Object.assign(sv.dataset, { source: 'eras', field: 'family_share', where: wh({ era: e.era }) });
    share.append(sv, ` of ${e.songs} songs`);
    const arts = mk('div', 'ww-era-a');
    [e.artist_1, e.artist_2, e.artist_3].filter(Boolean).forEach((a, i) => {
      const w = mk('span'); w.style.display = 'inline-flex'; w.style.alignItems = 'center'; w.style.gap = '6px';
      const n = mk('span', null, a);
      Object.assign(n.dataset, { source: 'eras', field: 'artist_' + (i + 1), where: wh({ era: e.era }) });
      w.append(avatar(a, pm), n); arts.append(w);
    });
    const song = mk('p');
    const sn = mk('b', null, e.top_song);
    Object.assign(sn.dataset, { source: 'eras', field: 'top_song', where: wh({ era: e.era }) });
    song.append('Defining song: ', sn, ' · ' + e.top_song_artist);
    const fam = en.title ? mk('div', 'ww-era-f', e.family) : null;
    const note = en.note ? mk('p', 'ww-voice', en.note) : null;
    if (note) note.classList.toggle('ww-ph', /^\[.*\]$/.test(en.note.trim()));
    if (en.title) t.classList.toggle('ww-ph', /^\[.*\]$/.test(en.title.trim()));
    card.append(...[y, t, fam, note, share, arts, song].filter(Boolean));
    return card;
  }));
  ww.rise(el, el.children);
});

/* ---------- genre flow ---------- */
dash.draw('famChart', (el) => {
  const d = ready(el, ['familyShare']); if (!d) return;
  const rows = d[0];
  const years = [...new Set(rows.map((r) => r.year))].sort((a, b) => a - b);
  // a note's "year" can be one year or a list, e.g. [2021, 2022]; it gets an arrow to each
  const marks = (((dash.notes || {}).chart_notes || {}).genres || [])
    .map((n) => n && n.text && { text: n.text, yrs: [].concat(n.year).map(Number).filter((v) => years.includes(v)) })
    .filter((n) => n && n.yrs.length);
  const W = el.clientWidth || 600;
  const x = d3.scaleBand(years, [40, W - 4]).padding(W < 520 ? 0.3 : 0.42);
  const bw = x.bandwidth();
  // measure each note, then place it above the chart; if it would collide with a note already
  // there, it goes underneath instead (a second row under that if needed)
  const probe = d3.select(el).append('svg').attr('width', W).attr('height', 0).style('position', 'absolute').style('visibility', 'hidden');
  const lanes = { top: [], under1: [], under2: [] };
  for (const n of marks) {
    const cxs = n.yrs.map((v) => x(v) + bw / 2);
    const t = probe.append('text').attr('class', 'ww-hand').text(n.text);
    n.w = t.node().getComputedTextLength() || n.text.length * 8;
    n.cxs = cxs;
    const mid = d3.mean(cxs);
    n.tx = Math.max(n.w / 2 + 4, Math.min(W - n.w / 2 - 4, cxs.length > 1 ? mid : mid - 20));
    const free = (lane) => lanes[lane].every((o) => n.tx + n.w / 2 + 12 < o.tx - o.w / 2 || n.tx - n.w / 2 - 12 > o.tx + o.w / 2);
    n.lane = ['top', 'under1', 'under2'].find(free) || 'under2';
    lanes[n.lane].push(n);
  }
  probe.remove();
  const under = lanes.under2.length ? 2 : lanes.under1.length ? 1 : 0;
  const below = under ? 44 + under * 24 + 8 : 26; // room under the axis for the year labels and notes
  const H = 380 + (lanes.top.length ? 44 : 0) + (below - 26);
  const m = { t: lanes.top.length ? 52 : 8, r: 4, b: below, l: 40 };
  const y = d3.scaleLinear([0, 100], [H - m.b, m.t]);
  const pos = {};
  for (const yr of years) {
    let acc = 0; pos[yr] = {};
    for (const f of FAMS) {
      const r = rows.find((q) => q.year === yr && q.family === f);
      if (!r) continue;
      pos[yr][f] = { y0: acc, y1: acc + r.share, r }; acc += r.share;
    }
  }
  el.replaceChildren();
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', 'Stacked columns joined by ribbons, showing each year’s top 100 split by genre family, ' + span());
  svg.append('g').attr('transform', `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat((v) => v + '%').tickSize(-(W - m.l - m.r)))
    .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'var(--chart-grid)'); });
  svg.append('g').attr('transform', `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).tickSize(0).tickPadding(8).tickFormat((v) => (W < 420 ? "'" + String(v).slice(2) : v)))
    .call((g) => g.select('.domain').remove());
  for (let i = 0; i < years.length - 1; i++) {
    const a = years[i], b = years[i + 1], x1 = x(a) + bw, x2 = x(b), mx = (x1 + x2) / 2;
    for (const f of FAMS) {
      const p = pos[a][f], q = pos[b][f];
      if (!p || !q) continue;
      svg.append('path').attr('d', `M${x1},${y(p.y1)} C${mx},${y(p.y1)} ${mx},${y(q.y1)} ${x2},${y(q.y1)} L${x2},${y(q.y0)} C${mx},${y(q.y0)} ${mx},${y(p.y0)} ${x1},${y(p.y0)} Z`)
        .style('fill', famColor(f)).style('opacity', 0.28);
    }
  }
  const tip = tipIn(el);
  for (const yr of years) for (const f of FAMS) {
    const p = pos[yr][f]; if (!p) continue;
    const h = Math.max(0, y(p.y0) - y(p.y1) - 1);
    svg.append('rect').attr('x', x(yr)).attr('width', bw).attr('y', y(p.y1)).attr('height', h).style('fill', famColor(f))
      .on('pointermove', (ev) => showTip(tip, el, ev, `${yr} · ${f}: ${p.r.songs} songs (${p.r.share}%)`, W))
      .on('pointerleave', () => tip.style('display', 'none'));
    if (h > 18 && bw > 30) {
      svg.append('text').attr('x', x(yr) + bw / 2).attr('y', y(p.y1) + h / 2 + 4).attr('text-anchor', 'middle')
        .style('fill', '#fff').style('font-size', '11px').style('pointer-events', 'none').text(Math.round(p.r.share) + '%');
    }
  }
  const node = svg.node();
  ww.reveal(el, () => { node.style.transition = 'none'; node.style.clipPath = 'inset(0 100% 0 0)'; },
    () => { node.style.transition = 'clip-path 1.6s cubic-bezier(.3,.7,.2,1)'; node.style.clipPath = 'inset(0 0 0 0)'; });
  // hand-placed notes from notes.json: above the chart with arrows down to the columns, or
  // underneath with arrows up to the year labels
  const ink = [];
  const axisY = H - m.b;
  marks.forEach((n, i) => {
    const row = n.lane === 'top' ? 0 : n.lane === 'under1' ? 1 : 2;
    const ty = row === 0 ? 18 : axisY + 44 + row * 24;
    const t = svg.append('text').attr('class', 'ww-hand').attr('x', n.tx).attr('y', ty).attr('text-anchor', 'middle').text(n.text);
    t.classed('ww-ph-svg', /^\[.*\]$/.test(n.text.trim()));
    n.cxs.forEach((cx, k) => {
      // start each arrow from the part of the note nearest its column
      const sx = n.tx + Math.max(-n.w / 2 + 10, Math.min(n.w / 2 - 10, (cx - n.tx) * 0.6 + (n.cxs.length > 1 ? 0 : 14)));
      const [x1, y1, y2] = row === 0 ? [sx, 26, m.t - 4] : [sx, ty - 16, axisY + 24];
      const [shaft, head] = sketch.arrow(x1, y1, cx, y2, n.yrs[0] + i * 7 + k, row === 0 ? 0.25 : -0.2);
      ink.push(svg.append('path').attr('class', 'ww-ink').attr('d', shaft).node(), svg.append('path').attr('class', 'ww-ink').attr('d', head).node());
    });
  });
  ww.drawIn(el, ink, { delay: 1300, dur: 700 });
});

dash.draw('famLegend', (el) => {
  const d = ready(el, ['familyShare']); if (!d) return;
  const present = new Set(d[0].map((r) => r.family));
  el.replaceChildren(...FAMS.filter((f) => present.has(f)).map((f) => {
    const s = mk('span'); const sw = mk('i', 'ww-sw'); sw.style.background = famColor(f);
    s.append(sw, f); return s;
  }));
});

/* ---------- trend sparklines ---------- */
function spark(el, field, fmt) {
  const d = ready(el, ['yearly']); if (!d) return;
  const rows = d[0].filter((r) => r[field] != null);
  if (!rows.length) { el.replaceChildren(); return; }
  const W = el.clientWidth || 220, H = el.clientHeight || 96, m = { t: 16, r: 22, b: 16, l: 22 };
  const x = d3.scalePoint(rows.map((r) => r.year), [m.l, W - m.r]);
  const ext = d3.extent(rows, (r) => r[field]); const pad = (ext[1] - ext[0]) * 0.1 || 1;
  const y = d3.scaleLinear([ext[0] - pad, ext[1] + pad], [H - m.b, m.t]);
  el.replaceChildren();
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Trend from ' + span());
  svg.append('path').attr('d', d3.line((r) => x(r.year), (r) => y(r[field]))(rows)).style('fill', 'none').style('stroke', col(0)).style('stroke-width', 2);
  const tip = tipIn(el);
  svg.selectAll('circle').data(rows).join('circle').attr('cx', (r) => x(r.year)).attr('cy', (r) => y(r[field])).attr('r', 3.5).style('fill', col(0))
    .on('pointermove', (ev, r) => showTip(tip, el, ev, `${r.year}: ${fmt(r[field], r)}`, W)).on('pointerleave', () => tip.style('display', 'none'));
  ww.drawIn(el, svg.selectAll('path').nodes(), { dur: 1200 });
  ww.fadeIn(el, svg.selectAll('circle').nodes(), { delay: 300, stagger: 90 });
  const f = rows[0], l = rows[rows.length - 1];
  svg.append('text').attr('x', x(f.year)).attr('y', H - 2).attr('text-anchor', 'middle').text("'" + String(f.year).slice(2));
  svg.append('text').attr('x', x(l.year)).attr('y', H - 2).attr('text-anchor', 'middle').text("'" + String(l.year).slice(2));
}
const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
dash.draw('sparkLen', (el) => spark(el, 'avg_seconds', mmss));
dash.draw('sparkAge', (el) => spark(el, 'median_song_age', (v) => v + ' yr'));
dash.draw('sparkNew', (el) => spark(el, 'new_artists', (v) => v + ' new'));
dash.draw('sparkOld', (el) => spark(el, 'oldest_year', (v, r) => `${r.oldest_song}, ${v}`));
dash.draw('sparkLong', (el) => spark(el, 'longest_seconds', (v, r) => `${r.longest_song}, ${mmss(v)}`));
dash.draw('sparkGrip', (el) => spark(el, 'top_artist_songs', (v, r) => `${r.top_artist}, ${v} songs`));

/* ---------- artist rank lines ---------- */
dash.draw('bump', (el) => {
  const d = ready(el, ['artistRanks']); if (!d) return;
  const rows = d[0];
  const artists = [...new Set(rows.map((r) => r.artist))].sort((a, b) => rows.find((r) => r.artist === a).order - rows.find((r) => r.artist === b).order);
  const W = el.clientWidth || 600, H = 380, MAX = 15;
  const m = { t: 12, r: W < 520 ? 96 : 150, b: 26, l: 34 };
  const x = d3.scalePoint(YEARS, [m.l, W - m.r]).padding(0.2);
  const y = d3.scaleLinear([1, MAX], [m.t, H - m.b]);
  el.replaceChildren();
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', 'Rank of the top 10 artists in each year, ' + span());
  svg.append('g').attr('transform', `translate(${m.l},0)`)
    .call(d3.axisLeft(y).tickValues([1, 5, 10, 15]).tickFormat((v) => '#' + v).tickSize(-(W - m.l - m.r)))
    .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'var(--chart-grid)'); });
  svg.append('g').attr('transform', `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).tickSize(0).tickPadding(8).tickFormat((v) => (W < 420 ? "'" + String(v).slice(2) : v)))
    .call((g) => g.select('.domain').remove());
  const tip = tipIn(el);
  const groups = [];
  const labels = [];
  artists.forEach((a, i) => {
    const pts = YEARS.map((yr) => rows.find((r) => r.artist === a && r.year === yr)).filter(Boolean);
    const g = svg.append('g').style('transition', 'opacity .15s');
    groups.push(g);
    const segs = [];
    let cur = [];
    for (const p of pts) { if (p.rank && p.rank <= MAX) cur.push(p); else { if (cur.length) segs.push(cur); cur = []; } }
    if (cur.length) segs.push(cur);
    for (const s of segs) {
      g.append('path').attr('d', d3.line((p) => x(p.year), (p) => y(p.rank))(s)).style('fill', 'none').style('stroke', col(i)).style('stroke-width', 3).style('stroke-linejoin', 'round');
    }
    const shown = pts.filter((p) => p.rank && p.rank <= MAX);
    g.selectAll('circle').data(shown).join('circle').attr('cx', (p) => x(p.year)).attr('cy', (p) => y(p.rank)).attr('r', 4.5)
      .style('fill', col(i)).style('stroke', 'var(--color-bg)').style('stroke-width', 1.5);
    const hist = pts.map((p) => `${String(p.year).slice(2)}: ${p.rank && p.rank <= 40 ? '#' + p.rank : '–'}`).join('  ');
    g.on('pointerenter', () => groups.forEach((o) => o.style('opacity', o === g ? 1 : 0.15)))
      .on('pointermove', (ev) => showTip(tip, el, ev, `${a} · ${hist}`, W))
      .on('pointerleave', () => { groups.forEach((o) => o.style('opacity', 1)); tip.style('display', 'none'); });
    const last = shown[shown.length - 1];
    if (last) labels.push({ a, i, x: x(last.year), y: y(last.rank), g });
  });
  // end labels only for lines still on the chart in the last year, nudged apart; every artist is in the key below
  const lastX = x(YEARS[YEARS.length - 1]);
  const ends = labels.filter((l) => l.x === lastX).sort((p, q) => p.y - q.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 14) ends[k].y = ends[k - 1].y + 14;
  const maxLen = W < 520 ? 12 : 20;
  for (const l of ends) {
    l.g.append('text').attr('x', l.x + 9).attr('y', l.y + 4).style('fill', col(l.i)).style('font-weight', 600)
      .text(l.a.length > maxLen ? l.a.slice(0, maxLen - 1) + '…' : l.a);
  }
  ww.drawIn(el, groups.flatMap((g) => g.selectAll('path').nodes()), { dur: 1500, stagger: 120 });
  ww.fadeIn(el, groups.flatMap((g) => g.selectAll('circle, text').nodes()), { delay: 900, stagger: 12 });
  const key = mk('div', 'ww-legend');
  artists.forEach((a, i) => {
    const s = mk('span'); const sw = mk('i', 'ww-sw'); sw.style.background = col(i); s.append(sw, a);
    s.style.cursor = 'default';
    s.addEventListener('pointerenter', () => groups.forEach((o, j) => o.style('opacity', j === i ? 1 : 0.15)));
    s.addEventListener('pointerleave', () => groups.forEach((o) => o.style('opacity', 1)));
    key.append(s);
  });
  el.append(key);
});

/* ---------- artist heat grid ---------- */
dash.draw('heatRows', (el) => {
  const d = ready(el, ['artistStats', 'artists'], true); if (!d) return;
  const rows = d[0], pm = photoMap(d[1]);
  const maxP = d3.max(rows, (r) => d3.max(YEARS, (yr) => r['p' + yr] || 0)) || 1;
  el.replaceChildren(...rows.map((r) => {
    const tr = mk('tr');
    const a = mk('td', 'a'); a.append(avatar(r.artist, pm, true), r.artist); tr.append(a);
    for (const yr of YEARS) {
      const n = r['s' + yr] || 0;
      const c = mk('td', 'c', n ? n : '');
      if (n) {
        c.style.background = `color-mix(in srgb, ${col(0)} ${Math.round(12 + 58 * (r['p' + yr] / maxP))}%, transparent)`;
        c.title = `${yr}: ${n} songs, ${r['p' + yr]} points`;
      }
      tr.append(c);
    }
    tr.append(mk('td', 'num', r.years), mk('td', 'num', r.streak));
    return tr;
  }));
});

/* ---------- compare two years ---------- */
const pairRow = (rows) => rows.find((r) => r.pair === pairKey());
const cmpVal = (name, field, fmt) => dash.draw(name, (el) => {
  const d = ready(el, ['pairs']); if (!d) return;
  el.dataset.where = wh({ pair: pairKey() });
  const r = S.a === S.b ? null : pairRow(d[0]);
  el.textContent = r ? (fmt ? fmt(r[field]) : String(r[field])) : '—';
});
cmpVal('cmpArtists', 'shared_artists');
cmpVal('cmpSongs', 'shared_songs');
cmpVal('cmpOverlap', 'family_overlap');

dash.draw('cmpKey', (el) => {
  const lo = Math.min(S.a, S.b), hi = Math.max(S.a, S.b);
  const k = (c, t) => { const s = mk('span'); const sw = mk('i', 'ww-sw'); sw.style.background = c; sw.style.borderRadius = '50%'; s.append(sw, t); return s; };
  el.replaceChildren(k(col(0), String(lo)), k(col(1), String(hi)));
});

dash.draw('cmpDumb', (el) => {
  const d = ready(el, ['pairFamilies']); if (!d) return;
  if (S.a === S.b) { el.textContent = 'Pick two different years.'; return; }
  const rows = d[0].filter((r) => r.pair === pairKey()).sort((p, q) => Math.max(q.a_share, q.b_share) - Math.max(p.a_share, p.b_share));
  const max = d3.max(rows, (r) => Math.max(r.a_share, r.b_share)) || 1;
  const moves = [], now = new Map();
  el.replaceChildren(...rows.map((r) => {
    const row = mk('div', 'ww-db');
    const tr = mk('div', 'tr');
    const pa = 100 * r.a_share / max, pb = 100 * r.b_share / max;
    const was = (el._prev && el._prev.get(r.family)) || [0, 0];
    const ln = mk('span', 'ln'); ln.style.left = Math.min(...was) + '%'; ln.style.width = Math.abs(was[1] - was[0]) + '%';
    const A = mk('span', 'pt'); A.style.left = was[0] + '%'; A.style.background = col(0);
    const B = mk('span', 'pt'); B.style.left = was[1] + '%'; B.style.background = col(1);
    moves.push(() => { ln.style.left = Math.min(pa, pb) + '%'; ln.style.width = Math.abs(pb - pa) + '%'; A.style.left = pa + '%'; B.style.left = pb + '%'; });
    now.set(r.family, [pa, pb]);
    tr.append(ln, A, B);
    const v = mk('span', 'num');
    const va = mk('span', null, Math.round(r.a_share) + '%'), vb = mk('span', null, Math.round(r.b_share) + '%');
    Object.assign(va.dataset, { source: 'pairFamilies', field: 'a_share', where: wh({ pair: r.pair, family: r.family }) });
    Object.assign(vb.dataset, { source: 'pairFamilies', field: 'b_share', where: wh({ pair: r.pair, family: r.family }) });
    v.append(va, ' → ', vb);
    row.append(mk('span', 'l', r.family), tr, v);
    return row;
  }));
  el._prev = now;
  ww.reveal(el, () => {}, () => moves.forEach((f) => f()), true);
});

dash.draw('cmpChips', (el) => {
  const d = ready(el, ['pairs']); if (!d) return;
  const r = S.a === S.b ? null : pairRow(d[0]);
  if (!r) { el.textContent = 'Pick two different years.'; return; }
  const names = r.shared_artist_names ? r.shared_artist_names.split(' · ') : [];
  if (!names.length) { el.textContent = 'No artist made both lists.'; return; }
  el.replaceChildren(...names.slice(0, 30).map((n) => mk('span', 'ww-chip', n)), ...(names.length > 30 ? [mk('span', 'ww-chip', `+${names.length - 30} more`)] : []));
});

/* ---------- world map + countries ---------- */
let regionName = (c) => c;
try { const dn = new Intl.DisplayNames(['en'], { type: 'region' }); regionName = (c) => { try { return c === 'Unknown' ? 'Unknown' : c === 'XW' ? 'Worldwide' : dn.of(c); } catch (e) { return c; } }; } catch (e) {}

dash.draw('map', (el) => {
  const d = ready(el, ['world', 'countries']); if (!d) return;
  // Natural Earth projection done by hand (outlines are pre-split at the antimeridian), fitted to the box
  const ne = (lon, lat) => {
    const l = lon * Math.PI / 180, p = lat * Math.PI / 180, p2 = p * p, p4 = p2 * p2;
    return [l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))),
      p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))];
  };
  let feats = [];
  try {
    feats = d[0].map((r) => {
      const g = typeof r.shape === 'string' ? JSON.parse(r.shape) : r.shape;
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      // a ring that crosses the 180° line (Russia, Fiji) is pinned to the east edge so it doesn't streak across
      const fix = (ring) => (d3.max(ring, (c) => c[0]) - d3.min(ring, (c) => c[0]) > 180 ? ring.map((c) => [c[0] < 0 ? 180 : c[0], c[1]]) : ring);
      return { iso2: r.iso2, name: r.name, rings: polys.flat().map((ring) => fix(ring).map((c) => ne(c[0], c[1]))) };
    });
  } catch (e) { feats = []; }
  if (!feats.length) { el.textContent = 'The map didn’t load.'; return; }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const f of feats) for (const ring of f.rings) for (const [px, py] of ring) {
    if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
  }
  const count = new Map(d[1].map((r) => [r.country, r]));
  const max = d3.max(d[1].filter((r) => r.country !== 'Unknown'), (r) => r.songs) || 1;
  const W = el.clientWidth || 500;
  const k = W / (x1 - x0), H = Math.round((y1 - y0) * k);
  el.style.minHeight = H + 'px';
  const pathOf = (f) => f.rings.map((ring) => 'M' + ring.map(([px, py]) => ((px - x0) * k).toFixed(1) + ',' + ((y1 - py) * k).toFixed(1)).join('L') + 'Z').join('');
  el.replaceChildren();
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'World map shaded by number of songs from each country');
  const tip = tipIn(el);
  svg.selectAll('path').data(feats).join('path').attr('d', pathOf).style('fill-rule', 'evenodd')
    .style('fill', (f) => {
      const r = count.get(f.iso2);
      return r ? `color-mix(in srgb, ${col(0)} ${Math.round(25 + 75 * Math.sqrt(r.songs / max))}%, var(--color-bg))` : 'var(--land)';
    })
    .style('stroke', 'var(--color-bg)').style('stroke-width', 0.5)
    .on('pointermove', (ev, f) => { const r = count.get(f.iso2); showTip(tip, el, ev, `${f.name}: ${r ? r.songs + ' songs' : 'none'}`, W); })
    .on('pointerleave', () => tip.style('display', 'none'));
  const lit = svg.selectAll('path').filter((f) => count.has(f.iso2)).nodes()
    .sort((a, b) => count.get(d3.select(b).datum().iso2).songs - count.get(d3.select(a).datum().iso2).songs);
  ww.fadeIn(el, lit, { dur: 700, stagger: 70 });
});

const bars = (el, items, color) => {
  const max = d3.max(items, (i) => i.v) || 1;
  el.replaceChildren(...items.map((i) => {
    const row = mk('div', 'ww-bar');
    const l = mk('span', 'l', i.label); l.title = i.label;
    const t = mk('span', 't'); const f = mk('span', 'f');
    f.style.width = ((el._prev && el._prev.get(i.label)) || 0) + '%'; f.dataset.w = 100 * i.v / max; f.style.background = i.color || color; t.append(f);
    const v = mk('span', 'num', i.text); Object.assign(v.dataset, i.mark);
    row.append(l, t, v); return row;
  }));
  const fills = [...el.querySelectorAll('.f')];
  el._prev = new Map(items.map((i) => [i.label, 100 * i.v / max]));
  ww.reveal(el, () => {}, () => fills.forEach((f, k) => { f.style.transitionDelay = (k * 35) + 'ms'; f.style.width = f.dataset.w + '%'; }), true);
};

dash.draw('countryBars', (el) => {
  const d = ready(el, ['countries']); if (!d) return;
  bars(el, d[0].slice(0, 10).map((r) => ({
    label: regionName(r.country), v: r.share, text: r.share + '%',
    color: r.country === 'Unknown' ? 'var(--chart-muted)' : col(0),
    mark: { source: 'countries', field: 'share', where: wh({ country: r.country }) },
  })), col(0));
});

/* ---------- year table, repeats ---------- */
dash.draw('yearRows', (el) => {
  const d = ready(el, ['yearly'], true); if (!d) return;
  const td = (txt, cls, sub) => { const c = mk('td', cls, txt == null ? '—' : txt); if (sub) c.append(mk('span', 'ww-subl', sub)); return c; };
  el.replaceChildren(...d[0].map((r) => {
    const tr = mk('tr');
    tr.append(td(r.year), td(r.top_song, '', r.top_song_artist), td(r.top_artist, '', r.top_artist_songs + ' songs'),
      td(r.new_artists, 'num'), td(r.songs_kept, 'num'), td(r.new_genres, 'num'),
      td(r.median_song_age == null ? null : r.median_song_age + ' yr', 'num'), td(r.avg_length, 'num'));
    return tr;
  }));
});

dash.draw('repeatRows', (el) => {
  const d = ready(el, ['repeats'], true); if (!d) return;
  el.replaceChildren(...d[0].slice(0, 12).map((r) => {
    const tr = mk('tr');
    tr.dataset.key = encodeURIComponent(r.song) + ',' + encodeURIComponent(r.artists);
    const s = mk('td', null, r.song); s.append(mk('span', 'ww-subl', r.artists));
    tr.append(s, mk('td', null, r.years), mk('td', 'num', r.best_rank));
    return tr;
  }));
});

/* ---------- year in detail ---------- */
dash.draw('yearLabel', (el) => {
  el.textContent = String(S.year);
  const c = (dash.colours || {})[S.year];
  const sec = document.getElementById('year');
  if (sec && c) sec.style.setProperty('--year-c', c.hex);
});

dash.draw('mosaic', (el) => {
  const d = ready(el, ['tracks']); if (!d) return;
  const byRank = new Map(d[0].filter((t) => t.year === S.year).map((t) => [t.rank, t]));
  const sprite = COVER(S.year);
  const box = mk('div', 'ww-mosaic' + (ww.reduce ? '' : ' veiled'));
  box.setAttribute('role', 'list');
  box.setAttribute('aria-label', `Album covers of the ${S.year} top 100`);
  const card = mk('div', 'ww-cover-card'); card.hidden = true; card.setAttribute('aria-hidden', 'true');
  el.replaceChildren(box, card);
  for (let i = 0; i < 100; i++) {
    const t = byRank.get(i + 1);
    const c = mk(t ? 'a' : 'span', 'ww-tile');
    c.style.backgroundImage = `url(${sprite})`;
    c.style.backgroundPosition = tilePos(i);
    c.style.setProperty('--d', ((i % 10) + Math.floor(i / 10)) * 24 + 'ms');
    if (t) {
      c.href = `https://open.spotify.com/track/${t.track_id}`;
      c.target = '_blank'; c.rel = 'noopener';
      c.setAttribute('role', 'listitem');
      c.setAttribute('aria-label', `#${t.rank} ${t.song} by ${t.artists}. Opens in Spotify`);
      const show = () => coverCard(card, el, c, t, i, sprite);
      const hide = () => { card.hidden = true; };
      c.addEventListener('pointerenter', show); c.addEventListener('focus', show);
      c.addEventListener('pointerleave', hide); c.addEventListener('blur', hide);
    }
    box.append(c);
  }
  ww.reveal(el, () => box.classList.add('veiled'), () => { box.classList.remove('veiled'); box.classList.add('ripple'); }, true);
});
const tilePos = (i) => `${(i % 10) / 9 * 100}% ${Math.floor(i / 10) / 9 * 100}%`;

function coverCard(card, host, tile, t, i, sprite) {
  const art = mk('div', 'art');
  art.style.backgroundImage = `url(${sprite})`;
  art.style.backgroundPosition = tilePos(i);
  if (t.image) {
    const img = new Image();
    img.alt = ''; img.decoding = 'async';
    img.onload = () => img.classList.add('in');
    img.src = t.image;
    art.append(img);
  }
  const body = mk('div', 'body');
  body.append(
    mk('div', 'rk', `#${t.rank} of ${t.year}`),
    mk('div', 's', t.song),
    mk('div', 'a', t.artists),
    mk('div', 'm', [t.album, t.release_year].filter(Boolean).join(' · ')),
    mk('div', 'm', [t.genre, t.family !== 'Unknown' ? t.family : null].filter(Boolean).join(' · ')),
    mk('div', 'go', 'Click to open in Spotify ↗'),
  );
  card.replaceChildren(art, body);
  card.hidden = false;
  // beside the cover, on whichever side has room
  const hr = host.getBoundingClientRect(), tr = tile.getBoundingClientRect();
  const cw = card.offsetWidth, ch = card.offsetHeight, vw = document.documentElement.clientWidth;
  let x = tr.right + 14;
  if (x + cw > vw - 8) x = tr.left - cw - 14;
  if (x < 8) x = Math.min(vw - cw - 8, Math.max(8, tr.left + tr.width / 2 - cw / 2));
  let y = tr.top + tr.height / 2 - ch / 2;
  if (x === tr.right + 14 || x === tr.left - cw - 14) y = Math.max(8, Math.min(y, window.innerHeight - ch - 8));
  else y = tr.bottom + 10;
  card.style.left = (x - hr.left) + 'px';
  card.style.top = (y - hr.top) + 'px';
}

dash.draw('yearSongs', (el) => {
  const d = ready(el, ['tracks'], true); if (!d) return;
  el.replaceChildren(...d[0].filter((t) => t.year === S.year && t.rank <= 10).sort((a, b) => a.rank - b.rank).map((t) => {
    const li = mk('li'); const box = mk('div');
    const s = mk('div', 's', t.song);
    Object.assign(s.dataset, { source: 'tracks', field: 'song', where: wh({ year: t.year, rank: t.rank }) });
    box.append(s, mk('div', 'ww-subl', t.artists + (t.genre ? ' · ' + t.genre : '')));
    li.append(mk('span', 'r', t.rank), box); return li;
  }));
});

dash.draw('yearGenres', (el) => {
  const d = ready(el, ['genreYear']); if (!d) return;
  bars(el, d[0].filter((r) => r.year === S.year).slice(0, 10).map((r) => ({
    label: r.genre, v: r.songs, text: String(r.songs),
    mark: { source: 'genreYear', field: 'songs', where: wh({ year: r.year, genre: r.genre }) },
  })), 'var(--year-c, ' + col(1) + ')');
});

dash.draw('yearNewCount', (el) => {
  const d = ready(el, ['yearly']); if (!d) return;
  const r = d[0].find((q) => q.year === S.year);
  el.dataset.where = wh({ year: S.year });
  el.textContent = r ? String(r.new_genres) : '—';
});

dash.draw('yearNewList', (el) => {
  document.querySelectorAll('.ww-first').forEach((p) => { p.hidden = S.year !== FIRST(); });
  const d = ready(el, ['genreYear'], true); if (!d) return;
  el.replaceChildren(...d[0].filter((r) => r.year === S.year && r.new_this_year).slice(0, 18)
    .map((r) => mk('span', 'ww-chip', r.genre + (r.songs > 1 ? ' · ' + r.songs : ''))));
});

/* ---------- heat table header ---------- */
dash.draw('heatHead', (el) => {
  if (!YEARS.length) return;
  const tr = mk('tr');
  tr.append(mk('th', null, 'Artist'), ...YEARS.map((y) => mk('th', 'c', y)), mk('th', 'num', 'Years'), mk('th', 'num', 'Streak'));
  el.replaceChildren(tr);
});

/* ---------- once the data is in: years, page text, controls ---------- */
dash.ready(() => {
  YEARS = dash.years;
  S.year = LAST(); S.a = FIRST(); S.b = LAST();
  const tracks = dash.data('tracks').data;
  const unknown = tracks.filter((t) => t.family === 'Unknown').length;
  const fills = {
    first: FIRST(), last: LAST(), nyears: YEARS.length, spots: fmtN(tracks.length),
    unknownPct: Math.round(100 * unknown / tracks.length),
    // only mention Unknown songs while there are some
    unknownNote: unknown ? `; ${unknown} song${unknown === 1 ? ' is' : 's are'} still Unknown.` : '.',
    built: dash.meta.built ? new Date(dash.meta.built).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '—',
  };
  document.querySelectorAll('[data-fill]').forEach((e) => { e.textContent = String(fills[e.dataset.fill] ?? '—'); });

  const hook = (id, key, draws) => document.querySelectorAll('#' + id).forEach((sel) => {
    sel.replaceChildren(...[...YEARS].reverse().map((y) => { const o = mk('option', null, y); o.value = String(y); return o; }));
    sel.value = String(S[key]);
    sel.addEventListener('change', () => { S[key] = +sel.value; draws.forEach((n) => dash.draw(n)); });
  });
  hook('yearPick', 'year', ['yearLabel', 'mosaic', 'yearSongs', 'yearGenres', 'yearNewCount', 'yearNewList']);
  const cmpDraws = ['cmpArtists', 'cmpSongs', 'cmpOverlap', 'cmpKey', 'cmpDumb', 'cmpChips'];
  hook('cmpA', 'a', cmpDraws);
  hook('cmpB', 'b', cmpDraws);
});
}
