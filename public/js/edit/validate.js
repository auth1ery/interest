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

function cellsOf(a, b, cell) {
  const fx0 = a.x / cell,
    fy0 = a.y / cell,
    fx1 = b.x / cell,
    fy1 = b.y / cell;
  let cx = Math.floor(fx0),
    cy = Math.floor(fy0);
  const ex = Math.floor(fx1),
    ey = Math.floor(fy1);
  if (cx === ex && cy === ey) return [cx + ":" + cy];
  if (Math.abs(ex - cx) + Math.abs(ey - cy) > 256) return null;
  if (Math.abs(ex - cx) <= 1 || Math.abs(ey - cy) <= 1) {
    const x0 = Math.min(cx, ex),
      x1 = Math.max(cx, ex),
      y0 = Math.min(cy, ey),
      y1 = Math.max(cy, ey),
      r = [];
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) r.push(x + ":" + y);
    return r;
  }
  const dx = fx1 - fx0,
    dy = fy1 - fy0,
    sx = dx > 0 ? 1 : -1,
    sy = dy > 0 ? 1 : -1,
    tdx = Math.abs(1 / dx),
    tdy = Math.abs(1 / dy);
  let tmx = (dx > 0 ? cx + 1 - fx0 : fx0 - cx) * tdx,
    tmy = (dy > 0 ? cy + 1 - fy0 : fy0 - cy) * tdy;
  const r = [cx + ":" + cy];
  let steps = 0;
  while ((cx !== ex || cy !== ey) && steps++ < 1024) {
    if (Math.abs(tmx - tmy) < 1e-9) {
      r.push(cx + sx + ":" + cy, cx + ":" + (cy + sy));
      tmx += tdx;
      tmy += tdy;
      cx += sx;
      cy += sy;
    } else if (tmx < tmy) {
      tmx += tdx;
      cx += sx;
    } else {
      tmy += tdy;
      cy += sy;
    }
    r.push(cx + ":" + cy);
  }
  // running out of steps means the walk stopped somewhere in the middle: the
  // list is incomplete, so call it unwalkable and let the caller compare the
  // segment with everything instead of trusting a partial set of cells
  if (cx !== ex || cy !== ey) return null;
  return r;
}

