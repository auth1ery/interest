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

// 4s, 8s, ... capped at about 8.5 minutes. long enough that a visible tile
// heals after a short outage without hammering the server for a broken url.
const tileWait = (errN) => 4000 * Math.pow(2, Math.min((errN || 1) - 1, 7));

// an image request that connects but never answers has no error event, so it
// used to leave that tile blank forever. time it out and feed it into the
// normal failure/backoff path.
const TILE_TIMEOUT = 30000;

// one timer serves every failed tile. a tile that errored later than the one
// that set the timer is still inside its own backoff and would otherwise stay
// blank forever with no timer left, so run the timer again for the next one.
function tileRetrySoon(ms) {
  if (tileRetryT) return;
  tileRetryT = setTimeout(() => {
    tileRetryT = 0;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    draw();
    let next = 0;
    for (const t of tc.values())
      if (t.ld == -1) {
        const w = tileWait(t.errN) + 100 - (Date.now() - t.et);
        // already due: the draw above retried it if it is on screen. one that
        // scrolled away is picked up by tile() when it comes back, so do not
        // keep a 100ms timer and a full repaint running for it forever.
        if (w > 0 && (!next || w < next)) next = Math.max(100, w);
      }
    if (next) tileRetrySoon(next);
  }, ms);
}

function tcEvict(k) {
  const t = tc.get(k);
  if (!t) return;
  t.onload = t.onerror = null;
  clearTimeout(t.to);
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
  // open and closed notes each get one batched path instead of a fill per note
  for (let p = 0; p < 2; p++) {
    if (!p && !L.c) continue;
    let any = 0;
    g.beginPath();
    notes.forEach((n) => {
      if (!!n.open !== !!p) return;
      const x = n.x * S + ox,
        y = n.y * S + oy;
      if (x < -9 || x > CW + 9 || y < -9 || y > CH + 9) return;
      g.moveTo(x, y - 7);
      g.lineTo(x + 6, y);
      g.lineTo(x, y + 7);
      g.lineTo(x - 6, y);
      any = 1;
    });
    if (any) {
      g.fillStyle = p
        ? ccol("noteClosed", dm ? "#f30" : "#c00")
        : ccol("noteOpen", dm ? "#0c0" : "#070");
      g.fill();
    }
  }
}

L.c = 1;

$("lc").onchange = (e) => {
  L.c = e.target.checked ? 1 : 0;
  draw();
};

$("rt").checked = RET;

$("rt").onchange = (e) => {
  RET = e.target.checked;
  try {
    localStorage.setItem("ret", RET ? "1" : "0");
  } catch (e) {}
  draw();
};

$("lsz").value = LSZ;

$("lsz").oninput = (e) => {
  LSZ = +e.target.value;
  try {
    localStorage.setItem("lsz", LSZ);
  } catch (e) {}
  twCache.clear();
  draw();
};

$("lwm").value = Math.round(LWM * 100);

