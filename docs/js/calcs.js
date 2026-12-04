{
dash.loader('world', {
  description: 'One row per country: its ISO alpha-2 code, name and outline (GeoJSON geometry as text).',
  fn: ({ answer }) => {
    const g = typeof answer === 'string' ? JSON.parse(answer) : answer;
    return g.features.map((f) => ({ iso2: f.properties.iso2 || null, name: f.properties.name, shape: JSON.stringify(f.geometry) }));
  },
});

dash.calc('headline', {
  inputs: ['tracks'], title: 'Headline numbers',
  description: 'Totals across all years, the genre family that led the most years, and artists new in the latest year.',
  fn: (tracks) => {
    const key = (t) => t.song.toLowerCase() + '|' + (t.lead_artist || '').toLowerCase();
    const songYears = new Map(), artistYears = new Map(), artistScore = new Map();
    for (const t of tracks) {
      const k = key(t);
      if (!songYears.has(k)) songYears.set(k, new Set());
      songYears.get(k).add(t.year);
      for (const a of t.artists.split(' · ')) {
        if (!artistYears.has(a)) artistYears.set(a, new Set());
        artistYears.get(a).add(t.year);
        artistScore.set(a, (artistScore.get(a) || 0) + 101 - t.rank);
      }
    }
    const years = [...new Set(tracks.map((t) => t.year))].sort((a, b) => a - b);
    const lead = new Map();
    for (const y of years) {
      const c = new Map();
      for (const t of tracks) if (t.year === y && t.family !== 'Unknown') c.set(t.family, (c.get(t.family) || 0) + 1);
      const top = [...c].sort((a, b) => b[1] - a[1])[0];
      if (top) lead.set(top[0], (lead.get(top[0]) || 0) + 1);
    }
    const best = [...lead].sort((a, b) => b[1] - a[1])[0] || ['—', 0];
    const loyal = [...artistYears].sort((a, b) => b[1].size - a[1].size || artistScore.get(b[0]) - artistScore.get(a[0]))[0];
    const last = years[years.length - 1];
    const before = new Set();
    for (const t of tracks) if (t.year < last) t.artists.split(' · ').forEach((a) => before.add(a));
    const fresh = new Set();
    for (const t of tracks) if (t.year === last) t.artists.split(' · ').forEach((a) => { if (!before.has(a)) fresh.add(a); });
    return [{
      unique_songs: songYears.size, unique_artists: artistYears.size,
      repeat_songs: [...songYears.values()].filter((s) => s.size > 1).length,
      loyal_artist: loyal[0], loyal_years: loyal[1].size,
      lead_family: best[0], lead_family_years: best[1],
      latest_year: last, latest_new_artists: fresh.size,
    }];
  },
});

dash.calc('eras', {
  inputs: ['tracks'], title: 'Eras',
  description: 'Consecutive years led by the same genre family (Unknown ignored), with the three artists and the song with the most points in that run.',
  fn: (tracks) => {
    const years = [...new Set(tracks.map((t) => t.year))].sort((a, b) => a - b);
    const lead = {};
    for (const y of years) {
      const c = new Map();
      for (const t of tracks) if (t.year === y && t.family !== 'Unknown') c.set(t.family, (c.get(t.family) || 0) + 1);
      lead[y] = [...c].sort((a, b) => b[1] - a[1])[0][0];
    }
    const groups = [];
    for (const y of years) {
      const g = groups[groups.length - 1];
      if (g && g.family === lead[y]) g.to = y; else groups.push({ family: lead[y], from: y, to: y });
    }
    return groups.map((g, i) => {
      const ts = tracks.filter((t) => t.year >= g.from && t.year <= g.to);
      const pts = new Map(), sp = new Map();
      for (const t of ts) {
        for (const a of t.artists.split(' · ')) pts.set(a, (pts.get(a) || 0) + 101 - t.rank);
        const k = t.song + '\u0001' + (t.lead_artist || '');
        sp.set(k, (sp.get(k) || 0) + 101 - t.rank);
      }
      const arts = [...pts].sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
      const song = [...sp].sort((a, b) => b[1] - a[1])[0][0].split('\u0001');
      return {
        era: i + 1, years: g.from === g.to ? String(g.from) : g.from + '–' + g.to, from: g.from, to: g.to,
        family: g.family, songs: ts.length,
        family_share: Math.round(100 * ts.filter((t) => t.family === g.family).length / ts.length),
        artist_1: arts[0] || null, artist_2: arts[1] || null, artist_3: arts[2] || null,
        top_song: song[0], top_song_artist: song[1],
      };
    });
  },
});

dash.calc('familyShare', {
  inputs: ['tracks'], title: 'Genre family share by year',
  description: 'Songs per broad genre family in each year’s top 100, by lead artist; small families grouped as Other.',
  fn: (tracks) => {
    const main = ['Metal & Hardcore', 'Hip hop & Rap', 'Rock & Alt', 'Classical', 'Pop', 'Electronic', 'R&B & Soul', 'Unknown'];
    const m = new Map(), tot = new Map();
    for (const t of tracks) {
      const f = main.includes(t.family) ? t.family : 'Other';
      const k = t.year + '|' + f;
      m.set(k, (m.get(k) || 0) + 1);
      tot.set(t.year, (tot.get(t.year) || 0) + 1);
    }
    return [...m].map(([k, n]) => {
      const [y, f] = k.split('|');
      return { year: +y, family: f, songs: n, share: Math.round(1000 * n / tot.get(+y)) / 10 };
    }).sort((a, b) => a.year - b.year || b.songs - a.songs);
  },
});

dash.calc('yearly', {
  inputs: ['tracks', 'artists'], title: 'Year-by-year stats',
  description: 'Per year: #1 song, artist with most songs, artists and genres never seen in an earlier year, songs kept from the year before, median song age, average length, explicit share, oldest and longest song.',
  fn: (tracks, artists) => {
    const gen = new Map(artists.map((a) => [a.artist_id, (a.genres || '').split(', ').filter(Boolean)]));
    const key = (t) => t.song.toLowerCase() + '|' + (t.lead_artist || '').toLowerCase();
    const years = [...new Set(tracks.map((t) => t.year))].sort((a, b) => a - b);
    const seenA = new Set(), seenG = new Set(), out = [];
    let prev = null;
    for (const y of years) {
      const ts = tracks.filter((t) => t.year === y).sort((a, b) => a.rank - b.rank);
      const count = new Map(), gs = new Set();
      for (const t of ts) {
        for (const a of t.artists.split(' · ')) count.set(a, (count.get(a) || 0) + 1);
        for (const id of (t.artist_ids || '').split(';')) for (const g of gen.get(id) || []) gs.add(g);
      }
      const songs = new Set(ts.map(key));
      const ages = ts.filter((t) => t.release_year != null).map((t) => y - t.release_year).sort((a, b) => a - b);
      const secs = Math.round(ts.reduce((s, t) => s + t.duration_s, 0) / ts.length);
      const top = [...count].sort((a, b) => b[1] - a[1])[0];
      const dated = ts.filter((t) => t.release_year != null);
      const oldest = dated.length ? dated.reduce((o, t) => (t.release_year < o.release_year ? t : o)) : null;
      const longest = ts.reduce((o, t) => (t.duration_s > o.duration_s ? t : o));
      out.push({
        year: y, top_song: ts[0].song, top_song_artist: ts[0].lead_artist,
        top_artist: top[0], top_artist_songs: top[1],
        unique_artists: count.size,
        new_artists: [...count.keys()].filter((a) => !seenA.has(a)).length,
        songs_kept: prev ? [...songs].filter((s) => prev.has(s)).length : null,
        new_genres: [...gs].filter((g) => !seenG.has(g)).length,
        median_song_age: ages.length ? ages[Math.floor(ages.length / 2)] : null,
        avg_seconds: secs,
        avg_length: Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'),
        explicit_pct: Math.round(100 * ts.filter((t) => t.explicit).length / ts.length),
        oldest_year: oldest ? oldest.release_year : null, oldest_song: oldest ? oldest.song : null,
        oldest_artist: oldest ? oldest.lead_artist : null, oldest_id: oldest ? oldest.track_id : null,
        longest_seconds: longest.duration_s, longest_song: longest.song, longest_artist: longest.lead_artist,
        longest_length: Math.floor(longest.duration_s / 60) + ':' + String(longest.duration_s % 60).padStart(2, '0'),
        longest_id: longest.track_id,
      });
      count.forEach((_, a) => seenA.add(a));
      gs.forEach((g) => seenG.add(g));
      prev = songs;
    }
    return out;
  },
});

dash.calc('artistStats', {
  inputs: ['tracks'], title: 'Top 15 artists by points',
  description: 'Each credited artist scores 101 minus the rank of every song (#1 = 100 points). Songs per year, years present and longest run of consecutive years.',
  fn: (tracks) => {
    const years = [...new Set(tracks.map((t) => t.year))].sort((a, b) => a - b);
    const m = new Map();
    for (const t of tracks) for (const a of t.artists.split(' · ')) {
      if (!m.has(a)) m.set(a, { artist: a, score: 0, songs: 0, by: {} });
      const r = m.get(a);
      r.score += 101 - t.rank; r.songs += 1;
      const b = r.by[t.year] || (r.by[t.year] = { n: 0, p: 0 });
      b.n += 1; b.p += 101 - t.rank;
    }
    return [...m.values()].sort((a, b) => b.score - a.score).slice(0, 15).map((r) => {
      let streak = 0, run = 0;
      for (const y of years) { run = r.by[y] ? run + 1 : 0; streak = Math.max(streak, run); }
      const row = { artist: r.artist, score: r.score, songs: r.songs, years: Object.keys(r.by).length, streak };
      for (const y of years) { row['s' + y] = r.by[y] ? r.by[y].n : 0; row['p' + y] = r.by[y] ? r.by[y].p : 0; }
      return row;
    });
  },
});

dash.calc('artistRanks', {
  inputs: ['tracks'], title: 'Top 10 artists’ yearly rank',
  description: 'For the 10 artists with the most points overall, their rank by points among all artists in each year (null when absent).',
  fn: (tracks) => {
    const years = [...new Set(tracks.map((t) => t.year))].sort((a, b) => a - b);
    const tot = new Map(), per = {};
    for (const t of tracks) {
      const m = per[t.year] || (per[t.year] = new Map());
      for (const a of t.artists.split(' · ')) {
        tot.set(a, (tot.get(a) || 0) + 101 - t.rank);
        const r = m.get(a) || { p: 0, n: 0 };
        r.p += 101 - t.rank; r.n += 1; m.set(a, r);
      }
    }
    const top = [...tot].sort((a, b) => b[1] - a[1]).slice(0, 10).map((x) => x[0]);
    const rows = [];
    for (const y of years) {
      const ranked = [...per[y]].sort((a, b) => b[1].p - a[1].p || b[1].n - a[1].n).map((x) => x[0]);
      for (const a of top) {
        const r = ranked.indexOf(a);
        rows.push({ artist: a, order: top.indexOf(a) + 1, year: y, rank: r < 0 ? null : r + 1, points: per[y].get(a) ? per[y].get(a).p : 0 });
      }
    }
    return rows;
  },
});

dash.calc('pairs', {
  inputs: ['tracks'], title: 'Year vs year overlap',
  description: 'For every pair of years: artists and songs in both lists, and how much their genre-family mix overlaps (sum of the smaller share per family).',
  fn: (tracks) => {
    const main = ['Metal & Hardcore', 'Hip hop & Rap', 'Rock & Alt', 'Classical', 'Pop', 'Electronic', 'R&B & Soul', 'Unknown'];
    const years = [...new Set(tracks.map((t) => t.year))].sort((a, b) => a - b);
    const by = {};
    for (const y of years) {
      const ts = tracks.filter((t) => t.year === y);
      const arts = new Map(), fam = new Map();
      for (const t of ts) {
        for (const a of t.artists.split(' · ')) arts.set(a, (arts.get(a) || 0) + 1);
        const f = main.includes(t.family) ? t.family : 'Other';
        fam.set(f, (fam.get(f) || 0) + 1);
      }
      by[y] = { arts, fam, n: ts.length, songs: new Set(ts.map((t) => t.song.toLowerCase() + '|' + (t.lead_artist || '').toLowerCase())) };
    }
    const rows = [];
    for (const a of years) for (const b of years) {
      if (b <= a) continue;
      const A = by[a], B = by[b];
      const shared = [...A.arts.keys()].filter((x) => B.arts.has(x)).sort((x, y) => (B.arts.get(y) + A.arts.get(y)) - (B.arts.get(x) + A.arts.get(x)));
      let overlap = 0;
      for (const f of new Set([...A.fam.keys(), ...B.fam.keys()])) overlap += Math.min((A.fam.get(f) || 0) / A.n, (B.fam.get(f) || 0) / B.n);
      rows.push({
        pair: a + '-' + b, a, b, shared_artists: shared.length,
        shared_songs: [...A.songs].filter((s) => B.songs.has(s)).length,
        family_overlap: Math.round(100 * overlap), shared_artist_names: shared.join(' · '),
      });
    }
    return rows;
  },
});

dash.calc('pairFamilies', {
  inputs: ['familyShare'], title: 'Year vs year genre families',
  description: 'For every pair of years, each genre family’s share of the earlier year (a) and the later year (b).',
  fn: (familyShare) => {
    const years = [...new Set(familyShare.map((r) => r.year))].sort((a, b) => a - b);
    const get = (y, f) => { const r = familyShare.find((q) => q.year === y && q.family === f); return r ? r.share : 0; };
    const fams = [...new Set(familyShare.map((r) => r.family))];
    const rows = [];
    for (const a of years) for (const b of years) {
      if (b <= a) continue;
      for (const f of fams) {
        const sa = get(a, f), sb = get(b, f);
        if (sa || sb) rows.push({ pair: a + '-' + b, family: f, a_share: sa, b_share: sb });
      }
    }
    return rows;
  },
});

dash.calc('repeats', {
  inputs: ['tracks'], title: 'Songs in more than one year',
  description: 'Songs (same title and lead artist) that appear in two or more years, with their best rank.',
  fn: (tracks) => {
    const m = new Map();
    for (const t of tracks) {
      const k = t.song.toLowerCase() + '|' + (t.lead_artist || '').toLowerCase();
      if (!m.has(k)) m.set(k, { song: t.song, artists: t.artists, ys: new Set(), best_rank: t.rank });
      const r = m.get(k);
      r.ys.add(t.year); r.best_rank = Math.min(r.best_rank, t.rank);
    }
    return [...m.values()].filter((r) => r.ys.size > 1)
      .map((r) => ({ song: r.song, artists: r.artists, years: [...r.ys].sort().join(', '), n_years: r.ys.size, best_rank: r.best_rank }))
      .sort((a, b) => b.n_years - a.n_years || a.best_rank - b.best_rank);
  },
});

dash.calc('countries', {
  inputs: ['tracks'], title: 'Songs by artist country',
  description: 'All songs grouped by the lead artist’s home country (MusicBrainz).',
  fn: (tracks) => {
    const m = new Map();
    for (const t of tracks) { const c = t.country || 'Unknown'; m.set(c, (m.get(c) || 0) + 1); }
    return [...m].map(([country, songs]) => ({ country, songs, share: Math.round(1000 * songs / tracks.length) / 10 }))
      .sort((a, b) => b.songs - a.songs);
  },
});

dash.calc('genreYear', {
  inputs: ['tracks', 'artists'], title: 'Genres by year',
  description: 'Songs per specific genre each year, using every credited artist’s top MusicBrainz genres; a song counts once per genre. Marks the year each genre first appeared.',
  fn: (tracks, artists) => {
    const gen = new Map(artists.map((a) => [a.artist_id, (a.genres || '').split(', ').filter(Boolean)]));
    const m = new Map(), first = new Map();
    for (const t of [...tracks].sort((a, b) => a.year - b.year)) {
      const gs = new Set();
      for (const id of (t.artist_ids || '').split(';')) for (const g of gen.get(id) || []) gs.add(g);
      for (const g of gs) {
        if (!first.has(g)) first.set(g, t.year);
        const k = t.year + '|' + g;
        m.set(k, (m.get(k) || 0) + 1);
      }
    }
    return [...m].map(([k, n]) => {
      const i = k.indexOf('|'), y = +k.slice(0, i), g = k.slice(i + 1);
      return { year: y, genre: g, songs: n, new_this_year: first.get(g) === y };
    }).sort((a, b) => a.year - b.year || b.songs - a.songs);
  },
});
}
