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

// render.js - canvas rendering: tiles, vectors, notes, overlays, scale bar

const mq = matchMedia("(prefers-color-scheme: dark)");

function theme() {
  const s = localStorage.getItem("th");
  dark = s ? s == "d" : mq.matches;
  $("dk").media = dark ? "all" : "not all";
  $("ls").media = dark ? "not all" : "all";
  document
    .querySelectorAll("meta[name=theme-color]")
    .forEach((m) => (m.content = dark ? "#000000" : "#ffffff"));
  draw();
}

mq.onchange = () => {
  if (READY) theme();
};

const tc = new Map();

let tileRetryT = 0;

function tcEvict(k) {
  const t = tc.get(k);
  if (!t) return;
  t.onload = t.onerror = null;
  if (t.ld === 0) t.src = "";
  tc.delete(k);
}

function tileUrl(z, x, y, s = src) {
  return (SRC[s].u || "")
    .replaceAll("{z}", z)
    .replaceAll("{x}", x)
    .replaceAll("{-y}", (1 << z) - 1 - y)
    .replaceAll("{y}", y)
    .replaceAll("{s}", "abc"[(x + y) % 3]);
}

let RET = localStorage.getItem("ret") == "1",
  LWM = +localStorage.getItem("lwm") || 1,
  LSZ = +localStorage.getItem("lsz") || 11;

const tcMax = () =>
  Math.max(
    400,
    (Math.ceil(CW / 256) + 2) * (Math.ceil(CH / 256) + 2) * 3 * (RET ? 4 : 1),
  );

const zf = () => Math.max(0.4, Math.min(1, 0.4 + (V.z - 15) * 0.2)) * LWM;

function nts(S, ox, oy) {
  notes.forEach((n) => {
    if (!n.open && !L.c) return;
    const x = n.x * S + ox,
      y = n.y * S + oy;
    if (x < -9 || x > CW + 9 || y < -9 || y > CH + 9) return;
    g.fillStyle = n.open ? (dm ? "#f30" : "#c00") : dm ? "#0c0" : "#070";
    g.beginPath();
    g.moveTo(x, y - 7);
    g.lineTo(x + 6, y);
    g.lineTo(x, y + 7);
    g.lineTo(x - 6, y);
    g.fill();
  });
}

L.c = 1;

$("lc").onchange = (e) => {
  L.c = e.target.checked ? 1 : 0;
  draw();
};

$("rt").checked = RET;

$("rt").onchange = (e) => {
  RET = e.target.checked;
  localStorage.setItem("ret", RET ? "1" : "0");
  draw();
};

$("lsz").value = LSZ;

$("lsz").oninput = (e) => {
  LSZ = +e.target.value;
  localStorage.setItem("lsz", LSZ);
  twCache.clear();
  draw();
};

$("lwm").value = Math.round(LWM * 100);

$("lwm").oninput = (e) => {
  LWM = e.target.value / 100;
  localStorage.setItem("lwm", LWM);
  draw();
};

function tile(z, x, y, s = src) {
  const k = s + "/" + z + "/" + x + "/" + y;
  let t = tc.get(k),
    errN = 0;
  if (t) {
    tc.delete(k);
    tc.set(k, t);
    if (t.ld != -1) return t;
    errN = t.errN || 1;
    const wait = 4000 * Math.pow(2, Math.min(errN - 1, 4));
    if (errN >= 4 || Date.now() - t.et < wait) return t;
    tcEvict(k);
  }
  t = new Image();
  if (SRC[s].cors) t.crossOrigin = "anonymous";
  t.ld = 0;
  t.et = 0;
  t.errN = errN;
  t.onload = () => {
    t.ld = 1;
    t.errN = 0;
    draw();
  };
  t.onerror = () => {
    t.ld = -1;
    t.et = Date.now();
    t.errN = (t.errN || 0) + 1;
    if (t.errN < 4 && (typeof navigator === "undefined" || navigator.onLine)) {
      const wait = 4000 * Math.pow(2, Math.min(t.errN - 1, 4)) + 100;
      if (!tileRetryT) {
        tileRetryT = setTimeout(() => {
          tileRetryT = 0;
          draw();
        }, wait);
      }
    }
  };
  t.src = tileUrl(z, x, y, s);
  tc.set(k, t);
  while (tc.size > tcMax()) tcEvict(tc.keys().next().value);
  return t;
}

