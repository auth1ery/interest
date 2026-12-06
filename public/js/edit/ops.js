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

// ops.js - operations
const xfIds = () =>
  MS.size > 1
    ? msNodes()
    : sel && sel.t == "w" && selo()
      ? new Set(selo().n)
      : new Set();

async function xform(mode) {
  if (xfIds().size < 2) {
    msg("select a way or several objects");
    return;
  }
  if (!need()) return;
  const k = await askNum(
    mode == "rot"
      ? "rotate degrees, positive is clockwise"
      : "scale percent, 100 is unchanged",
    mode,
    mode == "rot" ? 15 : 110,
  );
  if (k === null || (mode == "scale" && k <= 0)) return;
  const ns = [...xfIds()]
    .map((i) => nodes.get(i))
    .filter((n) => n && n.st != 3);
  if (ns.length < 2) return;
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9;
  for (const n of ns) {
    x0 = Math.min(x0, n.x);
    x1 = Math.max(x1, n.x);
    y0 = Math.min(y0, n.y);
    y1 = Math.max(y1, n.y);
  }
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    a = mode == "rot" ? (k * Math.PI) / 180 : 0,
    f = mode == "scale" ? k / 100 : 1,
    co = Math.cos(a),
    si = Math.sin(a);
  snap(ns.map((n) => ["n", n.id]));
  for (const n of ns) {
    const dx = (n.x - cx) * f,
      dy = (n.y - cy) * f;
    n.x = cx + dx * co - dy * si;
    n.y = cy + dx * si + dy * co;
    setLL(n);
    touch(n);
  }
  giDirtyWays();
  BV++;
  changed();
}

function reflect(mode) {
  if (xfIds().size < 2) {
    msg("select a way or several objects");
    return;
  }
  if (!need()) return;
  const ns = [...xfIds()]
    .map((i) => nodes.get(i))
    .filter((n) => n && n.st != 3);
  if (ns.length < 2) return;
  let cx = 0,
    cy = 0;
  ns.forEach((n) => {
    cx += n.x;
    cy += n.y;
  });
  cx /= ns.length;
  cy /= ns.length;
  let sxx = 0,
    syy = 0,
    sxy = 0;
  ns.forEach((n) => {
    const dx = n.x - cx,
      dy = n.y - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  });
  let a = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  if (mode == "short") a += Math.PI / 2;
  const c2 = Math.cos(2 * a),
    s2 = Math.sin(2 * a);
  snap(ns.map((n) => ["n", n.id]));
  for (const n of ns) {
    const dx = n.x - cx,
      dy = n.y - cy;
    n.x = cx + dx * c2 + dy * s2;
    n.y = cy + dx * s2 - dy * c2;
    setLL(n);
    touch(n);
  }
  giDirtyWays();
  BV++;
  changed();
}

async function offsetWay() {
  const w = selo();
  if (!w || sel.t != "w" || !need()) return;
  const ns = w.n.map((i) => nodes.get(i));
  if (ns.some((n) => !n)) {
    msg("load the whole way first");
    return;
  }
  const m = await askNum(
    "offset meters, negative for the other side",
    "offset",
    5,
  );
  if (m === null || !m) return;
  const closed = w.n[0] == w.n[w.n.length - 1],
    pts = (closed ? ns.slice(0, -1) : ns).map((n) => [n.x, n.y]),
    N = pts.length;
  if (N < 2) return;
  const d = m / (40075016.686 * Math.cos((ns[0].lat * Math.PI) / 180)),
    nrm = (a, b) => {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy) || 1;
      return [dy / l, -dx / l];
    },
    out = pts.map((p, i) => {
      const n1 = closed || i > 0 ? nrm(pts[(i + N - 1) % N], p) : null,
        n2 = closed || i < N - 1 ? nrm(p, pts[(i + 1) % N]) : null;
      if (!n1) return [p[0] + n2[0] * d, p[1] + n2[1] * d];
      if (!n2) return [p[0] + n1[0] * d, p[1] + n1[1] * d];
      const k = d / Math.max(1 + n1[0] * n2[0] + n1[1] * n2[1], 0.25);
      return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k];
    }),
    wid = nid--,
    ids = out.map(() => nid--);
  snap([["w", wid], ...ids.map((i) => ["n", i])]);
  out.forEach((p, i) => nodes.set(ids[i], mk(p[0], p[1], ids[i])));
  ways.set(wid, {
    id: wid,
    v: 0,
    n: closed ? [...ids, ids[0]] : ids,
    t: Object.assign({}, w.t),
    st: 2,
  });
  BV++;
  changed();
  select("w", wid);
}

