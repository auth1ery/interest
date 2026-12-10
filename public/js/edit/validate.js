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

// cell keys are packed into one number instead of "x:y" strings: the crossing
// and duplicate grids hash hundreds of thousands of lookups per run, and every
// string key there is an allocation. even a packing collision would only put
// two unrelated cells in one bucket, where the caller's own bbox/distance test
// still rejects the pair, so results are the same as with strings.
const VK = 4194304, // 2^22, wider than any cell coordinate can get
  vkey = (x, y) => x * VK + y;

function cellsOf(a, b, cell) {
  const fx0 = a.x / cell,
    fy0 = a.y / cell,
    fx1 = b.x / cell,
    fy1 = b.y / cell;
  let cx = Math.floor(fx0),
    cy = Math.floor(fy0);
  const ex = Math.floor(fx1),
    ey = Math.floor(fy1);
  if (cx === ex && cy === ey) return [vkey(cx, cy)];
  if (Math.abs(ex - cx) + Math.abs(ey - cy) > 256) return null;
  if (Math.abs(ex - cx) <= 1 || Math.abs(ey - cy) <= 1) {
    const x0 = Math.min(cx, ex),
      x1 = Math.max(cx, ex),
      y0 = Math.min(cy, ey),
      y1 = Math.max(cy, ey),
      r = [];
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) r.push(vkey(x, y));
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
  const r = [vkey(cx, cy)];
  let steps = 0;
  while ((cx !== ex || cy !== ey) && steps++ < 1024) {
    if (Math.abs(tmx - tmy) < 1e-9) {
      r.push(vkey(cx + sx, cy), vkey(cx, cy + sy));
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
    r.push(vkey(cx, cy));
  }
  // running out of steps means the walk stopped somewhere in the middle: the
  // list is incomplete, so call it unwalkable and let the caller compare the
  // segment with everything instead of trusting a partial set of cells
  if (cx !== ex || cy !== ey) return null;
  return r;
}

// fixes run from the validator panel, possibly on an object that is not the
// current selection, so each one looks its objects up again by id
// squared world distance. the intersection point is computed from the same
// endpoints, so an unchanged way is exact to float precision (~1e-32).
const VEPS = 1e-16;

function nearIdx(w, x, y) {
  let bi = -1,
    bd = Infinity,
    bx = 0,
    by = 0;
  for (let i = 0; i < w.n.length - 1; i++) {
    const a = nodes.get(w.n[i]),
      b = nodes.get(w.n[i + 1]);
    if (!a || !b) continue;
    const r = sd(x, y, a.x, a.y, b.x, b.y);
    if (r[0] < bd) {
      bd = r[0];
      bi = i;
      bx = r[1];
      by = r[2];
    }
  }
  return bi < 0 ? null : { i: bi, d: bd, x: bx, y: by };
}

function fixCross(id1, id2, x, y) {
  if (!need()) return;
  const w1 = ways.get(id1),
    w2 = ways.get(id2);
  if (!w1 || !w2 || w1.st == 3 || w2.st == 3 || id1 == id2) {
    msg(t("val.fix_gone"));
    return;
  }
  const s1 = nearIdx(w1, x, y),
    s2 = nearIdx(w2, x, y);
  if (!s1 || !s2 || s1.d > VEPS || s2.d > VEPS) {
    msg(t("val.fix_gone"));
    return;
  }
  const n = mk(x, y);
  snap([
    ["n", n.id],
    ["w", w1.id],
    ["w", w2.id],
  ]);
  nodes.set(n.id, n);
  w1.n.splice(s1.i + 1, 0, n.id);
  w2.n.splice(s2.i + 1, 0, n.id);
  touch(w1);
  touch(w2);
  BV++;
  changed();
  vrun(VAL.all);
  msg(t("val.fixed"));
}

function fixJoin(id, wid) {
  if (!need()) return;
  const n = nodes.get(id),
    w = ways.get(wid);
  if (!n || !w || n.st == 3 || w.st == 3 || n.lat === undefined) {
    msg(t("val.fix_gone"));
    return;
  }
  if (w.n.includes(id)) {
    msg(t("val.fix_gone"));
    return;
  }
  const s = nearIdx(w, n.x, n.y),
    thr = 1.5 / mpu(n.lat);
  if (!s || s.d > thr * thr) {
    msg(t("val.fix_gone"));
    return;
  }
  snap([
    ["n", id],
    ["w", wid],
  ]);
  w.n.splice(s.i + 1, 0, id);
  n.x = s.x;
  n.y = s.y;
  setLL(n);
  touch(n);
  touch(w);
  BV++;
  changed();
  vrun(VAL.all);
  msg(t("val.fixed"));
}

function fixDup(ids) {
  if (!need()) return;
  const live = ids.filter((i) => {
    const n = nodes.get(i);
    return n && n.st != 3;
  });
  if (live.length < 2) {
    msg(t("val.fix_gone"));
    return;
  }
  mergeNodes(live);
  vrun(VAL.all);
  msg(t("val.fixed"));
}

// a point to centre a validator row on. relations only look at node and way
// members, so a nested loop between relations can never recurse forever.
function objPos(kind, o) {
  if (kind == "n") return Number.isFinite(o.x) ? [o.x, o.y] : null;
  if (kind == "w") {
    for (const i of o.n) {
      const n = nodes.get(i);
      if (n) return [n.x, n.y];
    }
    return null;
  }
  for (const m of o.m || []) {
    if (m.type != "node" && m.type != "way") continue;
    const x = store(m.type[0]).get(m.ref),
      p = x ? objPos(m.type[0], x) : null;
    if (p) return p;
  }
  return null;
}

// chains the members of a multipolygon the same way rbuild does, but keeps
// whatever does not close so the validator can say why nothing renders
function relRingsInfo(r) {
  const segs = [[], []];
  for (const m of r.m) {
    if (m.type != "way") continue;
    const w = ways.get(m.ref);
    if (!w || w.st == 3 || w.n.some((i) => !nodes.has(i))) return null;
    segs[m.role == "inner" ? 1 : 0].push(w.n.slice());
  }
  const res = { outer: [], inner: [], open: [] };
  segs.forEach((ss, k) => {
    while (ss.length) {
      let ring = ss.shift(),
        ok = 1;
      while (ring[0] != ring[ring.length - 1]) {
        const e = ring[ring.length - 1],
          i = ss.findIndex((s) => s[0] == e || s[s.length - 1] == e);
        if (i < 0) {
          ok = 0;
          break;
        }
        const s = ss.splice(i, 1)[0];
        if (s[0] != e) s.reverse();
        ring = ring.concat(s.slice(1));
      }
      if (!ok || ring.length < 4) res.open.push(ring);
      else (k ? res.inner : res.outer).push(ring);
    }
  });
  return res;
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
  // one scratch set for the whole pass: a fresh Set per way is an allocation
  // per way, and ways normally repeat no node at all
  const dedupe = new Set();
  ws.forEach((w) => {
    dedupe.clear();
    for (const i of w.n) {
      if (dedupe.has(i)) continue;
      dedupe.add(i);
      use.set(i, (use.get(i) || 0) + 1);
    }
  });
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
      // pair identity as a number: the string form allocated for every pair the
      // grid hands over, which is most of the cost of a check over a dense
      // area. (i1,i2) -> i1*n+i2 is unique for indices below n.
      sbase = segs.length + 1,
      checkPair = (i1, i2) => {
        if (out.length >= CAP) return;
        const key = i1 < i2 ? i1 * sbase + i2 : i2 * sbase + i1;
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
        const it = {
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
        };
        // a self-intersection would need the way split in two, not one node
        // inserted twice, so it gets no fix
        if (w1 !== w2) it.fix = () => fixCross(w1.id, w2.id, p[0], p[1]);
        out.push(it);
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
            for (const si of grid.get(vkey(x, y)) || []) testSeg(si);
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
            fix: () => fixJoin(id, best.w.id),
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
  // a cluster is only reported when one of its nodes is part of the upload,
  // so with no edited node at all the whole scan below cannot produce anything.
  // the quick pass that finds that out is a plain compare per node.
  let needDup = !!all;
  if (!needDup)
    for (const n of nodes.values())
      if (n.st && n.st != 3) {
        needDup = 1;
        break;
      }
  if (needDup) ws.forEach((w) => w.n.forEach((i) => usedN.add(i)));
  // floor cells plus a distance test: rounding to one cell missed pairs that
  // sat a few centimetres apart on opposite sides of a cell boundary
  if (needDup)
    nodes.forEach((n) => {
      if (n.st == 3 || !(usedN.has(n.id) || has(n.t))) return;
      const cx = Math.floor(n.x / dc),
        cy = Math.floor(n.y / dc);
      let cl = null;
      for (let x = cx - 1; x <= cx + 1 && !cl; x++)
        for (let y = cy - 1; y <= cy + 1 && !cl; y++) {
          const l = dk.get(vkey(x, y));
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
        const k = vkey(cx, cy),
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
      fix: () => fixDup(l.map((n) => n.id)),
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
  // tag problems used to be invisible until the object was selected. they
  // only need to be checked on objects that are actually part of the upload,
  // so every validator run covers edited objects without drowning in the
  // untagged nodes of the loaded basemap.
  if (out.length < CAP) {
    const tag = (kind, o) => {
      // untagged nodes and ways are covered by check() on upload. an untagged
      // edited relation still needs its missing type pointed out.
      if (out.length >= CAP || !o.st || o.st == 3) return;
      if (!has(o.t) && kind != "r") return;
      const p = objPos(kind, o);
      if (!p) return;
      for (const i of issues(o, kind)) {
        if (out.length >= CAP) break;
        const it = {
          m: i.m,
          ik: i.ik == null ? 1 : i.ik,
          t: kind,
          id: o.id,
          x: p[0],
          y: p[1],
        };
        if (i.rule)
          it.fix = () => {
            const cur = store(kind).get(o.id);
            if (!cur || cur.st == 3) return;
            applyFix(cur, i, kind);
            vrun(VAL.all);
          };
        out.push(it);
      }
    };
    nodes.forEach((o) => tag("n", o));
    ways.forEach((o) => tag("w", o));
    rels.forEach((o) => tag("r", o));
  }

  // rbuild drops rings that do not close without a word, and a multipolygon
  // with no outer renders nothing at all. say so instead, for edited
  // relations always and for every loaded one in a full check.
  if (out.length < CAP)
    rels.forEach((r) => {
      if (out.length >= CAP || r.st == 3) return;
      if (!all && !r.st) return;
      if (r.t.type != "multipolygon") return;
      const info = relRingsInfo(r),
        p = objPos("r", r);
      if (!info || !p) return;
      if (!info.outer.length)
        out.push({
          m: t("val.no_outer"),
          ik: 0,
          t: "r",
          id: r.id,
          x: p[0],
          y: p[1],
        });
      for (const ring of info.open) {
        if (out.length >= CAP) break;
        const n = nodes.get(ring[0]);
        out.push({
          m: t("val.open_ring"),
          ik: 1,
          t: "r",
          id: r.id,
          x: n ? n.x : p[0],
          y: n ? n.y : p[1],
        });
      }
      for (const ring of info.inner) {
        if (out.length >= CAP) break;
        const n = nodes.get(ring[0]);
        if (!n) continue;
        if (
          !info.outer.some((og) =>
            pip(
              [n.x, n.y],
              og.map((i) => nodes.get(i)),
            ),
          )
        )
          out.push({
            m: t("val.inner_outside"),
            ik: 1,
            t: "r",
            id: r.id,
            x: n.x,
            y: n.y,
          });
      }
    });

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

// the deprecation list arrives after the first check. refresh whichever kind
// of list is currently on screen without forcing a full scan on edits only.
function vdep() {
  if (VAL.all) vrun(1);
  else vrefresh();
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
    by[i].slice(0, 100).forEach((it) => {
      const row = el(
        "div",
        null,
        el("button", {
          textContent: it.m.slice(0, 70),
          onclick: () => goIssue(it),
        }),
      );
      if (it.fix)
        row.append(
          el("button", {
            textContent: t("val.fix"),
            title: t("val.fix_hint"),
            onclick: () => it.fix(),
          }),
        );
      d.append(row);
    });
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
