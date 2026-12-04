/*
  interest, the free experimental editor for OpenStreetMap
  Copyright (C) 2026 ivy lopez

  This program is free software: you can redistribute it and/or modify
  it under the terms of the GNU General Public License as published by
  the Free Software Foundation, either version 3 of the License, or
  (at your option) any later version.

  This program is distributed in the hope that it will be useful,
  but WITHOUT ANY WARRANTY; without even the implied warranty of
  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
  GNU General Public License for more details.

  You should have received a copy of the GNU General Public License
  along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

// validate.js - validator

const VAL = { list: [], all: 0, ran: 0, island: 4 };

const mpu = (lat) => 40075016.686 * Math.cos((lat * Math.PI) / 180);

function lcls(w) {
  const t = w.t;
  if (t.highway && t.highway != "proposed" && t.area != "yes") return "h";
  if (
    t.railway &&
    !/^(abandoned|disused|platform|preserved|razed)$/.test(t.railway)
  )
    return "r";
  if (t.waterway && t.waterway != "dam") return "w";
  if (t.building) return "b";
  return "";
}

const lyr = (w) =>
  (+w.t.layer || 0) +
  (w.t.bridge && w.t.bridge != "no" ? 1 : 0) -
  (w.t.tunnel && w.t.tunnel != "no" ? 1 : 0);

function xing(a, b, c2, d) {
  const r1x = b.x - a.x,
    r1y = b.y - a.y,
    r2x = d.x - c2.x,
    r2y = d.y - c2.y,
    den = r1x * r2y - r1y * r2x;
  if (Math.abs(den) < 1e-20) return null;
  const t = ((c2.x - a.x) * r2y - (c2.y - a.y) * r2x) / den,
    u = ((c2.x - a.x) * r1y - (c2.y - a.y) * r1x) / den;
  if (t <= 1e-6 || t >= 1 - 1e-6 || u <= 1e-6 || u >= 1 - 1e-6) return null;
  return [a.x + t * r1x, a.y + t * r1y];
}

function validate(all) {
  const out = [],
    ed = new Map(),
    isEd = (w) => {
      let v = ed.get(w.id);
      if (v === undefined) {
        v =
          !!w.st ||
          w.n.some((i) => {
            const n = nodes.get(i);
            return n && n.st;
          });
        ed.set(w.id, v);
      }
      return v;
    },
    ws = [...ways.values()].filter(
      (w) => w.st != 3 && w.n.length > 1 && w.n.every((i) => nodes.has(i)),
    ),
    cell = 1 / 262144,
    grid = new Map(),
    segs = [],
    use = new Map();
  ws.forEach((w) =>
    new Set(w.n).forEach((i) => use.set(i, (use.get(i) || 0) + 1)),
  );
  const cellsOf = (a, b) => {
    const r = [],
      cx0 = Math.floor(Math.min(a.x, b.x) / cell),
      cx1 = Math.floor(Math.max(a.x, b.x) / cell),
      cy0 = Math.floor(Math.min(a.y, b.y) / cell),
      cy1 = Math.floor(Math.max(a.y, b.y) / cell);
    for (let x = cx0; x <= cx1; x++)
      for (let y = cy0; y <= cy1; y++) r.push(x + ":" + y);
    return r;
  };
  for (const w of ws) {
    if (!lcls(w)) continue;
    for (let i = 0; i < w.n.length - 1; i++) {
      const a = nodes.get(w.n[i]),
        b = nodes.get(w.n[i + 1]),
        idx = segs.length;
      segs.push({ a, b, w, i });
      for (const k of cellsOf(a, b)) {
        let l = grid.get(k);
        if (!l) grid.set(k, (l = []));
        l.push(idx);
      }
    }
  }
  const seen = new Set();
  for (const lst of grid.values())
    for (let j = 0; j < lst.length; j++)
      for (let k = j + 1; k < lst.length; k++) {
        const s1 = segs[lst[j]],
          s2 = segs[lst[k]],
          key = Math.min(lst[j], lst[k]) + "|" + Math.max(lst[j], lst[k]);
        if (seen.has(key)) continue;
        seen.add(key);
        const w1 = s1.w,
          w2 = s2.w;
        if (!all && !isEd(w1) && !isEd(w2)) continue;
        if (lcls(w1) != lcls(w2) || lyr(w1) != lyr(w2)) continue;
        const a1 = w1.n[s1.i],
          b1 = w1.n[s1.i + 1],
          a2 = w2.n[s2.i],
          b2 = w2.n[s2.i + 1];
        if (a1 == a2 || a1 == b2 || b1 == a2 || b1 == b2) continue;
        const p = xing(s1.a, s1.b, s2.a, s2.b);
        if (!p) continue;
        out.push({
          m:
            w1 === w2
              ? "self-intersection: " + title(w1, "way")
              : "crossing, no junction: " +
                title(w1, "way") +
                " / " +
                title(w2, "way"),
          t: "w",
          id: w1.id,
          x: p[0],
          y: p[1],
        });
      }
  const thr = 1.5 / mpu(LAT(V.y)),
    hws = ws.filter((w) => lcls(w) == "h");
  for (const w of hws) {
    if (w.n[0] == w.n[w.n.length - 1] || (!all && !isEd(w))) continue;
    for (const id of [w.n[0], w.n[w.n.length - 1]]) {
      const n = nodes.get(id);
      if (use.get(id) != 1 || n.t.barrier || n.t.noexit) continue;
      const cx = Math.floor(n.x / cell),
        cy = Math.floor(n.y / cell);
      let best = null,
        bd = thr * thr;
      for (let x = cx - 1; x <= cx + 1; x++)
        for (let y = cy - 1; y <= cy + 1; y++)
          for (const si of grid.get(x + ":" + y) || []) {
            const s = segs[si];
            if (s.w === w || lcls(s.w) != "h" || lyr(s.w) != lyr(w)) continue;
            const r = sd(n.x, n.y, s.a.x, s.a.y, s.b.x, s.b.y);
            if (r[0] < bd) {
              bd = r[0];
              best = s;
            }
          }
      if (best)
        out.push({
          m:
            "almost a junction: " +
            title(w, "way") +
            " / " +
            title(best.w, "way"),
          t: "n",
          id,
          x: n.x,
          y: n.y,
        });
    }
  }
  const byNode = new Map(),
    hw = hws.filter(
      (w) => !/^(construction|bus_stop|platform)$/.test(w.t.highway),
    ),
    sw = new Set();
  for (const w of hw)
    for (const i of new Set(w.n)) {
      let a = byNode.get(i);
      if (!a) byNode.set(i, (a = []));
      a.push(w);
    }
  for (const w0 of hw) {
    if (sw.has(w0.id)) continue;
    const comp = [],
      q = [w0];
    sw.add(w0.id);
    while (q.length) {
      const w = q.pop();
      comp.push(w);
      for (const i of w.n)
        for (const o of byNode.get(i))
          if (!sw.has(o.id)) {
            sw.add(o.id);
            q.push(o);
          }
    }
    if (comp.length <= VAL.island && (all || comp.some(isEd))) {
      const n = nodes.get(w0.n[0]);
      out.push({
        m:
          "disconnected highway, " +
          comp.length +
          " way(s): " +
          title(w0, "way"),
        t: "w",
        id: w0.id,
        x: n.x,
        y: n.y,
      });
    }
  }
  const dc = 0.1 / mpu(LAT(V.y)),
    dk = new Map(),
    usedN = new Set();
  ws.forEach((w) => w.n.forEach((i) => usedN.add(i)));
  nodes.forEach((n) => {
    if (n.st == 3 || !(usedN.has(n.id) || has(n.t))) return;
    const key = Math.round(n.x / dc) + ":" + Math.round(n.y / dc),
      l = dk.get(key);
    if (l) l.push(n);
    else dk.set(key, [n]);
  });
  for (const l of dk.values()) {
    if (l.length < 2 || (!all && !l.some((n) => n.st))) continue;
    out.push({
      m: "duplicate nodes (" + l.length + ") at the same spot",
      t: "n",
      id: l[0].id,
      x: l[0].x,
      y: l[0].y,
    });
  }
  for (const w of ws) {
    const cl = lcls(w);
    if ((cl != "h" && cl != "r") || (!all && !isEd(w))) continue;
    for (let i = 1; i < w.n.length - 1; i++) {
      const p = nodes.get(w.n[i - 1]),
        c0 = nodes.get(w.n[i]),
        q = nodes.get(w.n[i + 1]),
        ax = p.x - c0.x,
        ay = p.y - c0.y,
        bx = q.x - c0.x,
        by = q.y - c0.y,
        la = Math.hypot(ax, ay),
        lb = Math.hypot(bx, by);
      if (!la || !lb) continue;
      const ang =
        (Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)))) *
          180) /
        Math.PI;
      if (ang < 20)
        out.push({
          m: "sharp angle " + ang.toFixed(0) + " deg: " + title(w, "way"),
          t: "n",
          id: c0.id,
          x: c0.x,
          y: c0.y,
        });
    }
  }
  return out.slice(0, 300);
}

const VB = { sig: "", t: 0 };

const ikind = (it) =>
  /^(self-int|crossing|duplicate)/.test(it.m)
    ? 0
    : /^(disconnected|almost)/.test(it.m)
      ? 1
      : 2;

function vrun(all) {
  VAL.list = validate(all);
  VAL.all = all;
  VAL.ran = 1;
  vbadge();
}

function vrefresh() {
  VB.t = 0;
  try {
    if (!VAL.all) VAL.list = pending() ? validate(0) : [];
  } catch (e) {}
  vbadge();
}

function vnow() {
  clearTimeout(VB.t);
  vrefresh();
}

function vtick() {
  const s = pending() ? BV + ":" + hist.length + ":" + P.c + P.m + P.d : "";
  if (s === VB.sig) return;
  VB.sig = s;
  clearTimeout(VB.t);
  VB.t = setTimeout(vrefresh, 500);
}

function vbadge() {
  const n = VAL.list.length,
    e = $("vf");
  e.hidden = !n;
  e.textContent = n + (n == 1 ? " issue" : " issues");
  if (pcur == "vl") rvl();
}

function rvl() {
  const d = $("pvl");
  d.textContent = "";
  d.append(
    el("b", { textContent: "issues " }),
    el("button", { textContent: "check edits", onclick: () => vrun(0) }),
    el("button", { textContent: "check all loaded", onclick: () => vrun(1) }),
    el("br"),
    VAL.list.length +
      " issue(s) " +
      (VAL.all ? "in all loaded data" : "in your edits"),
  );
  const by = [[], [], []];
  VAL.list.forEach((it) => by[ikind(it)].push(it));
  ["likely problems", "worth a look", "minor"].forEach((h, i) => {
    if (!by[i].length) return;
    d.append(
      el("div", {
        className: "head",
        textContent: h + " (" + by[i].length + ")",
      }),
    );
    by[i].slice(0, 100).forEach((it) =>
      d.append(
        el(
          "div",
          null,
          el("button", {
            textContent: it.m.slice(0, 70),
            onclick: () => goIssue(it),
          }),
        ),
      ),
    );
  });
}

function rvalid(d) {
  d.append(
    el("br"),
    el("b", { textContent: "validator " }),
    el("button", {
      textContent: VAL.list.length ? VAL.list.length + " issue(s)" : "open",
      onclick: () => openPane("vl"),
    }),
  );
}

addEventListener("pointerup", () => {
  VB.sig = "";
});

function goIssue(it) {
  jump(LAT(it.y), LON(it.x), Math.max(V.z, 19));
  select(it.t, it.id);
}