function pasteTags(onlyMissing) {
  if (!clip || !need()) return;
  const one = sel && sel.t != "o" ? selo() : null,
    list =
      MS.size > 1
        ? [...MS].map((k) => [k[0], store(k[0]).get(+k.slice(1))])
        : one
          ? [[sel.t, one]]
          : [];
  const ts = list.filter(([, o]) => o && o.st != 3);
  if (!ts.length) return;
  snap(ts.map(([k, o]) => [k, o.id]));
  for (const [, o] of ts) {
    const add = onlyMissing
      ? Object.fromEntries(Object.entries(clip).filter(([k]) => !(k in o.t)))
      : clip;
    o.t = Object.assign({}, o.t, add);
    touch(o);
  }
  changed();
}

let gclip = null;

function copyGeom() {
  const items =
      MS.size > 1
        ? [...MS].map((k) => [k[0], +k.slice(1)])
        : sel && sel.t != "o"
          ? [[sel.t, sel.id]]
          : [],
    ws = [],
    ids = new Set();
  for (const [k, id] of items) {
    if (k == "w") {
      const w = ways.get(id);
      if (!w || w.st == 3 || w.n.some((i) => !nodes.has(i))) continue;
      ws.push(w);
      w.n.forEach((i) => ids.add(i));
    } else if (k == "n") ids.add(id);
  }
  const ns = [...ids].map((i) => nodes.get(i)).filter((n) => n && n.st != 3);
  if (!ns.length) {
    msg("nothing to copy");
    return;
  }
  const idx = new Map(ns.map((n, i) => [n.id, i]));
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9;
  for (const n of ns) {
    x0 = Math.min(x0, n.x);
    x1 = Math.max(x1, n.x);
    y0 = Math.min(y0, n.y);
    y1 = Math.max(y1, n.y);
  }
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  gclip = {
    nodes: ns.map((n) => ({
      dx: n.x - cx,
      dy: n.y - cy,
      t: Object.assign({}, n.t),
    })),
    ways: ws
      .filter((w) => w.n.every((i) => idx.has(i)))
      .map((w) => ({
        n: w.n.map((i) => idx.get(i)),
        t: Object.assign({}, w.t),
      })),
  };
  msg(
    "copied " + gclip.nodes.length + " nodes, " + gclip.ways.length + " ways",
  );
}

function pasteGeom() {
  if (!gclip) {
    msg("copy geometry first");
    return;
  }
  if (!need()) return;
  const p = mouse && !MOB() ? s2u(mouse.x, mouse.y) : s2u(CW / 2, CH / 2),
    ids = gclip.nodes.map(() => nid--),
    wids = gclip.ways.map(() => nid--);
  snap([...ids.map((i) => ["n", i]), ...wids.map((i) => ["w", i])]);
  gclip.nodes.forEach((n, i) => {
    const o = mk(p[0] + n.dx, p[1] + n.dy, ids[i]);
    o.t = Object.assign({}, n.t);
    nodes.set(ids[i], o);
  });
  gclip.ways.forEach((w, i) =>
    ways.set(wids[i], {
      id: wids[i],
      v: 0,
      n: w.n.map((k) => ids[k]),
      t: Object.assign({}, w.t),
      st: 2,
    }),
  );
  BV++;
  changed();
  if (wids.length) select("w", wids[0]);
  else select("n", ids[0]);
}

