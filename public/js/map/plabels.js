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

// plabels.js - low zoom place labels and country/state borders.
//
// the osm data itself only loads from z16, so the world view had no names at
// all. these are small vector tiles from versatiles' shortbread schema, which
// already carry english and local names for countries, states and cities. we
// decode only the label and boundary layers and draw them with the same
// hierarchy and collision rules as the on-data labels.

const PLURL = "https://tiles.versatiles.org/tiles/osm-vector/";
const PLT = new Map(); // "z/x/y" -> decoded tile
const PLQ = [];
const PLPEND = new Set();
const PLFAIL = new Map(); // "z/x/y" -> { n, tm }: failure count and retry timer
let PLACT = 0;

const plTD = new TextDecoder();

const plU = (b, p) => {
  let v = 0,
    s = 0,
    x;
  do {
    x = b[p++];
    v += (x & 127) * 2 ** s;
    s += 7;
  } while (x & 128);
  return [v, p];
};

function plFields(b) {
  const out = [];
  let p = 0;
  while (p < b.length) {
    let f, w;
    [f, p] = plU(b, p);
    w = f & 7;
    f = f >>> 3;
    if (w == 0) {
      let v;
      [v, p] = plU(b, p);
      out.push([f, w, v]);
    } else if (w == 2) {
      let n;
      [n, p] = plU(b, p);
      out.push([f, w, b.subarray(p, p + n)]);
      p += n;
    } else if (w == 1) {
      out.push([f, w, b.subarray(p, p + 8)]);
      p += 8;
    } else if (w == 5) {
      out.push([f, w, b.subarray(p, p + 4)]);
      p += 4;
    } else throw new Error("bad protobuf wire type");
  }
  return out;
}

function plValue(b) {
  for (const [f, w, v] of plFields(b)) {
    if (f == 1) return plTD.decode(v);
    if (f == 2)
      return new DataView(v.buffer, v.byteOffset).getFloat32(0, true);
    if (f == 3)
      return new DataView(v.buffer, v.byteOffset).getFloat64(0, true);
    if (f == 4 || f == 5) return v;
    if (f == 6) return (v >>> 1) ^ -(v & 1);
    if (f == 7) return !!v;
  }
  return null;
}

function plPacked(b) {
  const a = [];
  let p = 0;
  while (p < b.length) {
    let v;
    [v, p] = plU(b, p);
    a.push(v);
  }
  return a;
}

// mapbox vector tile geometry: a sequence of command integers, each followed
// by count pairs of zig-zag deltas. we only need the paths themselves.
function plGeom(g) {
  let x = 0,
    y = 0,
    i = 0,
    cur = null;
  const lines = [];
  while (i < g.length) {
    const c = g[i++],
      id = c & 7,
      n = c >> 3;
    if (id == 1) {
      for (let j = 0; j < n; j++) {
        x += (g[i] >>> 1) ^ -(g[i++] & 1);
        y += (g[i] >>> 1) ^ -(g[i++] & 1);
        cur = [[x, y]];
        lines.push(cur);
      }
    } else if (id == 2) {
      if (!cur) {
        cur = [];
        lines.push(cur);
      }
      for (let j = 0; j < n; j++) {
        x += (g[i] >>> 1) ^ -(g[i++] & 1);
        y += (g[i] >>> 1) ^ -(g[i++] & 1);
        cur.push([x, y]);
      }
    } else if (id != 7) break;
  }
  return lines;
}

