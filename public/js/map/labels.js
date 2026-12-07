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

// labels.js - labels, arrows, points of interest

function poi(t) {
  if (t.amenity) {
    const a = t.amenity;
    return [
      (a == "place_of_worship" && MKR[t.religion]) || MKA[a] || "circle",
      "#c60",
    ];
  }
  if (t.shop) return [MKS[t.shop] || "shop", "#a0a"];
  if (t.tourism) return [MKT[t.tourism] || "information", "#07a"];
  if (t.leisure) {
    const l = t.leisure;
    return [
      (l == "pitch" ? MKP[t.sport] || "pitch" : MKL[l]) || "pitch",
      "#080",
    ];
  }
  if (t.highway == "bus_stop") return ["bus", "#06c"];
  if (t.railway == "tram_stop") return ["rail-light", "#06c"];
  if (/^(station|halt)$/.test(t.railway || "")) return ["rail", "#06c"];
  if (t.emergency) return [MKE[t.emergency] || "danger", "#c00"];
  if (t.historic) return [MKH[t.historic] || "historic", "#840"];
  if (t.natural == "peak") return ["mountain", "#840"];
  if (t.natural == "tree") return ["park-alt1", "#080"];
  return null;
}

const twCache = new Map();

// poi markers are the same few glyph/colour pairs over and over. drawing them
// as paths cost several fills per node per frame, so render each one once into
// a small sprite and blit that instead.
const poiCache = new Map();

function poiSprite(ic, col) {
  const k = DPR,
    key = ic + "|" + col + "|" + k;
  let s = poiCache.get(key);
  if (s) return s;
  s = document.createElement("canvas");
  s.width = s.height = Math.ceil(20 * k);
  const q = s.getContext("2d");
  q.scale(k, k);
  q.translate(10, 10);
  q.fillStyle = col;
  q.beginPath();
  q.arc(0, 0, 9, 0, 7);
  q.fill();
  q.lineWidth = 1.5;
  q.strokeStyle = "#fff";
  q.stroke();
  q.translate(-6.75, -6.75);
  q.scale(0.9, 0.9);
  q.fillStyle = "#fff";
  q.fill(mkp(ic));
  if (poiCache.size > 200) poiCache.clear();
  poiCache.set(key, s);
  return s;
}

// the current font size, so switching between the levels of the place
// hierarchy does not re-parse a font string for every word on every frame
let fpx = 0;

const useFont = (px) => {
  if (fpx !== px) {
    fpx = px;
    g.font = px + "px monospace";
  }
};

function textW(s, px = LSZ) {
  // widths are only valid for one size now that country, state and city
  // labels are drawn larger than shops and streets
  const key = px + "|" + s;
  let w = twCache.get(key);
  if (w === undefined) {
    useFont(px);
    w = g.measureText(s).width;
    // a dense view has more than a thousand distinct labels, and clearing the
    // whole cache made every frame re-measure every one of them. drop the
    // oldest half instead so the working set stays warm.
    if (twCache.size > 4000) {
      let n = 2000;
      for (const k of twCache.keys()) {
        twCache.delete(k);
        if (!--n) break;
      }
    }
    twCache.set(key, w);
  }
  return w;
}

function arrows(w, od, S, ox, oy) {
  g.fillStyle = dm ? "#fff" : "#000";
  g.globalAlpha = 0.7;
  g.beginPath();
  let acc = 30,
    any = 0;
  for (let i = 0; i < w.n.length - 1; i++) {
    const a = nodes.get(w.n[i]),
      e = nodes.get(w.n[i + 1]);
    if (!a || !e) continue;
    const sx = a.x * S + ox,
      sy = a.y * S + oy,
      ex = e.x * S + ox,
      ey = e.y * S + oy,
      len = Math.hypot(ex - sx, ey - sy);
    if (len < 1) continue;
    const ang = Math.atan2(ey - sy, ex - sx) + (od < 0 ? Math.PI : 0),
      ca = Math.cos(ang),
      sa = Math.sin(ang);
    let d = acc;
    for (; d < len; d += 70) {
      const px = sx + ((ex - sx) * d) / len,
        py = sy + ((ey - sy) * d) / len;
      if (px < -9 || px > CW + 9 || py < -9 || py > CH + 9) continue;
      any = 1;
      g.moveTo(px + 5 * ca, py + 5 * sa);
      g.lineTo(px - 4 * ca + 4 * sa, py - 4 * sa - 4 * ca);
      g.lineTo(px - 2 * ca, py - 2 * sa);
      g.lineTo(px - 4 * ca - 4 * sa, py - 4 * sa + 4 * ca);
      g.closePath();
    }
    acc = d - len;
  }
  if (any) g.fill();
  g.globalAlpha = 1;
}

const lbl = (t) =>
  t.name || t["name:en"] || t.int_name || t.official_name || t.brand || "";