function ops() {
  const o = selo(),
    r = [];
  if (!o || sel.t == "o") return r;
  const rv =
    o.st && revertWhy(sel.t, o.id).ok
      ? [["revert changes", () => revert(sel.t, o.id)]]
      : [];
  if (sel.t == "r") {
    r.push(["zoom to", zoomSel], ["copy tags", copyTags]);
    if (clip)
      r.push(
        ["paste tags", pasteTags],
        ["paste missing tags", () => pasteTags(1)],
      );
    r.push(...rv, ["delete relation", del]);
    return r;
  }
  if (sel.t == "n") {
    const ws = inWaysList(o.id);
    if (endWay(o)) r.push(["continue line", cont]);
    if (
      ws.some((w) => {
        const i = w.n.indexOf(o.id);
        return i > 0 && i < w.n.length - 1 && w.n[0] != w.n[w.n.length - 1];
      })
    )
      r.push(["split", split]);
    if (ws.length > 1) r.push(["disconnect", disconnect]);
    if (ws.length && has(o.t)) r.push(["extract", extract]);
  } else {
    const closed = o.n[0] == o.n[o.n.length - 1];
    r.push(["reverse", reverse]);
    if (joinCand(o)) r.push(["join", join]);
    if (!closed && o.n.length > 2) r.push(["straighten", straighten]);
    if (closed && new Set(o.n).size >= 3) r.push(["circularize", circularize]);
    if (closed && new Set(o.n).size >= 4) r.push(["square", square]);
    r.push(
      ["align in line", () => alignLine(new Set(o.n))],
      ["rotate", () => xform("rot")],
      ["scale", () => xform("scale")],
      ["flip along long axis", () => reflect("long")],
      ["flip along short axis", () => reflect("short")],
      ["offset", offsetWay],
    );
  }
  r.push(["move", startMove], ["copy tags", copyTags]);
  if (clip)
    r.push(
      ["paste tags", pasteTags],
      ["paste missing tags", () => pasteTags(1)],
    );
  r.push(["copy geometry", copyGeom]);
  if (gclip) r.push(["paste geometry here", pasteGeom]);
  r.push(...rv, ["delete", del]);
  return r;
}

function alignLine(ids) {
  if (!need()) return;
  const ns = [...ids].map((i) => nodes.get(i)).filter((n) => n && n.st != 3);
  if (ns.length < 3) {
    msg("select 3+ nodes or a way");
    return;
  }
  let pa = null,
    pb = null,
    bd = 0;
  for (let i = 0; i < ns.length; i++)
    for (let j = i + 1; j < ns.length; j++) {
      const d = (ns[i].x - ns[j].x) ** 2 + (ns[i].y - ns[j].y) ** 2;
      if (d > bd) {
        bd = d;
        pa = ns[i];
        pb = ns[j];
      }
    }
  if (!pa) return;
  const dx = pb.x - pa.x,
    dy = pb.y - pa.y;
  snap(ns.map((n) => ["n", n.id]));
  for (const n of ns) {
    if (n === pa || n === pb) continue;
    const t = ((n.x - pa.x) * dx + (n.y - pa.y) * dy) / bd;
    n.x = pa.x + t * dx;
    n.y = pa.y + t * dy;
    setLL(n);
    touch(n);
  }
  giDirtyWays();
  BV++;
  changed();
}

function extract() {
  const n = selo();
  if (!n || sel.t != "n" || !need()) return;
  if (!has(n.t) || !inWaysList(n.id).length) {
    msg("select a tagged node that is part of a way");
    return;
  }
  const dx = 2 / (40075016 * Math.cos((n.lat * Math.PI) / 180)),
    c2 = mk(n.x + dx, n.y);
  begin();
  rec("n", n.id);
  rec("n", c2.id);
  c2.t = Object.assign({}, n.t);
  nodes.set(c2.id, c2);
  n.t = {};
  touch(n);
  changed();
  select("n", c2.id);
}