function tilesRetry() {
  for (const [k, t] of [...tc]) if (t.ld == -1) tcEvict(k);
  draw();
}

addEventListener("online", tilesRetry);

function ancestor(s, tz, xx, y) {
  for (let d = 1; d <= 3 && tz - d >= 0; d++) {
    const p = tc.get(s + "/" + (tz - d) + "/" + (xx >> d) + "/" + (y >> d));
    if (p && p.ld == 1) return [p, d];
  }
  return null;
}

function tiles(S, s = src) {
  if (s == "none" || !SRC[s].u) return;
  const tz = Math.min(Math.round(V.z + (RET ? Math.log2(DPR) : 0)), 19),
    n = 1 << tz,
    ts = S / n,
    x0 = Math.floor((V.x - CW / 2 / S) * n),
    x1 = Math.floor((V.x + CW / 2 / S) * n),
    y0 = Math.max(0, Math.floor((V.y - CH / 2 / S) * n)),
    y1 = Math.min(n - 1, Math.floor((V.y + CH / 2 / S) * n)),
    sz = Math.ceil(ts) + 1,
    of = OFFS[s] || [0, 0],
    mp = mpp(),
    ofx = Math.round(of[0] / mp),
    ofy = -Math.round(of[1] / mp);
  g.globalAlpha = BR;
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++) {
      const sx = Math.floor((x / n - V.x) * S + CW / 2) + ofx,
        sy = Math.floor((y / n - V.y) * S + CH / 2) + ofy,
        xx = ((x % n) + n) % n,
        t = tile(tz, xx, y, s);
      if (t.ld == 1) g.drawImage(t, sx, sy, sz, sz);
      else if (tz > 0) {
        const a = ancestor(s, tz, xx, y);
        if (a) {
          const p = a[0],
            m = (1 << a[1]) - 1,
            w = p.naturalWidth / (1 << a[1]);
          g.drawImage(p, (xx & m) * w, (y & m) * w, w, w, sx, sy, sz, sz);
        }
      }
    }
  g.globalAlpha = 1;
}

function gpxl(S, ox, oy) {
  const x0 = V.x - CW / 2 / S,
    x1 = V.x + CW / 2 / S,
    y0 = V.y - CH / 2 / S,
    y1 = V.y + CH / 2 / S,
    on = new Set(GPXF.filter((f) => f.on).map((f) => f.id)),
    col = dm ? "#0ff" : "#00c";
  g.strokeStyle = col;
  g.lineWidth = 2;
  g.beginPath();
  for (const l of lines) {
    if (!on.has(l.f)) continue;
    const b = l.b;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
    const a = l.a;
    let lx = -1e9,
      ly = -1e9;
    for (let i = 0; i < a.length; i += 2) {
      const x = a[i] * S + ox,
        y = a[i + 1] * S + oy;
      if (i && i < a.length - 2 && Math.abs(x - lx) + Math.abs(y - ly) < 1.5)
        continue;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
      lx = x;
      ly = y;
    }
  }
  g.stroke();
  g.fillStyle = col;
  for (const p of wpts) {
    if (!on.has(p.f)) continue;
    const x = p.x * S + ox,
      y = p.y * S + oy;
    if (x < -9 || x > CW + 9 || y < -9 || y > CH + 9) continue;
    g.beginPath();
    g.moveTo(x, y - 6);
    g.lineTo(x + 5, y);
    g.lineTo(x, y + 6);
    g.lineTo(x - 5, y);
    g.closePath();
    g.fill();
    if (p.n && V.z >= 15) {
      g.save();
      g.font = "11px monospace";
      g.textAlign = "center";
      g.lineJoin = "round";
      g.lineWidth = 3;
      g.strokeStyle = dm ? "#000" : "#fff";
      g.strokeText(p.n, x, y - 10);
      g.fillText(p.n, x, y - 10);
      g.restore();
    }
  }
}

const niceNum = (t) => {
  const p = Math.pow(10, Math.floor(Math.log10(t)));
  return [1, 2, 5, 10].reduce((a, k) => (k * p <= t ? k * p : a), p);
};