// label a place in english first, then its local name underneath, e.g.
// "Germany" over "Deutschland". the second line is skipped when the two are
// written the same way (most english-speaking places).
const enName = (t) =>
  t["name:en"] || t.int_name || t.name || t.official_name || t.brand || "";

const localName = (t) => {
  const a = enName(t),
    b = t.name || "";
  return b && b !== a ? b : "";
};

// named places: [zoom they start showing at, font scale]. boundaries use the
// same treatment via admin_level so a country border reads like its country.
const PLR = {
  continent: [2, 1.7],
  country: [2, 1.65],
  capital: [4, 1.4],
  state_capital: [6, 1.3],
  state: [5, 1.45],
  province: [5, 1.45],
  region: [6, 1.35],
  county: [7, 1.25],
  district: [8, 1.2],
  municipality: [9, 1.15],
  city: [9, 1.15],
  town: [11, 1.05],
  village: [12, 1],
  hamlet: [13, 0.95],
  suburb: [13.5, 0.9],
  borough: [13.5, 0.9],
  quarter: [13.5, 0.9],
  city_district: [14, 0.85],
  neighbourhood: [14, 0.85],
  locality: [15, 0.85],
  island: [11, 1],
  islet: [13, 0.9],
};

const ALR = {
  2: [2, 1.65],
  3: [4, 1.55],
  4: [5, 1.45],
  5: [6, 1.35],
  6: [7, 1.25],
  7: [8, 1.15],
  8: [9, 1.1],
  9: [12, 1],
  10: [13.5, 0.9],
  11: [15, 0.85],
};

const pstyle = (t) => {
  if (t.place && PLR[t.place]) return PLR[t.place];
  const a = +t.admin_level;
  if (t.boundary == "administrative" && ALR[a]) return ALR[a];
  return null;
};

// administrative boundaries usually live on the relation. the label node is
// the canonical spot, admin_centre is the next best, and a fully loaded ring
// falls back to its centre.
function relAnchor(r) {
  for (const role of ["label", "admin_centre", "admin_center"]) {
    for (const m of r.m) {
      if (m.type != "node" || m.role != role) continue;
      const n = nodes.get(m.ref);
      if (n) return [n.x, n.y];
    }
  }
  if (typeof rbuild != "function") return null;
  const rings = rbuild(r);
  if (!rings.length) return null;
  const b = r.b;
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
}

let relLblV = "",
  relLblCache = new Map();