const setLL = (n) => {
  setPos(n, LAT(n.y), LON(n.x));
};

const inWaysList = (id) =>
  [...ways.values()].filter((w) => w.st != 3 && w.n.includes(id));

function endWay(n) {
  for (const w of ways.values()) {
    if (w.st == 3 || w.n.length < 2 || w.n[0] == w.n[w.n.length - 1]) continue;
    if (w.n[0] == n.id) return { w, start: 1 };
    if (w.n[w.n.length - 1] == n.id) return { w, start: 0 };
  }
  return null;
}

function copyTags() {
  const o = selo();
  if (!o || sel.t == "o") return;
  clip = Object.assign({}, o.t);
  msg("copied " + Object.keys(clip).length + " tags");
  rab();
}

function revTags(t) {
  const r = {},
    sw = {
      left: "right",
      right: "left",
      forward: "backward",
      backward: "forward",
    };
  for (const k in t) {
    const nk = k.replace(
      /:(left|right|forward|backward)(?=$|:)/g,
      (m, s) => ":" + sw[s],
    );
    let v = t[k];
    if (k == "incline") {
      if (v == "up") v = "down";
      else if (v == "down") v = "up";
      else if (/^-/.test(v)) v = v.slice(1);
      else if (/^\d/.test(v)) v = "-" + v;
    } else if (k == "direction" && (v == "forward" || v == "backward"))
      v = sw[v];
    r[nk] = v;
  }
  return r;
}

function reverse() {
  const w = selo();
  if (!w || sel.t != "w" || !need()) return;
  begin();
  rec("w", w.id);
  w.n = w.n.slice().reverse();
  w.t = revTags(w.t);
  touch(w);
  BV++;
  changed();
}

function split() {
  const n = selo();
  if (!n || sel.t != "n" || !need()) return;
  const ws = inWaysList(n.id).filter((w) => {
    const i = w.n.indexOf(n.id);
    return i > 0 && i < w.n.length - 1 && w.n[0] != w.n[w.n.length - 1];
  });
  if (!ws.length) {
    msg("split needs a middle node of an open way");
    return;
  }
  let skip = 0;
  begin();
  for (const w of ws) {
    if (rel.has("w" + w.id)) {
      skip++;
      continue;
    }
    const i = w.n.indexOf(n.id),
      id = nid--;
    rec("w", w.id);
    rec("w", id);
    ways.set(id, {
      id,
      v: 0,
      n: w.n.slice(i),
      t: Object.assign({}, w.t),
      st: 2,
    });
    w.n = w.n.slice(0, i + 1);
    touch(w);
  }
  BV++;
  changed();
  if (skip) msg("skipped " + skip + " way(s) that are in relations");
}

function disconnect() {
  const n = selo();
  if (!n || sel.t != "n" || !need()) return;
  const ws = inWaysList(n.id);
  if (ws.length < 2) {
    msg("node is not shared by multiple ways");
    return;
  }
  const dx = 2 / (40075016 * Math.cos((n.lat * Math.PI) / 180));
  begin();
  ws.slice(1).forEach((w, k) => {
    const c2 = mk(n.x + dx * (k + 1), n.y);
    rec("n", c2.id);
    nodes.set(c2.id, c2);
    rec("w", w.id);
    w.n = w.n.map((i) => (i == n.id ? c2.id : i));
    touch(w);
  });
  BV++;
  changed();
}

function cont() {
  const n = selo();
  if (!n || sel.t != "n" || !need()) return;
  const e = endWay(n);
  if (!e) {
    msg("select the end node of an open way");
    return;
  }
  setTool("way");
  draft = [{ n: n.id, x: n.x, y: n.y }];
  draft.cont = e;
  draw();
  msg("continue the line, enter finishes");
}