function validate(all) {
  if (!all && !pending()) return [];
  const out = [],
    CAP = 300,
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
    longSegs = [],
    edSegs = [],
    use = new Map();
  ws.forEach((w) =>
    new Set(w.n).forEach((i) => use.set(i, (use.get(i) || 0) + 1)),
  );
  const hasEdW = all || ws.some((w) => lcls(w) && isEd(w));
  if (hasEdW) {
    for (const w of ws) {
      if (!lcls(w)) continue;
      const wEd = !all && isEd(w);
      for (let i = 0; i < w.n.length - 1; i++) {
        const a = nodes.get(w.n[i]),
          b = nodes.get(w.n[i + 1]),
          idx = segs.length,
          cs = cellsOf(a, b, cell);
        segs.push({ a, b, w, i, cs });
        if (wEd) edSegs.push(idx);
        if (!cs) {
          longSegs.push(idx);
          continue;
        }
        for (const k of cs) {
          let l = grid.get(k);
          if (!l) grid.set(k, (l = []));
          l.push(idx);
        }
      }
    }
    const seen = new Set(),
      checkPair = (i1, i2) => {
        if (out.length >= CAP) return;
        const key = i1 < i2 ? i1 + "|" + i2 : i2 + "|" + i1;
        if (seen.has(key)) return;
        seen.add(key);
        const s1 = segs[i1],
          s2 = segs[i2],
          w1 = s1.w,
          w2 = s2.w;
        if (lcls(w1) != lcls(w2) || lyr(w1) != lyr(w2)) return;
        if (
          Math.max(s1.a.x, s1.b.x) < Math.min(s2.a.x, s2.b.x) ||
          Math.min(s1.a.x, s1.b.x) > Math.max(s2.a.x, s2.b.x) ||
          Math.max(s1.a.y, s1.b.y) < Math.min(s2.a.y, s2.b.y) ||
          Math.min(s1.a.y, s1.b.y) > Math.max(s2.a.y, s2.b.y)
        )
          return;
        const a1 = w1.n[s1.i],
          b1 = w1.n[s1.i + 1],
          a2 = w2.n[s2.i],
          b2 = w2.n[s2.i + 1];
        if (a1 == a2 || a1 == b2 || b1 == a2 || b1 == b2) return;
        const p = xing(s1.a, s1.b, s2.a, s2.b);
        if (!p) return;
        out.push({
          m:
            w1 === w2
              ? t("val.self_intersection", { way: title(w1, "way") })
              : t("val.crossing", {
                  a: title(w1, "way"),
                  b: title(w2, "way"),
                }),
          ik: 0,
          t: "w",
          id: w1.id,
          x: p[0],
          y: p[1],
        });
      };
    if (all) {
      for (const lst of grid.values()) {
        if (out.length >= CAP) break;
        for (let j = 0; j < lst.length && out.length < CAP; j++)
          for (let k = j + 1; k < lst.length && out.length < CAP; k++)
            checkPair(lst[j], lst[k]);
      }
      for (const si of longSegs) {
        if (out.length >= CAP) break;
        for (let sj = 0; sj < segs.length && out.length < CAP; sj++)
          if (si !== sj) checkPair(si, sj);
      }
    } else {
      for (const si of edSegs) {
        if (out.length >= CAP) break;
        const cs = segs[si].cs;
        if (!cs) {
          for (let sj = 0; sj < segs.length && out.length < CAP; sj++)
            if (si !== sj) checkPair(si, sj);
          continue;
        }
        for (const k of cs) {
          for (const sj of grid.get(k) || []) {
            if (si !== sj) checkPair(si, sj);
            if (out.length >= CAP) break;
          }
          if (out.length >= CAP) break;
        }
        for (const sj of longSegs) {
          if (si !== sj) checkPair(si, sj);
          if (out.length >= CAP) break;
        }
      }
    }
  }
  const thr = 1.5 / mpu(LAT(V.y)),
    hws = ws.filter((w) => lcls(w) == "h");
  if (hasEdW) {
    for (const w of hws) {
      if (out.length >= CAP) break;
      if (w.n[0] == w.n[w.n.length - 1] || (!all && !isEd(w))) continue;
      for (const id of [w.n[0], w.n[w.n.length - 1]]) {
        if (out.length >= CAP) break;
        const n = nodes.get(id);
        if (use.get(id) != 1 || n.t.barrier || n.t.noexit) continue;
        const cx = Math.floor(n.x / cell),
          cy = Math.floor(n.y / cell);
        let best = null,
          bd = thr * thr;
        const testSeg = (si) => {
          const s = segs[si];
          if (s.w === w || lcls(s.w) != "h" || lyr(s.w) != lyr(w)) return;
          const r = sd(n.x, n.y, s.a.x, s.a.y, s.b.x, s.b.y);
          if (r[0] < bd) {
            bd = r[0];
            best = s;
          }
        };
        for (let x = cx - 1; x <= cx + 1; x++)
          for (let y = cy - 1; y <= cy + 1; y++)
            for (const si of grid.get(x + ":" + y) || []) testSeg(si);
        for (const si of longSegs) testSeg(si);
        if (best)
          out.push({
            m: t("val.almost_junction", {
              a: title(w, "way"),
              b: title(best.w, "way"),
            }),
            ik: 1,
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
      if (out.length >= CAP) break;
      if (sw.has(w0.id) || (!all && !isEd(w0))) continue;
      const comp = [],
        q = [w0];
      sw.add(w0.id);
      while (q.length) {
        const w = q.pop();
        comp.push(w);
        for (const i of w.n)
          for (const o of byNode.get(i) || [])
            if (!sw.has(o.id)) {
              sw.add(o.id);
              q.push(o);
            }
      }
      if (comp.length <= VAL.island && (all || comp.some(isEd))) {
        const n = nodes.get(w0.n[0]);
        out.push({
          m: t("val.disconnected", {
            n: comp.length,
            way: title(w0, "way"),
          }),
          ik: 1,
          t: "w",
          id: w0.id,
          x: n.x,
          y: n.y,
        });
      }
    }
  }
  const dc = 0.1 / mpu(LAT(V.y)),
    dc2 = dc * dc,
    dk = new Map(), // floor cell -> clusters whose first node sits in it
    dcls = [],
    usedN = new Set();
  ws.forEach((w) => w.n.forEach((i) => usedN.add(i)));
  // floor cells plus a distance test: rounding to one cell missed pairs that
  // sat a few centimetres apart on opposite sides of a cell boundary
  nodes.forEach((n) => {
    if (n.st == 3 || !(usedN.has(n.id) || has(n.t))) return;
    const cx = Math.floor(n.x / dc),
      cy = Math.floor(n.y / dc);
    let cl = null;
    for (let x = cx - 1; x <= cx + 1 && !cl; x++)
      for (let y = cy - 1; y <= cy + 1 && !cl; y++) {
        const l = dk.get(x + ":" + y);
        if (!l) continue;
        for (const c of l)
          if ((c[0].x - n.x) ** 2 + (c[0].y - n.y) ** 2 <= dc2) {
            cl = c;
            break;
          }
      }
    if (cl) cl.push(n);
    else {
      cl = [n];
      dcls.push(cl);
      const k = cx + ":" + cy,
        l = dk.get(k);
      if (l) l.push(cl);
      else dk.set(k, [cl]);
    }
  });
  for (const l of dcls) {
    if (out.length >= CAP) break;
    if (l.length < 2 || (!all && !l.some((n) => n.st))) continue;
    out.push({
      m: t("val.duplicate", { n: l.length }),
      ik: 0,
      t: "n",
      id: l[0].id,
      x: l[0].x,
      y: l[0].y,
    });
  }
  if (hasEdW) {
    for (const w of ws) {
      if (out.length >= CAP) break;
      const cl = lcls(w);
      if ((cl != "h" && cl != "r") || (!all && !isEd(w))) continue;
      for (let i = 1; i < w.n.length - 1 && out.length < CAP; i++) {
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
          (Math.acos(
            Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb))),
          ) *
            180) /
          Math.PI;
        if (ang < 20)
          out.push({
            m: t("val.sharp", {
              angle: ang.toFixed(0),
              way: title(w, "way"),
            }),
            ik: 2,
            t: "n",
            id: c0.id,
            x: c0.x,
            y: c0.y,
          });
      }
    }
  }
  return out;
}