function scalebar() {
  const m = mpp(),
    t = m * 100;
  let w, label;
  if (UNITS == "i") {
    const ft = t / 0.3048;
    if (ft >= 1000) {
      const mi = niceNum(ft / 5280);
      w = (mi * 1609.344) / m;
      label = +mi.toFixed(2) + " mi";
    } else {
      const f = niceNum(ft);
      w = (f * 0.3048) / m;
      label = f + " ft";
    }
  } else {
    const nice = niceNum(t);
    w = nice / m;
    label = fm(nice);
  }
  g.fillStyle = dm ? "#fff" : "#000";
  g.fillRect(10, CH - 12, w, 2);
  g.fillRect(10, CH - 16, 1, 6);
  g.fillRect(10 + w, CH - 16, 1, 6);
  g.font = "11px monospace";
  g.fillText(label, 14, CH - 20);
}

function swipeDraw(S) {
  if (!SW.on || SW.src == src || !SRC[SW.src]) return;
  const x = Math.round(SW.x * CW);
  g.save();
  g.beginPath();
  g.rect(x, 0, CW - x, CH);
  g.clip();
  g.fillStyle = bgc(SW.src);
  g.fillRect(x, 0, CW - x, CH);
  tiles(S, SW.src);
  g.restore();
  g.fillStyle = dm ? "#fff" : "#000";
  g.fillRect(x - 1, 0, 2, CH);
  g.fillRect(x - 6, CH / 2 - 14, 12, 28);
  g.fillStyle = dm ? "#000" : "#fff";
  g.fillRect(x - 4, CH / 2 - 12, 8, 24);
}

function nudge(dx, dy) {
  const o = OFFS[src] || [0, 0];
  OFFS[src] = [+(o[0] + dx).toFixed(2), +(o[1] + dy).toFixed(2)];
  offSave();
  offIn();
  draw();
  msg(
    "imagery offset " + OFFS[src][0] + " m east, " + OFFS[src][1] + " m north",
  );
}

const CL = {
  h: ["#fc3", "#a60"],
  b: ["#f30", "#c00"],
  w: ["#09f", "#06c"],
  g: ["#0c0", "#070"],
  r: ["#c9c", "#909"],
  o: ["#999", "#666"],
  m: ["#f80", "#e50"],
};

function sty(o) {
  if (o.s) return o.s;
  const t = o.t;
  let k = "o",
    w = 2;
  if (t.highway) {
    k = "h";
    const h = t.highway;
    w = /^(motorway|trunk|primary)/.test(h)
      ? 5
      : /^(secondary|tertiary)/.test(h)
        ? 4
        : /^(footway|path|track|cycleway|steps|pedestrian|bridleway|corridor)$/.test(
              h,
            )
          ? 2
          : 3;
  } else if (t.building) k = "b";
  else if (t.waterway || t.natural == "water") k = "w";
  else if (t.landuse || t.natural || t.leisure) k = "g";
  else if (t.railway) k = "r";
  return (o.s = k + w);
}

const lw = (o) => (isArea(o) ? 2 : +sty(o)[1]) * zf();

function isArea(w) {
  if (w.ar !== undefined) return w.ar;
  const n = w.n,
    t = w.t;
  let r = false;
  if (n.length >= 4 && n[0] == n[n.length - 1]) {
    if (t.area == "yes") r = true;
    else if (
      t.area != "no" &&
      !(t.highway || t.barrier || t.waterway || t.railway || t.junction)
    )
      r = !!(
        t.building ||
        t.landuse ||
        t.leisure ||
        t.amenity ||
        t.natural ||
        t.shop ||
        t.tourism ||
        t.man_made ||
        t.historic ||
        t.place ||
        t.power
      );
  }
  return (w.ar = r);
}

function wpath(w, S, ox, oy) {
  let f = 1;
  g.beginPath();
  for (const id of w.n) {
    const n = nodes.get(id);
    if (!n) continue;
    const x = n.x * S + ox,
      y = n.y * S + oy;
    if (f) {
      g.moveTo(x, y);
      f = 0;
    } else g.lineTo(x, y);
  }
}