function plDecode(buf, z, tx, ty) {
  const n = 1 << z,
    out = { z, x: tx, y: ty, places: [], blabels: [], lines: [] };
  for (const [f, w, lb] of plFields(buf)) {
    if (f != 3 || w != 2) continue;
    let name = "",
      extent = 4096,
      keys = [],
      vals = [],
      raw = [];
    for (const [f2, w2, v2] of plFields(lb)) {
      if (f2 == 1) name = plTD.decode(v2);
      else if (f2 == 3) keys.push(plTD.decode(v2));
      else if (f2 == 4) vals.push(plValue(v2));
      else if (f2 == 5) extent = v2;
      else if (f2 == 2) {
        if (
          name != "place_labels" &&
          name != "boundary_labels" &&
          name != "boundaries"
        )
          continue;
        let id = 0,
          tags = [],
          geom = [],
          type = 0;
        for (const [f3, w3, v3] of plFields(v2)) {
          if (f3 == 1) id = v3;
          else if (f3 == 2 && w3 == 2) tags = plPacked(v3);
          else if (f3 == 3) type = v3;
          else if (f3 == 4 && w3 == 2) geom = plPacked(v3);
        }
        if (tags.length) raw.push({ id, tags, geom, type });
      }
    }
    if (!raw.length) continue;
    const wx = (px) => (tx + px / extent) / n,
      wy = (py) => (ty + py / extent) / n,
      props = (fe) => {
        const o = {};
        for (let i = 0; i < fe.tags.length; i += 2)
          o[keys[fe.tags[i]]] = vals[fe.tags[i + 1]];
        return o;
      };
    if (name == "place_labels" || name == "boundary_labels") {
      for (const fe of raw) {
        if (!fe.geom.length) continue;
        const p = props(fe);
        if (!p.name) continue;
        let x = 0,
          y = 0,
          i = 0,
          c = 0,
          cnt = 0;
        // first MoveTo is the label anchor
        c = fe.geom[i++];
        cnt = c >> 3;
        if ((c & 7) != 1 || !cnt) continue;
        x += (fe.geom[i] >>> 1) ^ -(fe.geom[i++] & 1);
        y += (fe.geom[i] >>> 1) ^ -(fe.geom[i++] & 1);
        const rec = { id: fe.id, p, x: wx(x), y: wy(y) };
        if (name == "place_labels") out.places.push(rec);
        else out.blabels.push(rec);
      }
    } else {
      for (const fe of raw) {
        const p = props(fe),
          lvl = +p.admin_level;
        if (!lvl || p.maritime) continue;
        const paths = plGeom(fe.geom);
        for (const path of paths) {
          if (path.length < 2) continue;
          const pts = new Float64Array(path.length * 2);
          for (let i = 0; i < path.length; i++) {
            pts[i * 2] = (tx + path[i][0] / extent) / n;
            pts[i * 2 + 1] = (ty + path[i][1] / extent) / n;
          }
          out.lines.push({ lvl, pts });
        }
      }
    }
  }
  return out;
}

// the backoff timer belongs to one tile. when it fires, clear the timer flag
// before refreshing so that tile can be requested again; without that, the
// retry would either never run or be skipped forever by plRefresh.
function plRetry(k) {
  const f = PLFAIL.get(k);
  if (!f) return;
  f.tm = 0;
  plRefresh();
}

function plPump() {
  while (PLACT < 4 && PLQ.length) {
    const k = PLQ.shift(),
      [z, x, y] = k.split("/").map(Number);
    PLACT++;
    plLoad(k, z, x, y).finally(() => {
      PLACT--;
      PLPEND.delete(k);
      plPump();
    });
  }
}

async function plLoad(k, z, x, y) {
  const ctl = new AbortController(),
    to = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(PLURL + z + "/" + x + "/" + y, {
      signal: ctl.signal,
      mode: "cors",
      credentials: "omit",
    });
    if (!r.ok) throw new Error("labels " + r.status);
    const buf = await r.arrayBuffer();
    PLT.set(k, plDecode(new Uint8Array(buf), z, x, y));
    const f = PLFAIL.get(k);
    if (f && f.tm) clearTimeout(f.tm);
    PLFAIL.delete(k);
    if (PLT.size > 80) {
      for (const old of PLT.keys()) {
        PLT.delete(old);
        if (PLT.size <= 60) break;
      }
    }
    draw();
  } catch (e) {
    // retry with a backoff that tops out at five minutes, forever. a short
    // wifi or tile-server outage used to mark the tile as permanently failed,
    // which left blank labels until the page was reloaded.
    const f = PLFAIL.get(k),
      n = f ? f.n : 0;
    if (f && f.tm) clearTimeout(f.tm);
    PLT.delete(k);
    const wait = Math.min(300000, 15000 * (n + 1));
    PLFAIL.set(k, { n: n + 1, tm: setTimeout(() => plRetry(k), wait) });
    if (PLFAIL.size > 400) {
      const [old, v] = PLFAIL.entries().next().value;
      clearTimeout(v.tm);
      PLFAIL.delete(old);
    }
  } finally {
    clearTimeout(to);
  }
}