const VB = { sig: "", t: 0 };

const ikind = (it) => it.ik;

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
  e.textContent = t("val.badge", { n });
  if (pcur == "vl") rvl();
}

function rvl() {
  const d = $("pvl");
  d.textContent = "";
  d.append(
    el("b", { textContent: t("val.issues") + " " }),
    el("button", { textContent: t("val.check_edits"), onclick: () => vrun(0) }),
    el("button", { textContent: t("val.check_all"), onclick: () => vrun(1) }),
    el("br"),
    t(VAL.all ? "val.summary_all" : "val.summary_edits", {
      n: VAL.list.length,
    }),
  );
  const by = [[], [], []];
  VAL.list.forEach((it) => by[ikind(it)].push(it));
  ["val.group_likely", "val.group_look", "val.group_minor"].forEach((h, i) => {
    if (!by[i].length) return;
    d.append(
      el("div", {
        className: "head",
        textContent: t(h) + " (" + by[i].length + ")",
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
    el("b", { textContent: t("val.validator") + " " }),
    el("button", {
      textContent: VAL.list.length
        ? t("val.badge", { n: VAL.list.length })
        : t("val.open"),
      onclick: () => openPane("vl"),
    }),
  );
}

function goIssue(it) {
  jump(LAT(it.y), LON(it.x), Math.max(V.z, 19));
  select(it.t, it.id);
}
