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

function textW(s) {
  let w = twCache.get(s);
  if (w === undefined) {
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
    twCache.set(s, w);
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
  const word = (s, x, y, ang, col) => {
    // arrows() paints its own colour, so set ours per word instead of once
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
  g.save();
  g.font = LSZ + "px monospace";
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
      s = ar
        ? (V.z >= 17 && lbl(t)) || (V.z >= 18 && t["addr:housenumber"]) || ""
        : lbl(t) || t.ref || "";
    if (!s) return;
    const tw = textW(s);
    if (ar) {
      const cx = ((b[0] + b[2]) / 2) * S + ox,
        cy = ((b[1] + b[3]) / 2) * S + oy;
      if ((b[2] - b[0]) * S < tw * 0.7 || !free(cx - tw / 2, cy - 7, tw, 14))
        return;
      word(s, cx, cy, 0, fg);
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
    if (free(best[0] - tw / 2, best[1] - 7, tw, 14))
      word(s, best[0], best[1], ang, fg);
  });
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