function straighten() {
  const w = selo();
  if (!w || sel.t != "w" || !need()) return;
  const ids = w.n;
  if (ids[0] == ids[ids.length - 1] || ids.length < 3) {
    msg("needs an open way with 3+ nodes");
    return;
  }
  if (ids.some((i) => !nodes.get(i))) {
    msg("load the whole way first");
    return;
  }
  const a = nodes.get(ids[0]),
    b = nodes.get(ids[ids.length - 1]);
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l = dx * dx + dy * dy;
  if (!l) {
    msg("endpoints coincide");
    return;
  }
  const use = new Map();
  ways.forEach((x) => {
    if (x.st != 3) x.n.forEach((i) => use.set(i, (use.get(i) || 0) + 1));
  });
  begin();
  rec("w", w.id);
  const keep = [ids[0]];
  for (let i = 1; i < ids.length - 1; i++) {
    const n = nodes.get(ids[i]);
    rec("n", n.id);
    if (!has(n.t) && use.get(n.id) == 1 && !rel.has("n" + n.id)) {
      rmN(n);
      continue;
    }
    const t = ((n.x - a.x) * dx + (n.y - a.y) * dy) / l;
    n.x = a.x + t * dx;
    n.y = a.y + t * dy;
    setLL(n);
    touch(n);
    keep.push(n.id);
  }
  keep.push(ids[ids.length - 1]);
  w.n = keep;
  touch(w);
  BV++;
  changed();
}

function circularize() {
  const w = selo();
  if (!w || sel.t != "w" || !need()) return;
  // an open way would silently lose its last node (it is cut off below), and
  // less than three corners cannot describe a circle at all
  if (w.n.length < 4 || w.n[0] != w.n[w.n.length - 1]) {
    msg("needs a closed way with 3+ nodes");
    return;
  }
  const ns = w.n.slice(0, -1).map((i) => nodes.get(i)),
    N = ns.length;
  if (ns.some((n) => !n)) {
    msg("load the whole way first");
    return;
  }
  let cx = 0,
    cy = 0;
  ns.forEach((n) => {
    cx += n.x;
    cy += n.y;
  });
  cx /= N;
  cy /= N;
  const R = ns.reduce((s, n) => s + Math.hypot(n.x - cx, n.y - cy), 0) / N;
  const th = ns.map((n) => Math.atan2(n.y - cy, n.x - cx));
  const dl = th.map((a, i) => {
    let d = th[(i + 1) % N] - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  });
  begin();
  rec("w", w.id);
  const out = [];
  ns.forEach((n, i) => {
    rec("n", n.id);
    n.x = cx + R * Math.cos(th[i]);
    n.y = cy + R * Math.sin(th[i]);
    setLL(n);
    touch(n);
    out.push(n.id);
    const m = Math.ceil(Math.abs(dl[i]) / (Math.PI / 9)) - 1;
    for (let k = 1; k <= m; k++) {
      const a = th[i] + (dl[i] * k) / (m + 1),
        c2 = mk(cx + R * Math.cos(a), cy + R * Math.sin(a));
      rec("n", c2.id);
      nodes.set(c2.id, c2);
      out.push(c2.id);
    }
  });
  out.push(out[0]);
  w.n = out;
  touch(w);
  giDirtyWays();
  BV++;
  changed();
}