function wbb(w) {
  if (w.bv === BV) return;
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9;
  for (const id of w.n) {
    const n = nodes.get(id);
    if (!n) continue;
    if (n.x < x0) x0 = n.x;
    if (n.x > x1) x1 = n.x;
    if (n.y < y0) y0 = n.y;
    if (n.y > y1) y1 = n.y;
  }
  w.b = [x0, y0, x1, y1];
  w.bv = BV;
}

function dots(a, S, ox, oy, r, c0, c1) {
  let l = "";
  for (const n of a) {
    const k = n.st ? c1 : c0;
    if (k != l) {
      g.fillStyle = k;
      l = k;
    }
    g.fillRect(n.x * S + ox - r, n.y * S + oy - r, 2 * r, 2 * r);
  }
}

const vp = [],
  vv = [];

function data(S, ox, oy) {
  const x0 = V.x - CW / 2 / S,
    x1 = V.x + CW / 2 / S,
    y0 = V.y - CH / 2 / S,
    y1 = V.y + CH / 2 / S,
    ci = dm ? 0 : 1,
    z = zf(),
    by = {};
  ways.forEach((w) => {
    if (w.st == 3) return;
    if (!has(w.t) && rel.has("w" + w.id)) return;
    wbb(w);
    const b = w.b;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) return;
    const s = sty(w),
      ar = !WF && isArea(w),
      key = (w.st ? "m" : s[0]) + (ar ? "2a" : s[1]);
    (by[key] || (by[key] = [])).push(w);
  });
  for (const s of Object.keys(by).sort((a, b) => b.length - a.length)) {
    const ar = s.length > 2;
    g.strokeStyle = CL[s[0]][ci];
    if (ar) {
      g.lineWidth = 9 * z;
      g.globalAlpha = 0.4;
      for (const w of by[s]) {
        const b = w.b;
        if ((b[2] - b[0]) * S < 5 && (b[3] - b[1]) * S < 5) continue;
        g.save();
        wpath(w, S, ox, oy);
        g.clip();
        g.stroke();
        g.restore();
      }
      g.globalAlpha = 1;
    }
    g.lineWidth = WF ? 1 : Math.max(1, +s[1] * z);
    g.beginPath();
    for (const w of by[s]) {
      let f = 1;
      for (const id of w.n) {
        const n = nodes.get(id);
        if (!n) continue;
        const x = n.x * S + ox,
          y = n.y * S + oy;
        if (f) {
          g.moveTo(x, y);
          f = 0;
        } else g.lineTo(x, y);
      }
    }
    g.stroke();
  }
  vp.length = vv.length = 0;
  const sv = V.z >= 17.5;
  nodes.forEach((n) => {
    if (n.st == 3 || n.x < x0 || n.x > x1 || n.y < y0 || n.y > y1) return;
    if (has(n.t)) vp.push(n);
    else if (sv || n.st) vv.push(n);
  });
  dots(vv, S, ox, oy, Math.max(1.5, 2 * z), dm ? "#999" : "#666", "#f80");
  dots(vp, S, ox, oy, Math.max(2.5, 4 * z), dm ? "#0ff" : "#06c", "#f80");
}

function traces(S, ox, oy) {
  g.fillStyle = dm ? "#0a0" : "#080";
  trk.forEach((a) => {
    for (let i = 0; i < a.length; i += 2) {
      const x = a[i] * S + ox,
        y = a[i + 1] * S + oy;
      if (x > -2 && x < CW && y > -2 && y < CH) g.fillRect(x, y, 2, 2);
    }
  });
}

function gpxl(S, ox, oy) {
  const x0 = V.x - CW / 2 / S,
    x1 = V.x + CW / 2 / S,
    y0 = V.y - CH / 2 / S,
    y1 = V.y + CH / 2 / S;
  g.strokeStyle = dm ? "#0ff" : "#00c";
  g.lineWidth = 2;
  g.beginPath();
  for (const l of lines) {
    const b = l.b;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
    const a = l.a;
    let lx = -1e9,
      ly = -1e9;
    for (let i = 0; i < a.length; i += 2) {
      const x = a[i] * S + ox,
        y = a[i + 1] * S + oy;
      if (i && i < a.length - 2 && Math.abs(x - lx) + Math.abs(y - ly) < 1.5)
        continue;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
      lx = x;
      ly = y;
    }
  }
  g.stroke();
}