// pick a tile zoom roughly one level below the view, so there are usually only
// a dozen small tiles to fetch, but still enough detail for the labels of that
// scale. never below z2: z1 has no place or boundary labels at all.
function plTiles() {
  if (!L.l) return null;
  if (V.z >= 16.5) return null;
  // at z3 use z3 tiles (more countries than the very sparse z2 set), then
  // stay one level behind the view so a screen is only a dozen small tiles
  const tz = Math.max(
      2,
      Math.min(10, Math.floor(V.z) - (V.z >= 4 ? 1 : 0)),
    ),
    n = 1 << tz,
    S = 256 * 2 ** V.z,
    x0 = V.x - CW / 2 / S,
    x1 = V.x + CW / 2 / S,
    y0 = V.y - CH / 2 / S,
    y1 = V.y + CH / 2 / S;
  let tx0 = Math.floor(x0 * n),
    tx1 = Math.floor(x1 * n),
    ty0 = Math.floor(y0 * n),
    ty1 = Math.floor(y1 * n);
  tx0 = Math.max(0, Math.min(n - 1, tx0));
  tx1 = Math.max(0, Math.min(n - 1, tx1));
  ty0 = Math.max(0, Math.min(n - 1, ty0));
  ty1 = Math.max(0, Math.min(n - 1, ty1));
  return { tz, tx0, tx1, ty0, ty1 };
}

function plRefresh() {
  const r = plTiles();
  if (!r) return;
  const { tz, tx0, tx1, ty0, ty1 } = r;
  for (let x = tx0; x <= tx1; x++)
    for (let y = ty0; y <= ty1; y++) {
      const k = tz + "/" + x + "/" + y;
      // an active failure timer is the retry. panning used to ignore the
      // backoff and refetch every failed tile on every refresh.
      if (PLT.has(k) || PLPEND.has(k) || (PLFAIL.get(k) || {}).tm) continue;
      PLPEND.add(k);
      PLQ.push(k);
    }
  plPump();
}