$("lwm").oninput = (e) => {
  LWM = e.target.value / 100;
  try {
    localStorage.setItem("lwm", LWM);
  } catch (e) {}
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
    // no network: keep the failed tile as it is instead of queueing requests
    // that are only going to fail again. the online listener retries them.
    if (typeof navigator !== "undefined" && !navigator.onLine) return t;
    errN = t.errN || 1;
    const wait = tileWait(errN);
    // even after many failures keep retrying on the capped backoff. giving up
    // for good left a blank tile until "reload imagery" or a page refresh.
    if (Date.now() - t.et < wait) return t;
    tcEvict(k);
  }
  t = new Image();
  if (SRC[s].cors) t.crossOrigin = "anonymous";
  t.ld = 0;
  t.et = 0;
  t.to = 0;
  t.errN = errN;
  t.onload = () => {
    clearTimeout(t.to);
    t.ld = 1;
    t.errN = 0;
    draw();
  };
  t.onerror = () => {
    clearTimeout(t.to);
    t.ld = -1;
    t.et = Date.now();
    t.errN = (t.errN || 0) + 1;
    if (typeof navigator === "undefined" || navigator.onLine) {
      tileRetrySoon(tileWait(t.errN) + 100);
    }
  };
  t.to = setTimeout(() => {
    if (t.ld !== 0) return;
    t.onload = t.onerror = null;
    try {
      t.src = "";
    } catch (e) {}
    t.ld = -1;
    t.et = Date.now();
    t.errN = (t.errN || 0) + 1;
    if (typeof navigator === "undefined" || navigator.onLine) {
      tileRetrySoon(tileWait(t.errN) + 100);
    }
    draw();
  }, TILE_TIMEOUT);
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
  g.beginPath();
  let anyw = 0;
  for (const p of wpts) {
    if (!on.has(p.f)) continue;
    const x = p.x * S + ox,
      y = p.y * S + oy;
    if (x < -9 || x > CW + 9 || y < -9 || y > CH + 9) continue;
    g.moveTo(x, y - 6);
    g.lineTo(x + 5, y);
    g.lineTo(x, y + 6);
    g.lineTo(x - 5, y);
    anyw = 1;
  }
  if (anyw) g.fill();
  for (const p of wpts) {
    if (!on.has(p.f)) continue;
    const x = p.x * S + ox,
      y = p.y * S + oy;
    if (x < -9 || x > CW + 9 || y < -9 || y > CH + 9) continue;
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
  msg(t("imagery.offset_msg", { east: OFFS[src][0], north: OFFS[src][1] }));
}

