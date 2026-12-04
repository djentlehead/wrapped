/*
 * The hand-curated parts of the page: your words from notes.json, the songs you'd
 * actually pick each year, and each year's colour.
 */
{
  const mk = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = String(text);
    return e;
  };
  const ok = (id) => {
    const x = dash.data(id);
    return x.status === "ok" ? x.data : null;
  };
  const notes = () => dash.notes || {};
  // [bracketed text] is a placeholder still to be written; it gets a dashed outline so it's easy to spot
  const say = (el, text) => {
    el.textContent = text;
    el.classList.toggle("ww-ph", /^\[.*\]$/.test(String(text).trim()));
    return el;
  };

  /* ---------- your words ---------- */
  dash.draw("intro", (el) => {
    if (!ok("tracks")) return;
    const t = notes().intro;
    el.hidden = !t;
    if (t) say(el, t);
  });

  dash.draw("aside", (el) => {
    if (!ok("tracks")) return;
    const t = (notes().sections || {})[el.dataset.section];
    el.hidden = !t;
    if (t) say(el, t);
  });

  dash.draw("signoff", (el) => {
    if (!ok("tracks")) return;
    const t = notes().signoff;
    el.hidden = !t;
    if (t) say(el, t);
  });

  /* ---------- the one I'd actually pick ---------- */
  dash.draw("picks", (el) => {
    const tracks = ok("tracks");
    if (!tracks) return;
    const P = notes().picks || {};
    const years = dash.years;
    el.replaceChildren(
      ...years.map((y) => {
        const pick = P[y] || {};
        const card = mk("article", "ww-card ww-pick");
        card.append(mk("h3", null, y));
        const ol = mk("ol", "ww-songs");
        tracks
          .filter((t) => t.year === y && t.rank <= 10)
          .sort((a, b) => a.rank - b.rank)
          .forEach((t) => {
            const li = mk("li");
            if (t.rank === pick.rank) li.className = "picked";
            const box = mk("div");
            const a = mk("a", "s", t.song);
            a.href = `https://open.spotify.com/track/${t.track_id}`;
            a.target = "_blank";
            a.rel = "noopener";
            box.append(a, mk("div", "ww-subl", t.artists));
            li.append(mk("span", "r", t.rank), box);
            ol.append(li);
          });
        card.append(ol);
        const why = mk("p", "ww-why");
        if (pick.rank && pick.why) say(why, pick.why);
        else why.hidden = true;
        card.append(why);
        return card;
      }),
    );
    requestAnimationFrame(() =>
      [...el.children].forEach((card, i) => ink(card, years[i])),
    );
  });

  // pen loop around the picked song, and an arrow from the note up to it
  function ink(card, year) {
    const li = card.querySelector("li.picked"),
      why = card.querySelector(".ww-why");
    if (!li) return;
    const cr = card.getBoundingClientRect(),
      sr = li.querySelector(".s").getBoundingClientRect();
    const svg = d3
      .select(card)
      .append("svg")
      .attr("class", "ww-ink-layer")
      .attr("width", cr.width)
      .attr("height", cr.height)
      .attr("aria-hidden", "true");
    const cx = sr.left - cr.left + sr.width / 2,
      cy = sr.top - cr.top + sr.height / 2;
    const rx = Math.min(sr.width / 2 + 9, cr.width / 2 - 6),
      ry = sr.height / 2 + 6;
    const paths = [
      svg
        .append("path")
        .attr("class", "ww-ink")
        .attr("d", sketch.circle(cx, cy, rx, ry, year))
        .node(),
    ];
    if (!why.hidden) {
      // up the right-hand margin, from the note to the right end of the loop
      const wr = why.getBoundingClientRect();
      const x1 = Math.min(wr.right - cr.left - 24, cr.width - 22),
        y1 = wr.top - cr.top - 4;
      const x2 = Math.min(cx + rx + 4, cr.width - 10),
        y2 = cy + 2;
      if (y1 - y2 > 18) {
        // up the margin, then a hook in toward the loop
        const xm = cr.width - 14;
        const way =
          y1 - y2 > 70
            ? [
                [x1, y1],
                [xm - 2, y1 - 26],
                [xm, (y1 + y2) / 2],
                [xm - 4, y2 + 22],
                [Math.max(x2 + 24, (xm + x2) / 2), y2 + 6],
                [x2, y2],
              ]
            : [
                [x1, y1],
                [Math.max(x2 + 30, xm - 10), (y1 + y2) / 2],
                [x2, y2],
              ];
        const [shaft, head] = sketch.route(way, year);
        paths.push(
          svg.append("path").attr("class", "ww-ink").attr("d", shaft).node(),
          svg.append("path").attr("class", "ww-ink").attr("d", head).node(),
        );
      }
      ww.fadeIn(card, [why], { delay: 1100, dur: 600 });
    }
    ww.drawIn(card, paths, { dur: 800, stagger: 550, delay: 200 });
  }

  /* ---------- colour of the year ---------- */
  let colourYear = null;
  dash.draw("colours", (el) => {
    if (!ok("tracks")) return;
    const C = dash.colours || {};
    const years = dash.years.filter((y) => C[y]);
    if (!years.length) {
      el.textContent = "No colours yet: run make_images.py and build_site.py.";
      return;
    }
    if (!years.includes(colourYear)) colourYear = years[years.length - 1];

    const feature = mk("div", "ww-colour-feature");
    const big = chip(colourYear, true);
    // right-hand side: covers and colours (refilled per year), then the year picker
    const side = mk("div", "ww-colour-side");
    const info = mk("div", "ww-colour-info");
    feature.append(big, side);

    const row = mk("div", "ww-colour-row");
    years.forEach((y) => {
      const b = mk("button", "ww-colour-pick");
      b.type = "button";
      b.setAttribute("aria-pressed", String(y === colourYear));
      b.setAttribute("aria-label", `Show ${y}’s colour`);
      const sw = mk("span", "sw");
      sw.style.background = C[y].hex;
      b.append(sw, mk("span", "y", y));
      const pickIt = () => {
        if (colourYear === y) return;
        colourYear = y;
        row
          .querySelectorAll("button")
          .forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
        fill(big, info, y);
      };
      b.addEventListener("click", pickIt);
      b.addEventListener("pointerenter", pickIt);
      row.append(b);
    });
    const pickGroup = mk("div", "ww-colour-grp");
    pickGroup.append(mk("div", "ww-kpi-l", "Pick a year"), row);
    side.append(info, pickGroup);
    el.replaceChildren(feature);
    fill(big, info, colourYear);
    ww.rise(el, row.children, { stagger: 60 });
  });

  function chip(y, big) {
    const f = mk("figure", "ww-paint" + (big ? " big" : ""));
    const sw = mk("div", "sw");
    const cap = mk("figcaption");
    cap.append(
      mk("div", "k", "My colour of the year in music"),
      mk("div", "y"),
      mk("div", "n"),
      mk("div", "c"),
    );
    f.append(sw, cap);
    return f;
  }

  function fill(big, info, y) {
    const c = dash.colours[y];
    const hsl = d3.hsl(c.hex);
    const code = `${String(y).slice(2)}-${String(Math.round(isNaN(hsl.h) ? 0 : hsl.h)).padStart(3, "0")}${Math.round(hsl.l * 10)}`;
    big.querySelector(".sw").style.background = c.hex;
    big.querySelector(".y").textContent = y;
    say(big.querySelector(".n"), (notes().colours || {})[y] || "");
    const pantone = (notes().pantone || {})[y];
    big.querySelector(".c").textContent = pantone
      ? `PANTONE ${pantone} (closest match)`
      : `WW ${code} · ${c.hex.toUpperCase()}`;
    big.querySelector(".c").title = c.hex.toUpperCase();

    const strip = mk("div", "ww-colour-strip");
    strip.style.backgroundImage = `url(img/covers_${y}.jpg)`;
    strip.setAttribute("role", "img");
    strip.setAttribute("aria-label", `The covers of my top 10 songs of ${y}`);
    const pal = mk("div", "ww-colour-pal");
    (c.palette || []).forEach((h) => {
      const s = mk("span", "dot");
      const d = mk("i");
      d.style.background = h;
      s.append(d, mk("small", null, h.toUpperCase()));
      pal.append(s);
    });
    const covers = mk("div", "ww-colour-grp");
    covers.append(mk("div", "ww-kpi-l", `From the covers of my top 10 of ${y}`), strip);
    const colours = mk("div", "ww-colour-grp");
    colours.append(mk("div", "ww-kpi-l", "The colours in them"), pal);
    info.replaceChildren(covers, colours);
  }
}