function square() {
  const w = selo();
  if (!w || sel.t != "w" || !need()) return;
  // squaring an open way would treat its two ends as neighbours and leave the
  // last node behind, so require a closed ring like the menu does
  if (w.n.length < 5 || w.n[0] != w.n[w.n.length - 1]) {
    msg("needs a closed way with 4+ nodes");
    return;
  }
  const ids = w.n.slice(0, -1),
    ns = ids.map((i) => nodes.get(i)),
    N = ns.length;
  if (ns.some((n) => !n)) {
    msg("load the whole way first");
    return;
  }
  if (N < 4) {
    msg("needs 4+ nodes");
    return;
  }
  const lo = Math.cos((77 * Math.PI) / 180),
    hi = Math.cos((13 * Math.PI) / 180);
  const calc = (P) =>
    P.map((b, i) => {
      const a = P[(i + N - 1) % N],
        e = P[(i + 1) % N];
      const pl = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
        ql = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1;
      const p = [(a[0] - b[0]) / pl, (a[1] - b[1]) / pl],
        q = [(e[0] - b[0]) / ql, (e[1] - b[1]) / ql];
      const d = p[0] * q[0] + p[1] * q[1];
      return { d, ad: Math.abs(d), p, q, sc: 2 * Math.min(pl, ql) };
    });
  let Q = ns.map((n) => [n.x, n.y]);
  const c0 = calc(Q);
  if (c0.some((t) => t.ad >= lo && t.ad < hi)) {
    msg("corners are not close to square");
    return;
  }
  const st = c0.map((t) => t.ad >= hi);
  if (st.every(Boolean)) {
    msg("nothing to square");
    return;
  }
  for (let it = 0; it < 1000; it++) {
    const m = calc(Q);
    let score = 0;
    Q = Q.map((b, i) => {
      if (st[i]) return b;
      const t = m[i];
      score += t.ad;
      const v = [t.p[0] + t.q[0], t.p[1] + t.q[1]],
        lv = Math.hypot(v[0], v[1]);
      if (!lv) return b;
      const k = (0.1 * t.d * t.sc) / lv;
      return [b[0] + v[0] * k, b[1] + v[1] * k];
    });
    if (score < 1e-8) break;
  }
  for (let i = 0; i < N; i++) {
    if (!st[i]) continue;
    let j = (i + N - 1) % N,
      k = (i + 1) % N,
      g = 0;
    while (st[j] && g++ < N) j = (j + N - 1) % N;
    g = 0;
    while (st[k] && g++ < N) k = (k + 1) % N;
    const A = Q[j],
      B = Q[k],
      dx = B[0] - A[0],
      dy = B[1] - A[1],
      l = dx * dx + dy * dy || 1;
    const t = ((Q[i][0] - A[0]) * dx + (Q[i][1] - A[1]) * dy) / l;
    Q[i] = [A[0] + t * dx, A[1] + t * dy];
  }
  begin();
  ns.forEach((n, i) => {
    rec("n", n.id);
    n.x = Q[i][0];
    n.y = Q[i][1];
    setLL(n);
    touch(n);
  });
  giDirtyWays();
  BV++;
  changed();
}

let UNITS = localStorage.getItem("ut") == "i" ? "i" : "m";

const fm = (m) => {
  if (UNITS == "i") {
    const ft = m / 0.3048;
    return ft < 1000
      ? ft.toFixed(ft < 10 ? 1 : 0) + " ft"
      : (m / 1609.344).toFixed(2) + " mi";
  }
  return m < 1000
    ? m.toFixed(m < 10 ? 1 : 0) + " m"
    : (m / 1000).toFixed(2) + " km";
};

const fa = (a) => {
  if (UNITS == "i")
    return a < 4046.8564
      ? (a * 10.7639104).toFixed(0) + " ft2"
      : (a / 4046.8564).toFixed(2) + " ac";
  return a < 1e4 ? a.toFixed(0) + " m2" : (a / 1e4).toFixed(2) + " ha";
};