function plow(S, ox, oy) {
  if (!L.l) return;
  if (V.z >= 16.5 || !PLT.size) return;
  const r = plTiles();
  if (!r) return;
  const tz = r.tz,
    n = 1 << tz,
    x0 = V.x - CW / 2 / S,
    x1 = V.x + CW / 2 / S,
    y0 = V.y - CH / 2 / S,
    y1 = V.y + CH / 2 / S,
    bg = dm ? "#000" : "#fff",
    fg = dm ? "#fff" : "#222",
    grid = new Map(),
    GB = 64;
  const free = (x, y, w, h) => {
    const gx0 = Math.floor(x / GB),
      gx1 = Math.floor((x + w) / GB),
      gy0 = Math.floor(y / GB),
      gy1 = Math.floor((y + h) / GB);
    for (let gx = gx0; gx <= gx1; gx++)
      for (let gy = gy0; gy <= gy1; gy++) {
        const a = grid.get(gx + "," + gy);
        if (!a) continue;
        for (const b of a)
          if (x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1])
            return false;
      }
    const box = [x, y, w, h];
    for (let gx = gx0; gx <= gx1; gx++)
      for (let gy = gy0; gy <= gy1; gy++) {
        const k = gx + "," + gy;
        let a = grid.get(k);
        if (!a) grid.set(k, (a = []));
        a.push(box);
      }
    return true;
  };
  const paint = (s, x, y, col, px) => {
    useFont(px);
    g.lineWidth = Math.max(3, px * 0.18);
    g.fillStyle = col;
    g.strokeStyle = bg;
    g.strokeText(s, x, y);
    g.fillText(s, x, y);
  };
  const stacked = (t, x, y, px) => {
    const a = enName(t),
      b = localName(t),
      sub = b ? Math.max(9, Math.round(px * 0.7)) : 0,
      w = Math.max(textW(a, px), sub ? textW(b, sub) : 0),
      h = (sub ? px + sub : px) + 2;
    if (!free(x - w / 2 - 2, y - h / 2, w + 4, h)) return;
    if (sub) {
      paint(a, x, y - sub * 0.5, fg, px);
      paint(b, x, y + px * 0.5, fg, sub);
    } else paint(a, x, y, fg, px);
  };
  fpx = 0;
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  // country and state borders. the loaded osm geometry takes over at high
  // zoom; these only fill the empty world view.
  const maxLvl = V.z < 6 ? 2 : V.z < 9 ? 4 : V.z < 12 ? 6 : 8;
  const ci = dm ? 0 : 1;
  g.strokeStyle = CL.d[ci];
  g.lineWidth = dm ? 1.6 : 1.5;
  g.setLineDash([5, 4]);
  g.beginPath();
  for (const t of PLT.values()) {
    if (!t || t.z != tz || !t.lines.length) continue;
    const tx = t.x / n,
      ty = t.y / n,
      tw = 1 / n;
    if (tx + tw < x0 || tx > x1 || ty + tw < y0 || ty > y1) continue;
    for (const l of t.lines) {
      if (l.lvl > maxLvl) continue;
      const a = l.pts;
      for (let i = 0; i < a.length; i += 2) {
        const px = a[i] * S + ox,
          py = a[i + 1] * S + oy;
        if (i) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
    }
  }
  g.stroke();
  g.setLineDash([]);
  // gather everything that could be visible, then draw the big things first so
  // a country wins a collision against a city
  const cand = [];
  const seen = new Set();
  for (const t of PLT.values()) {
    if (!t || t.z != tz) continue;
    const tx = t.x / n,
      ty = t.y / n,
      tw = 1 / n;
    if (tx + tw < x0 || tx > x1 || ty + tw < y0 || ty > y1) continue;
    for (const f of t.blabels) {
      const k = "b" + f.id;
      if (f.id && seen.has(k)) continue;
      if (f.id) seen.add(k);
      const t2 = {
        name: f.p.name,
        "name:en": f.p.name_en,
        admin_level: f.p.admin_level,
        boundary: "administrative",
      };
      const ps = pstyle(t2);
      if (!ps || V.z < ps[0]) continue;
      // the world view has room for a lot of country names, but not at the
      // same size as the state names shown once you zoom in
      const sz = ps[1] * (t2.admin_level == 2 && V.z < 4 ? 0.82 : 1);
      cand.push([sz, t2, f.x, f.y, +f.p.way_area || 0]);
    }
    for (const f of t.places) {
      const k = "p" + f.id;
      if (f.id && seen.has(k)) continue;
      if (f.id) seen.add(k);
      const place = f.p.kind,
        ps = PLR[place];
      if (!ps || V.z < ps[0]) continue;
      cand.push([
        ps[1],
        { name: f.p.name, "name:en": f.p.name_en, place },
        f.x,
        f.y,
        +f.p.population || 0,
      ]);
    }
  }
  cand.sort((a, b) => b[0] - a[0] || b[4] - a[4]);
  for (const [s, t, x, y] of cand) {
    const px = x * S + ox,
      py = y * S + oy;
    if (px < -80 || px > CW + 80 || py < -40 || py > CH + 40) continue;
    stacked(t, px, py, Math.max(9, Math.round(LSZ * s)));
  }
  g.restore();
}

if ($("ll").checked) L.l = 1;

$("ll").addEventListener("change", () => {
  if (L.l) plRefresh();
  draw();
});