function over(S, ox, oy) {
  g.strokeStyle = g.fillStyle = "#f0f";
  const o = selo();
  if (o && sel.t == "w") {
    g.lineWidth = lw(o) + 4;
    g.globalAlpha = 0.55;
    wpath(o, S, ox, oy);
    g.stroke();
    g.globalAlpha = 1;
    for (const id of o.n) {
      const n = nodes.get(id);
      if (n) g.fillRect(n.x * S + ox - 4, n.y * S + oy - 4, 8, 8);
    }
  } else if (o && sel.t == "n") {
    g.lineWidth = 2;
    g.strokeRect(o.x * S + ox - 8, o.y * S + oy - 8, 16, 16);
  } else if (o && sel.t == "o") {
    g.lineWidth = 2;
    g.strokeRect(o.x * S + ox - 9, o.y * S + oy - 9, 18, 18);
  }
  const hh = MOB() ? crossHit() : hov && hov.h;
  if (hh) drawHit(hh, S, ox, oy);
  if (o && sel.t == "r") {
    g.strokeStyle = g.fillStyle = "#f0f";
    g.lineWidth = 6;
    g.globalAlpha = 0.55;
    for (const m of o.m) {
      if (m.type == "way") {
        const w = ways.get(m.ref);
        if (w) {
          wpath(w, S, ox, oy);
          g.stroke();
        }
      } else if (m.type == "node") {
        const n = nodes.get(m.ref);
        if (n) g.fillRect(n.x * S + ox - 4, n.y * S + oy - 4, 8, 8);
      }
    }
    g.globalAlpha = 1;
  }
  if (hov && hov.close && draft.length) {
    g.strokeStyle = dm ? "#ff0" : "#d60";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(draft[0].x * S + ox, draft[0].y * S + oy, 9, 0, 7);
    g.stroke();
  }
  if (draft.length) {
    g.strokeStyle = g.fillStyle = dm ? "#0ff" : "#00c";
    g.lineWidth = 3;
    g.beginPath();
    draft.forEach((p, i) => {
      const x = p.x * S + ox,
        y = p.y * S + oy;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    if (hov && hov.u !== undefined && !MOB())
      g.lineTo(hov.u * S + ox, hov.v * S + oy);
    else if (mouse && !MOB()) g.lineTo(mouse.x, mouse.y);
    g.stroke();
    draft.forEach((p, i) => {
      const x = p.x * S + ox,
        y = p.y * S + oy,
        r = i ? 4 : 6;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    });
  }
  if (pnote) {
    g.strokeStyle = "#f0f";
    g.lineWidth = 2;
    const x = pnote.x * S + ox,
      y = pnote.y * S + oy;
    g.beginPath();
    g.moveTo(x - 9, y);
    g.lineTo(x + 9, y);
    g.moveTo(x, y - 9);
    g.lineTo(x, y + 9);
    g.stroke();
  }
  if (MOB()) {
    g.strokeStyle = dm ? "#fff" : "#000";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(CW / 2 - 8, CH / 2);
    g.lineTo(CW / 2 + 8, CH / 2);
    g.moveTo(CW / 2, CH / 2 - 8);
    g.lineTo(CW / 2, CH / 2 + 8);
    g.stroke();
  }
}

const mpp = () =>
  (40075016.686 * Math.cos((LAT(V.y) * Math.PI) / 180)) /
  (256 * Math.pow(2, V.z));

function scalebar() {
  const m = mpp(),
    t = m * 100,
    p = Math.pow(10, Math.floor(Math.log10(t)));
  const nice = [1, 2, 5, 10].reduce((a, k) => (k * p <= t ? k * p : a), p),
    w = nice / m;
  g.fillStyle = dm ? "#fff" : "#000";
  g.fillRect(10, CH - 12, w, 2);
  g.fillRect(10, CH - 16, 1, 6);
  g.fillRect(10 + w, CH - 16, 1, 6);
  g.font = "11px monospace";
  g.fillText(fm(nice), 14, CH - 20);
}