const CL = {
  h: ["#fc3", "#a60"],
  b: ["#f30", "#c00"],
  w: ["#09f", "#06c"],
  g: ["#0c0", "#070"],
  r: ["#c9c", "#909"],
  o: ["#999", "#666"],
  m: ["#f80", "#e50"],
  d: ["#c9f", "#839"],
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
  } else if (t.boundary == "administrative") {
    // borders are dashed purple in data(): thicker for countries and states,
    // thinner as the administrative levels get smaller
    k = "d";
    const a = +t.admin_level;
    w = a && a <= 2 ? 4 : a && a <= 4 ? 3 : a && a <= 6 ? 2 : 1;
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

// append a way to the current path without starting a new one. batching a
// whole style group into one path turns thousands of stroke() calls into one.
function wpathInto(w, S, ox, oy) {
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
  return !f;
}

function wpath(w, S, ox, oy) {
  g.beginPath();
  wpathInto(w, S, ox, oy);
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

// ---- spatial index ------------------------------------------------------
// drawing and hit testing used to walk every node and way on every frame.
// with tens of thousands of objects that is what dominates the frame. a
// uniform grid over the world lets those passes touch only the cells the
// viewport covers. it is rebuilt lazily when the data version (BV) or the
// object counts change, and drags update just the moved objects in place.

const GI = 1 << 17, // cells per world axis (~300 m at the equator)
  GI_MAX = 64, // ways covering more cells are always considered
  giKey = (cx, cy) => cx * GI + cy,
  giCell = (v) => {
    const i = Math.floor(v * GI);
    return i < 0 ? 0 : i >= GI ? GI - 1 : i;
  };

const giNodes = new Map(), // cell key -> [node ids]
  giWays = new Map(), // cell key -> [way ids]
  giBig = [], // ways too large for a cell list, checked on every query
  // where each object currently sits, kept in side maps instead of on the
  // objects themselves: merge() swaps loaded objects for fresh ones, and
  // per-object bookkeeping would vanish with them.
  giNCell = new Map(), // node id -> cell key
  giWCell = new Map(); // way id -> cell key list | null (oversized) | false
let giV = -1,
  giN = -1,
  giW = -1,
  giQ = 0;

// objects edited since the last index update. touch() marks them, so a plain
// edit (move a node, retag a way) only reindexes what actually changed instead
// of walking every loaded object on the next frame.
const giDirtyN = new Set(),
  giDirtyW = new Set();
let giAll = false,
  giAllWays = false;

function giDirty(o) {
  if (!o) return;
  if (o.n) giDirtyW.add(o.id);
  else if (o.x !== undefined) giDirtyN.add(o.id);
}

// some operations move nodes without knowing every way that shares them
// (rotate, straighten, multiselect shifts, scripts). reindex all way bounds.
function giDirtyWays() {
  giAllWays = true;
}

// wholesale map replacement (undo snapshots, tutorial restore): drop the index
function giReset() {
  giAll = true;
}

function giAddNode(n) {
  const k = giKey(giCell(n.x), giCell(n.y));
  let a = giNodes.get(k);
  if (!a) giNodes.set(k, (a = []));
  a.push(n.id);
  giNCell.set(n.id, k);
}

// null => oversized (kept in giBig); false => no usable bbox
function giWayCells(w) {
  const b = w.b;
  if (b[2] < b[0] || b[3] < b[1]) return false;
  const cx0 = giCell(b[0]),
    cx1 = giCell(b[2]),
    cy0 = giCell(b[1]),
    cy1 = giCell(b[3]);
  if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > GI_MAX) return null;
  const cells = [];
  for (let cx = cx0; cx <= cx1; cx++)
    for (let cy = cy0; cy <= cy1; cy++) cells.push(giKey(cx, cy));
  return cells;
}

function giInsertWay(w, cells) {
  if (cells === null) giBig.push(w.id);
  else if (cells !== false)
    for (const k of cells) {
      let a = giWays.get(k);
      if (!a) giWays.set(k, (a = []));
      a.push(w.id);
    }
  giWCell.set(w.id, cells);
}

function giRemoveWay(w) {
  const cells = giWCell.get(w.id);
  if (cells === undefined || cells === false) return;
  giWCell.delete(w.id);
  if (cells === null) {
    const i = giBig.indexOf(w.id);
    if (i >= 0) giBig.splice(i, 1);
    return;
  }
  for (const k of cells) {
    const a = giWays.get(k);
    if (!a) continue;
    const i = a.indexOf(w.id);
    if (i >= 0) a.splice(i, 1);
    // dragging ways through the grid used to leave an empty array in every
    // cell they had ever touched, which adds up over a long editing session
    if (!a.length) giWays.delete(k);
  }
}

function giAddWay(w) {
  wbb(w);
  giInsertWay(w, giWayCells(w));
}

function giRefreshNode(n) {
  const k = giKey(giCell(n.x), giCell(n.y)),
    old = giNCell.get(n.id);
  if (old === k) return;
  if (old !== undefined) {
    const a = giNodes.get(old);
    if (a) {
      const i = a.indexOf(n.id);
      if (i >= 0) a.splice(i, 1);
      if (!a.length) giNodes.delete(old);
    }
  }
  giAddNode(n);
}

function giRefreshWay(w) {
  // the caller flagged this way as possibly moved, so never trust the cached
  // bounds here even if the data version happens to be unchanged
  w.bv = -1;
  wbb(w);
  const cells = giWayCells(w);
  if (cells === false) {
    giRemoveWay(w);
    giWCell.set(w.id, false);
    return;
  }
  const old = giWCell.get(w.id);
  if (cells === null && old === null) return;
  if (
    Array.isArray(cells) &&
    Array.isArray(old) &&
    cells.length === old.length &&
    cells.every((k, i) => k === old[i])
  )
    return;
  giRemoveWay(w);
  giInsertWay(w, cells);
}

function giEnsure() {
  if (
    !giAll &&
    !giAllWays &&
    !giDirtyN.size &&
    !giDirtyW.size &&
    giV === BV &&
    giN === nodes.size &&
    giW === ways.size
  )
    return;
  // adding or removing objects still needs a clean build, but a plain edit
  // only reindexes the objects touch() flagged.
  const full = giAll || giV > BV || giN !== nodes.size || giW !== ways.size;
  giAll = false;
  giV = BV;
  giN = nodes.size;
  giW = ways.size;
  if (full) {
    giNodes.clear();
    giWays.clear();
    giBig.length = 0;
    giNCell.clear();
    giWCell.clear();
    giDirtyN.clear();
    giDirtyW.clear();
    giAllWays = false;
    nodes.forEach(giAddNode);
    ways.forEach(giAddWay);
    return;
  }
  for (const id of giDirtyN) {
    const n = nodes.get(id);
    if (n) giRefreshNode(n);
  }
  if (giAllWays) {
    giAllWays = false;
    ways.forEach(giRefreshWay);
  } else
    for (const id of giDirtyW) {
      const w = ways.get(id);
      if (w) giRefreshWay(w);
    }
  giDirtyN.clear();
  giDirtyW.clear();
}

// in-place updates only work while the index is current. when it is not (the
// first frame after data was loaded or merged) remember the object instead of
// dropping the move: giEnsure will apply it.
function giTouchNode(n) {
  if (giV !== BV) giDirtyN.add(n.id);
  else giRefreshNode(n);
}

function giTouchWay(w) {
  if (giV !== BV) giDirtyW.add(w.id);
  else {
    giRemoveWay(w);
    giAddWay(w);
  }
}

function giQueryNodes(x0, y0, x1, y1) {
  giEnsure();
  const out = [],
    q = ++giQ,
    cx0 = giCell(Math.min(x0, x1)),
    cx1 = giCell(Math.max(x0, x1)),
    cy0 = giCell(Math.min(y0, y1)),
    cy1 = giCell(Math.max(y0, y1));
  // only fall back to a full scan when there are more cells than objects:
  // walking empty cells is much cheaper than touching every loaded node.
  if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > Math.max(nodes.size, 64)) {
    nodes.forEach((n) => {
      if (n._gq === q) return;
      n._gq = q;
      out.push(n);
    });
    return out;
  }
  for (let cx = cx0; cx <= cx1; cx++)
    for (let cy = cy0; cy <= cy1; cy++) {
      const a = giNodes.get(giKey(cx, cy));
      if (!a) continue;
      for (let i = 0; i < a.length; i++) {
        const n = nodes.get(a[i]);
        if (!n || n._gq === q) continue;
        n._gq = q;
        out.push(n);
      }
    }
  return out;
}