function labels(S, ox, oy) {
  if (V.z < 16.5 || (!L.l && !L.a)) return;
  const x0 = V.x - CW / 2 / S,
    x1 = V.x + CW / 2 / S,
    y0 = V.y - CH / 2 / S,
    y1 = V.y + CH / 2 / S,
    fg = dm ? "#fff" : "#222",
    halo = dm ? "#000" : "#fff",
    GB = 64,
    grid = new Map();
  // label collision boxes live in a coarse screen grid. checking only nearby
  // cells keeps a dense label-heavy view from going quadratic.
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
  const paint = (s, x, y, ang, col, px) => {
    // arrows() paints its own colour, so set ours per word instead of once
    useFont(px);
    g.lineWidth = Math.max(3, px * 0.18);
    g.fillStyle = col;
    g.strokeStyle = halo;
    if (!ang) {
      g.strokeText(s, x, y);
      g.fillText(s, x, y);
      return;
    }
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.strokeText(s, 0, 0);
    g.fillText(s, 0, 0);
    g.restore();
  };
  const word = (s, x, y, ang, col) => paint(s, x, y, ang, col, LSZ);
  // english on top, local name underneath, both scaled to the place level
  const stacked = (t, x, y, ang, px) => {
    const a = enName(t),
      b = localName(t),
      sub = b ? Math.max(9, Math.round(px * 0.7)) : 0,
      w = Math.max(textW(a, px), sub ? textW(b, sub) : 0),
      h = (sub ? px + sub : px) + 2;
    if (!free(x - w / 2 - 2, y - h / 2, w + 4, h)) return;
    g.save();
    if (ang) {
      g.translate(x, y);
      g.rotate(ang);
      x = y = 0;
    }
    if (sub) {
      paint(a, x, y - sub * 0.5, 0, fg, px);
      paint(b, x, y + px * 0.5, 0, fg, sub);
    } else paint(a, x, y, 0, fg, px);
    g.restore();
  };
  fpx = 0;
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = 3;
  g.strokeStyle = halo;
  g.fillStyle = fg;
  if (L.l)
    giQueryNodes(x0, y0, x1, y1).forEach((n) => {
      if (n.st == 3 || n.x < x0 || n.x > x1 || n.y < y0 || n.y > y1) return;
      if (!has(n.t)) return;
      const x = n.x * S + ox,
        y = n.y * S + oy,
        p =
          V.z >= 17
            ? n._poi === undefined
              ? (n._poi = poi(n.t))
              : n._poi
            : null;
      if (p) {
        g.drawImage(poiSprite(p[0], p[1]), x - 10, y - 10, 20, 20);
        free(x - 10, y - 10, 20, 20);
      }
      const ps = pstyle(n.t);
      if (ps && enName(n.t)) {
        // country, state, province, city and the other place levels keep
        // their own zoom and size instead of sharing the poi label size
        if (V.z >= ps[0])
          stacked(n.t, x, y, 0, Math.max(9, Math.round(LSZ * ps[1])));
        return;
      }
      const s =
        (V.z >= 17.5 && lbl(n.t)) ||
        (V.z >= 18 && n.t["addr:housenumber"]) ||
        "";
      if (!s) return;
      const w = textW(s);
      if (free(x - w / 2 - 2, y + (p ? 11 : 4), w + 4, 13))
        word(s, x, y + (p ? 17 : 10), 0, fg);
    });
  giQueryWays(x0, y0, x1, y1).forEach((w) => {
    if (w.st == 3 || w.n.length < 2 || !has(w.t)) return;
    wbb(w);
    const b = w.b,
      t = w.t;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) return;
    const od =
      t.oneway == "-1"
        ? -1
        : t.oneway == "yes" ||
            t.oneway == "1" ||
            t.oneway == "true" ||
            t.junction == "roundabout"
          ? 1
          : 0;
    if (od && t.highway && L.a) arrows(w, od, S, ox, oy);
    if (!L.l) return;
    const ar = isArea(w),
      ps = pstyle(t),
      pr = ps && enName(t) ? ps : null;
    if (pr && V.z < pr[0]) return;
    let s,
      px = LSZ,
      sub = "";
    if (pr) {
      s = enName(t);
      px = Math.max(9, Math.round(LSZ * pr[1]));
      sub = localName(t);
    } else
      s = ar
        ? (V.z >= 17 && lbl(t)) || (V.z >= 18 && t["addr:housenumber"]) || ""
        : lbl(t) || t.ref || "";
    if (!s) return;
    const subPx = sub ? Math.max(9, Math.round(px * 0.7)) : 0,
      tw = Math.max(textW(s, px), sub ? textW(sub, subPx) : 0);
    if (ar) {
      const cx = ((b[0] + b[2]) / 2) * S + ox,
        cy = ((b[1] + b[3]) / 2) * S + oy;
      if ((b[2] - b[0]) * S < tw * 0.7) return;
      if (pr) stacked(t, cx, cy, 0, px);
      else if (free(cx - tw / 2, cy - 7, tw, 14)) word(s, cx, cy, 0, fg);
      return;
    }
    let best = null,
      bl = 0;
    for (let i = 0; i < w.n.length - 1; i++) {
      const a = nodes.get(w.n[i]),
        e = nodes.get(w.n[i + 1]);
      if (!a || !e) continue;
      const sx = a.x * S + ox,
        sy = a.y * S + oy,
        ex = e.x * S + ox,
        ey = e.y * S + oy,
        mx = (sx + ex) / 2,
        my = (sy + ey) / 2;
      if (mx < 0 || mx > CW || my < 0 || my > CH) continue;
      const l = Math.hypot(ex - sx, ey - sy);
      if (l > bl) {
        bl = l;
        best = [mx, my, Math.atan2(ey - sy, ex - sx)];
      }
    }
    if (!best || bl < tw + 8) return;
    let ang = best[2];
    if (ang > Math.PI / 2) ang -= Math.PI;
    if (ang < -Math.PI / 2) ang += Math.PI;
    if (pr) stacked(t, best[0], best[1], ang, px);
    else if (free(best[0] - tw / 2, best[1] - 7, tw, 14))
      word(s, best[0], best[1], ang, fg);
  });
  // country, state, province and city names are usually carried by the
  // administrative boundary relation, not by a node in the viewport
  if (L.l) {
    const rv = BV + "/" + RV;
    if (rv != relLblV) {
      relLblV = rv;
      relLblCache.clear();
    }
    rels.forEach((r) => {
      if (r.st == 3) return;
      const ps = pstyle(r.t);
      if (!ps || V.z < ps[0] || !enName(r.t)) return;
      let a = relLblCache.get(r.id);
      if (a === undefined) {
        a = relAnchor(r);
        relLblCache.set(r.id, a || false);
      }
      if (!a) return;
      const x = a[0] * S + ox,
        y = a[1] * S + oy;
      if (x < -60 || x > CW + 60 || y < -60 || y > CH + 60) return;
      stacked(r.t, x, y, 0, Math.max(9, Math.round(LSZ * ps[1])));
    });
  }
  g.restore();
}

L.a = 1;

$("la").onchange = (e) => {
  L.a = e.target.checked ? 1 : 0;
  draw();
};

$("ll").onchange = (e) => {
  L.l = e.target.checked ? 1 : 0;
  draw();
};