function connectDrop(n, x, y) {
  const h = hit(x, y, 0, n.id);
  if (!h) return;
  if (h.k == "s") {
    const w = h.o;
    rec("w", w.id);
    w.n.splice(h.i + 1, 0, n.id);
    touch(w);
    n.x = h.x;
    n.y = h.y;
    setLL(n);
    touch(n);
    BV++;
    buzz(10);
  } else if (h.k == "n" && n.st == 2 && !has(n.t)) {
    const t = h.o,
      mine = [...ways.values()].filter((w) => w.st != 3 && w.n.includes(n.id));
    for (const w of mine) {
      const i = w.n.indexOf(n.id);
      if (w.n[i - 1] == t.id || w.n[i + 1] == t.id) return;
    }
    for (const w of mine) {
      rec("w", w.id);
      w.n = w.n.map((i) => (i == n.id ? t.id : i));
      touch(w);
    }
    nodes.delete(n.id);
    BV++;
    buzz(10);
    if (sel && sel.t == "n" && sel.id == n.id) select("n", t.id);
  }
}

function mdist(a, b) {
  const R = 6371008.8,
    r = Math.PI / 180,
    x =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) *
        Math.cos(b.lat * r) *
        Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function wlen(w) {
  let s = 0;
  for (let i = 0; i < w.n.length - 1; i++) {
    const a = nodes.get(w.n[i]),
      b = nodes.get(w.n[i + 1]);
    if (a && b) s += mdist(a, b);
  }
  return s;
}

function warea(w) {
  const ns = w.n
    .slice(0, -1)
    .map((i) => nodes.get(i))
    .filter(Boolean);
  if (ns.length < 3) return 0;
  const k = (6371008.8 * Math.PI) / 180,
    c0 = Math.cos((ns[0].lat * Math.PI) / 180);
  const pt = (n) => [(n.lon - ns[0].lon) * k * c0, (n.lat - ns[0].lat) * k];
  let a = 0;
  for (let i = 0; i < ns.length; i++) {
    const p = pt(ns[i]),
      q = pt(ns[(i + 1) % ns.length]);
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

function meas(o) {
  if (o.n.length > 3 && o.n[0] == o.n[o.n.length - 1])
    return "area " + fa(warea(o)) + ", perimeter " + fm(wlen(o));
  return "length " + fm(wlen(o));
}

function joinCand(w) {
  if (w.st == 3 || w.n[0] == w.n[w.n.length - 1] || rel.has("w" + w.id))
    return null;
  for (const end of [1, 0]) {
    const nd = end ? w.n[w.n.length - 1] : w.n[0],
      ws = inWaysList(nd);
    if (ws.length != 2) continue;
    const o = ws.find((x) => x !== w);
    if (!o || o.n[0] == o.n[o.n.length - 1] || rel.has("w" + o.id)) continue;
    if (has(w.t) && has(o.t) && txt(w.t) != txt(o.t)) continue;
    const os = o.n[0] == nd,
      oe = o.n[o.n.length - 1] == nd;
    if (!os && !oe) continue;
    let n;
    if (end && os) n = w.n.concat(o.n.slice(1));
    else if (!end && oe) n = o.n.concat(w.n.slice(1));
    else {
      if (o.t.oneway || w.t.oneway) continue;
      const r = o.n.slice().reverse();
      n = end ? w.n.concat(r.slice(1)) : r.concat(w.n.slice(1));
    }
    return { o, n, node: nd };
  }
  return null;
}

function join() {
  const w = selo();
  if (!w || sel.t != "w" || !need()) return;
  const c2 = joinCand(w);
  if (!c2) {
    msg("nothing to join at the ends of this way");
    return;
  }
  const o = c2.o,
    keepO = o.id > 0 && (w.id < 0 || o.id < w.id),
    k = keepO ? o : w,
    d = keepO ? w : o;
  begin();
  rec("w", w.id);
  rec("w", o.id);
  k.n = c2.n;
  k.t = Object.assign({}, d.t, k.t);
  touch(k);
  if (d.id < 0) ways.delete(d.id);
  else d.st = 3;
  BV++;
  changed();
  select("w", k.id);
}