function giQueryWays(x0, y0, x1, y1) {
  giEnsure();
  const out = [],
    q = ++giQ,
    cx0 = giCell(Math.min(x0, x1)),
    cx1 = giCell(Math.max(x0, x1)),
    cy0 = giCell(Math.min(y0, y1)),
    cy1 = giCell(Math.max(y0, y1));
  const add = (id) => {
    const w = ways.get(id);
    if (!w || w._gq === q) return;
    w._gq = q;
    out.push(w);
  };
  if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > Math.max(ways.size, 64)) {
    ways.forEach((w) => add(w.id));
    return out;
  }
  for (let cx = cx0; cx <= cx1; cx++)
    for (let cy = cy0; cy <= cy1; cy++) {
      const a = giWays.get(giKey(cx, cy));
      if (a) for (let i = 0; i < a.length; i++) add(a[i]);
    }
  for (let i = 0; i < giBig.length; i++) add(giBig[i]);
  return out;
}

function dots(a, S, ox, oy, r, c0, c1) {
  // batched rects: one fill per colour instead of one fillRect per node.
  for (let p = 0; p < 2; p++) {
    let any = 0;
    g.beginPath();
    for (const n of a) {
      if (!!n.st !== !!p) continue;
      g.rect(n.x * S + ox - r, n.y * S + oy - r, 2 * r, 2 * r);
      any = 1;
    }
    if (any) {
      g.fillStyle = p ? c1 : c0;
      g.fill();
    }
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
  for (const w of giQueryWays(x0, y0, x1, y1)) {
    if (w.st == 3) continue;
    if (!has(w.t) && rel.has("w" + w.id)) continue;
    // the index can hand back a way whose bounds were never computed (data
    // reloaded under us). recompute rather than trusting w.b: costing one
    // compare per visible way is far cheaper than a blank frame.
    wbb(w);
    const b = w.b;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
    const s = sty(w),
      ar = !WF && isArea(w),
      key = (w.st ? "m" : s[0]) + (ar ? "2a" : s[1]);
    (by[key] || (by[key] = [])).push(w);
  }
  for (const s of Object.keys(by).sort((a, b) => b.length - a.length)) {
    const ar = s.length > 2;
    g.strokeStyle = ccol(SET_WAY[s[0]] || "other", CL[s[0]][ci]);
    g.setLineDash(s[0] == "d" ? [7 * z, 5 * z] : []);
    let reuse = 0; // the halo path below already holds every area in the group
    if (ar) {
      // one save/clip/stroke/restore for the whole style group instead of one
      // per area. clipping to the union keeps each halo inside the outlines,
      // so this looks the same as the old per-area clip without the cost.
      g.save();
      let any = 0,
        all = 1;
      g.beginPath();
      for (const w of by[s]) {
        const b = w.b;
        if ((b[2] - b[0]) * S < 5 && (b[3] - b[1]) * S < 5) {
          // tiny areas are left out of the halo pass only, so the path is not
          // the full outline in that case
          all = 0;
          continue;
        }
        if (wpathInto(w, S, ox, oy)) any = 1;
      }
      if (any) {
        g.clip();
        g.lineWidth = 9 * z;
        g.globalAlpha = 0.4;
        g.stroke();
      }
      g.restore();
      // clip() and save()/restore() leave the current path alone, so when no
      // area was skipped it is still exactly the outline geometry. stroking it
      // again halves the per-node work for a dense area group.
      reuse = any && all;
    }
    g.lineWidth = WF ? 1 : Math.max(1, +s[1] * z);
    if (reuse) g.stroke();
    else {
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
  }
  g.setLineDash([]);
  vp.length = vv.length = 0;
  const sv = V.z >= 17.5;
  for (const n of giQueryNodes(x0, y0, x1, y1)) {
    if (n.st == 3 || n.x < x0 || n.x > x1 || n.y < y0 || n.y > y1) continue;
    if (has(n.t)) vp.push(n);
    else if (sv || n.st) vv.push(n);
  }
  dots(
    vv,
    S,
    ox,
    oy,
    Math.max(1.5, 2 * z),
    ccol("node", dm ? "#999" : "#666"),
    "#f80",
  );
  dots(
    vp,
    S,
    ox,
    oy,
    Math.max(2.5, 4 * z),
    ccol("nodeTagged", dm ? "#0ff" : "#06c"),
    "#f80",
  );
}

function traces(S, ox, oy) {
  // a trace layer can hold hundreds of thousands of points. collect the
  // visible ones into one path and fill it once instead of per point.
  let any = 0;
  g.beginPath();
  trk.forEach((a) => {
    // traces arrive with world bounds attached, so one that is entirely off
    // screen costs a compare instead of thousands of point tests. entries from
    // older code paths have no bounds and are scanned as before.
    const bb = a.bb;
    if (bb) {
      const qx0 = bb[0] * S + ox,
        qx1 = bb[2] * S + ox,
        qy0 = bb[1] * S + oy,
        qy1 = bb[3] * S + oy;
      if (qx1 < -2 || qx0 > CW || qy1 < -2 || qy0 > CH) return;
    }
    for (let i = 0; i < a.length; i += 2) {
      const x = a[i] * S + ox,
        y = a[i + 1] * S + oy;
      if (x > -2 && x < CW && y > -2 && y < CH) {
        g.rect(x, y, 2, 2);
        any = 1;
      }
    }
  });
  if (any) {
    g.fillStyle = dm ? "#0a0" : "#080";
    g.fill();
  }
}

function over(S, ox, oy) {
  const scol = ccol("sel", "#f0f");
  g.strokeStyle = g.fillStyle = scol;
  const o = selo();
  if (o && sel.t == "w") {
    g.lineWidth = lw(o) + 4;
    g.globalAlpha = 0.55;
    wpath(o, S, ox, oy);
    g.stroke();
    g.globalAlpha = 1;
    g.beginPath();
    let any = 0;
    for (const id of o.n) {
      const n = nodes.get(id);
      if (!n) continue;
      g.rect(n.x * S + ox - 4, n.y * S + oy - 4, 8, 8);
      any = 1;
    }
    if (any) g.fill();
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
    g.strokeStyle = g.fillStyle = scol;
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
    g.strokeStyle = ccol("hover", dm ? "#ff0" : "#d60");
    g.lineWidth = 2;
    g.beginPath();
    g.arc(draft[0].x * S + ox, draft[0].y * S + oy, 9, 0, 7);
    g.stroke();
  }
  if (draft.length) {
    g.strokeStyle = g.fillStyle = ccol("draft", dm ? "#0ff" : "#00c");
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
    g.strokeStyle = scol;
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
