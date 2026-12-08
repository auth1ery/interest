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

// auto.js - line and area auto-complete (the ghost line and ghost area)

const AUTO = {
  en: localStorage.getItem("ac") != "0",
  g: null,
  sig: "",
  tm: 0,
  tries: 0,
  ack: 0,
  half: 512,
  step: 3,
  max: 300,
  back: 4,
  cv: document.createElement("canvas"),
};

function offU() {
  const o = OFFS[src] || [0, 0],
    m = mpp() * SC();
  return [o[0] / m, -o[1] / m];
}

function cd(r1, g1, b1, r2, g2, b2) {
  const rm = (r1 + r2) / 2,
    dr = r1 - r2,
    dg = g1 - g2,
    db = b1 - b2;
  return Math.sqrt(
    (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db,
  );
}

function grab(cx, cy, tz, half) {
  const n = 1 << tz,
    W = 256 * n,
    size = half * 2,
    x0 = cx * W - half,
    y0 = cy * W - half,
    cv = AUTO.cv;
  if (cv.width != size) {
    cv.width = size;
    cv.height = size;
  }
  const ctx2 = cv.getContext("2d", { willReadFrequently: true });
  ctx2.fillStyle = "#808080";
  ctx2.fillRect(0, 0, size, size);
  const tx0 = Math.floor(x0 / 256),
    tx1 = Math.floor((x0 + size - 1) / 256),
    ty0 = Math.floor(y0 / 256),
    ty1 = Math.floor((y0 + size - 1) / 256);
  let wait = false,
    bad = false;
  for (let tx = tx0; tx <= tx1; tx++)
    for (let ty = ty0; ty <= ty1; ty++) {
      if (ty < 0 || ty >= n) continue;
      const t = tile(tz, ((tx % n) + n) % n, ty);
      if (t.ld == 1)
        ctx2.drawImage(t, Math.round(tx * 256 - x0), Math.round(ty * 256 - y0));
      else if (t.ld == -1) bad = true;
      else wait = true;
    }
  if (wait) return { err: "wait" };
  // a failed tile is still the grey background here, and tracing over that
  // would follow nothing on the map, so report it instead of guessing
  if (bad) return { err: "tile" };
  try {
    const im = ctx2.getImageData(0, 0, size, size);
    return { d: im.data, size, x0, y0, W };
  } catch (e) {
    return { err: "cors" };
  }
}

function smp(img, x, y, o) {
  const ix = Math.round(x),
    iy = Math.round(y),
    d = img.d,
    sz = img.size;
  let r = 0,
    gg = 0,
    b = 0,
    k = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const xx = ix + i,
        yy = iy + j;
      if (xx < 0 || yy < 0 || xx >= sz || yy >= sz) continue;
      const q = (yy * sz + xx) * 4;
      r += d[q];
      gg += d[q + 1];
      b += d[q + 2];
      k++;
    }
  if (!k) return null;
  o[0] = r / k;
  o[1] = gg / k;
  o[2] = b / k;
  return o;
}

function refColor(img, x, y, dir, len) {
  const rs = [],
    gs = [],
    bs = [],
    tmp = [0, 0, 0];
  for (let t = 0; t <= Math.min(len, 24); t += 2) {
    const s = smp(img, x - dir[0] * t, y - dir[1] * t, tmp);
    if (!s) continue;
    rs.push(s[0]);
    gs.push(s[1]);
    bs.push(s[2]);
  }
  if (!rs.length) return null;
  const med = (a) => a.slice().sort((u, v) => u - v)[a.length >> 1],
    col = [med(rs), med(gs), med(bs)];
  let sp = 0;
  for (let i = 0; i < rs.length; i++)
    sp += cd(rs[i], gs[i], bs[i], col[0], col[1], col[2]);
  return { c: col, sp: sp / rs.length };
}

function xsec(img, px, py, dx, dy, R, col, thr) {
  const arr = new Float32Array(2 * R + 1),
    tmp = [0, 0, 0];
  for (let o = -R; o <= R; o++) {
    const s = smp(img, px - dy * o, py + dx * o, tmp);
    arr[o + R] = s ? cd(s[0], s[1], s[2], col[0], col[1], col[2]) : 999;
  }
  return arr;
}

function region(arr, R, thr, reach) {
  let best = -1e9,
    bd = 1e9;
  for (let o = -reach; o <= reach; o++)
    if (arr[o + R] < thr && Math.abs(o) < bd) {
      bd = Math.abs(o);
      best = o;
    }
  if (best == -1e9) return null;
  let a = best,
    b = best,
    gap = 0;
  for (let o = best - 1; o >= -R; o--) {
    if (arr[o + R] < thr) {
      a = o;
      gap = 0;
    } else if (++gap > 1) break;
  }
  gap = 0;
  for (let o = best + 1; o <= R; o++) {
    if (arr[o + R] < thr) {
      b = o;
      gap = 0;
    } else if (++gap > 1) break;
  }
  return { a, b, mid: (a + b) / 2, w: b - a + 1 };
}

function sideRun(arr, R, thr, a, b, minRun) {
  let run = 0;
  for (let o = -R; o <= R; o++) {
    if (o >= a - 2 && o <= b + 2) {
      run = 0;
      continue;
    }
    if (arr[o + R] < thr) {
      if (++run >= minRun) return true;
    } else run = 0;
  }
  return false;
}

function dp(a, eps) {
  if (a.length < 3) return a.slice();
  const keep = new Uint8Array(a.length),
    stack = [[0, a.length - 1]],
    eps2 = eps * eps;
  keep[0] = keep[a.length - 1] = 1;
  while (stack.length) {
    const [s, e] = stack.pop();
    let md2 = 0,
      mi = -1;
    for (let i = s + 1; i < e; i++) {
      const d2 = sd(a[i][0], a[i][1], a[s][0], a[s][1], a[e][0], a[e][1])[0];
      if (d2 > md2) {
        md2 = d2;
        mi = i;
      }
    }
    if (md2 > eps2 && mi > 0) {
      keep[mi] = 1;
      stack.push([s, mi], [mi, e]);
    }
  }
  return a.filter((_, i) => keep[i]);
}

function autoRun() {
  AUTO.tm = 0;
  if (draft.length < 2) return;
  const l = draft[draft.length - 1],
    p = draft[draft.length - 2],
    tz = Math.min(Math.round(V.z), 19),
    W = 256 * (1 << tz),
    off = offU(),
    tl = [l.x - off[0], l.y - off[1]],
    tp = [p.x - off[0], p.y - off[1]],
    img = grab(tl[0], tl[1], tz, AUTO.half);
  if (img.err == "wait") {
    if (AUTO.tries++ < 10) AUTO.tm = setTimeout(autoRun, 300);
    return;
  }
  if (img.err == "tile") {
    msg("autocomplete: imagery tiles did not load, try again");
    return;
  }
  if (img.err) {
    msg("autocomplete: imagery blocked by cors, try another layer");
    return;
  }
  const lx = tl[0] * W - img.x0,
    ly = tl[1] * W - img.y0,
    dx = (tl[0] - tp[0]) * W,
    dy = (tl[1] - tp[1]) * W,
    len = Math.hypot(dx, dy);
  if (len < 2) return;
  let dir = [dx / len, dy / len];
  const ref = refColor(img, lx, ly, dir, len);
  if (!ref) {
    msg("autocomplete: last point is outside the imagery");
    return;
  }
  const col = ref.c.slice(),
    thr = Math.min(90, 26 + 2.2 * ref.sp),
    a0 = xsec(img, lx, ly, dir[0], dir[1], 40, col, thr),
    r0 = region(a0, 40, thr, 4);
  if (!r0 || r0.a <= -39 || r0.b >= 39) {
    msg("autocomplete: no clear line colour at the last point");
    return;
  }
  let refW = Math.max(2, Math.min(40, r0.w)),
    pos = [lx, ly],
    bad = 0,
    why = "";
  const pts = [pos];
  for (let i = 0; i < AUTO.max; i++) {
    const bx = pos[0] + dir[0] * AUTO.step,
      by = pos[1] + dir[1] * AUTO.step;
    if (bx < 48 || by < 48 || bx > img.size - 48 || by > img.size - 48) {
      why = "window edge, accept to keep going";
      break;
    }
    const R = Math.ceil(refW * 2.5) + 6,
      reach = Math.ceil(refW * 0.5) + 3,
      arr = xsec(img, bx, by, dir[0], dir[1], R, col, thr),
      rg = region(arr, R, thr, reach);
    let miss = "";
    if (!rg) miss = "colour changed";
    else if (
      sideRun(arr, R, thr, rg.a, rg.b, Math.max(3, Math.round(refW * 0.6)))
    )
      miss = "junction or parallel feature";
    else if (rg.w / refW < 0.5 || rg.w / refW > 1.8) miss = "width changed";
    if (miss) {
      if (++bad >= 2) {
        why = miss;
        break;
      }
      pos = [bx, by];
      pts.push(pos);
      continue;
    }
    bad = 0;
    const cor = Math.max(-2.5, Math.min(2.5, rg.mid)),
      cen = [bx - dir[1] * cor, by + dir[0] * cor],
      vx = cen[0] - pos[0],
      vy = cen[1] - pos[1],
      vl = Math.hypot(vx, vy) || 1,
      nx = dir[0] * 0.7 + (vx / vl) * 0.3,
      ny = dir[1] * 0.7 + (vy / vl) * 0.3,
      nl = Math.hypot(nx, ny) || 1,
      s = smp(img, cen[0], cen[1], [0, 0, 0]);
    dir = [nx / nl, ny / nl];
    if (s) for (let k = 0; k < 3; k++) col[k] += (s[k] - col[k]) * 0.04;
    refW = refW * 0.9 + rg.w * 0.1;
    pos = cen;
    pts.push(pos);
  }
  if (!why) why = "step limit";
  const back = why.startsWith("window") ? 0 : bad + AUTO.back;
  pts.length = Math.max(1, pts.length - back);
  const sp = dp(pts, 1.2);
  if (pts.length < 4 || sp.length < 2) {
    AUTO.g = null;
    msg("autocomplete: " + why);
    draw();
    return;
  }
  const out = sp.slice(1).map((q) => ({
    x: (img.x0 + q[0]) / W + off[0],
    y: (img.y0 + q[1]) / W + off[1],
  }));
  let tot = 0,
    pa = { lat: LAT(l.y), lon: LON(l.x) };
  for (const q of out) {
    const pb = { lat: LAT(q.y), lon: LON(q.x) };
    tot += mdist(pa, pb);
    pa = pb;
  }
  AUTO.g = { pts: out, len: fm(tot), why };
  msg(
    "autocomplete stopped: " + why + ". can be inaccurate, check the imagery",
  );
  draw();
}

function autoClear() {
  clearTimeout(AUTO.tm);
  AUTO.tm = 0;
  AUTO.g = null;
  AUTO.sig = "";
  draw();
}

function autoSync() {
  const base = AUTO.en && src != "none" && V.z >= 16 && !ptr.size && !drag,
    mode = !base
      ? ""
      : tool == "way" && draft.length >= 2
        ? "line"
        : tool == "area" && !draft.length && mouse
          ? "area"
          : "";
  if (!mode) {
    if (AUTO.g || AUTO.sig) autoClear();
    return;
  }
  let sig, delay;
  if (mode == "line") {
    const l = draft[draft.length - 1];
    sig =
      "l:" +
      draft.length +
      ":" +
      l.x +
      ":" +
      l.y +
      ":" +
      src +
      ":" +
      Math.round(V.z);
    delay = 60;
  } else {
    const u = s2u(mouse.x, mouse.y);
    if (AUTO.g && AUTO.g.closed && pip(u, AUTO.g.pts)) return;
    if (AUTO.skip) {
      if (pip(u, AUTO.skip)) {
        AUTO.g = null;
        return;
      }
      AUTO.skip = null;
    }
    sig = areaSig();
    delay = 250;
  }
  if (sig == AUTO.sig) return;
  AUTO.sig = sig;
  AUTO.g = null;
  AUTO.tries = 0;
  clearTimeout(AUTO.tm);
  AUTO.tm = setTimeout(mode == "area" ? autoArea : autoRun, delay);
}

function autoToggle() {
  AUTO.en = !AUTO.en;
  try {
    localStorage.setItem("ac", AUTO.en ? "1" : "0");
  } catch (e) {}
  autoClear();
  msg("autocomplete " + (AUTO.en ? "on" : "off"));
}

function autoAccept() {
  const a = AUTO.g;
  if (!a) return;
  if (
    a.closed ? tool != "area" || draft.length : tool != "way" || !draft.length
  )
    return;
  if (!AUTO.ack) {
    if (
      !confirm(
        "autocomplete is a guess from imagery colour and can be wrong. check every node or trace against the imagery before uploading! accept?",
      )
    )
      return;
    AUTO.ack = 1;
  }
  hov = null;
  if (a.closed) {
    draft = a.pts.map((p) => ({ x: p.x, y: p.y }));
    AUTO.skip = a.pts;
    AUTO.g = null;
    AUTO.sig = "";
    finish(true);
    msg("accepted area, tag it and check the outline against the imagery");
    return;
  }
  for (const p of a.pts) draft.push({ x: p.x, y: p.y });
  AUTO.g = null;
  AUTO.sig = "";
  draw();
  msg("accepted " + a.pts.length + " points, check them against the imagery");
}

function autoDraw(S, ox, oy) {
  const a = AUTO.g;
  if (!a || (!a.closed && !draft.length)) return;
  const col = dm ? "#ff0" : "#d60",
    l1 = a.closed
      ? "tab accept area, " + a.len + " | esc dismiss"
      : "tab accept " + a.pts.length + " pts, " + a.len + " | esc dismiss",
    l2 = "may be inaccurate, check against imagery";
  let ax, ay;
  g.save();
  g.strokeStyle = g.fillStyle = col;
  g.lineWidth = 4;
  g.setLineDash([8, 6]);
  g.beginPath();
  if (a.closed) {
    a.pts.forEach((p, i) => {
      const x = p.x * S + ox,
        y = p.y * S + oy;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.closePath();
    g.globalAlpha = 0.18;
    g.fill();
    g.globalAlpha = 0.7;
    g.stroke();
    g.setLineDash([]);
    ax = (mouse ? mouse.x : CW / 2) + 14;
    ay = (mouse ? mouse.y : CH / 2) + 14;
  } else {
    const l = draft[draft.length - 1],
      t = a.pts[a.pts.length - 1],
      tx = t.x * S + ox,
      ty = t.y * S + oy;
    g.globalAlpha = 0.65;
    g.moveTo(l.x * S + ox, l.y * S + oy);
    for (const p of a.pts) g.lineTo(p.x * S + ox, p.y * S + oy);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(tx, ty, 5, 0, 7);
    g.fill();
    ax = tx + 10;
    ay = ty - 36;
  }
  g.globalAlpha = 1;
  g.font = "11px monospace";
  const w = Math.max(g.measureText(l1).width, g.measureText(l2).width) + 10,
    bx = Math.max(2, Math.min(ax, CW - w - 2)),
    by = Math.max(2, Math.min(ay, CH - 34));
  g.fillStyle = dm ? "#000" : "#fff";
  g.fillRect(bx, by, w, 30);
  g.strokeStyle = col;
  g.lineWidth = 1;
  g.strokeRect(bx + 0.5, by + 0.5, w - 1, 29);
  g.fillStyle = dm ? "#fff" : "#000";
  g.fillText(l1, bx + 5, by + 12);
  g.fillStyle = dm ? "#fc3" : "#a60";
  g.fillText(l2, bx + 5, by + 25);
  g.restore();
}

const SL = new Float32Array(256);

for (let i = 0; i < 256; i++) {
  const v = i / 255;
  SL[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function lab(r, gg, b, o, k) {
  const R = SL[r],
    G = SL[gg],
    B = SL[b],
    f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116),
    x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047),
    y = f(0.2126 * R + 0.7152 * G + 0.0722 * B),
    z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  o[k] = 116 * y - 16; // thousand yard stare
  o[k + 1] = 500 * (x - y);
  o[k + 2] = 200 * (y - z);
}

function pip(u, pts) {
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i],
      b = pts[j];
    if (
      a.y > u[1] != b.y > u[1] &&
      u[0] < ((b.x - a.x) * (u[1] - a.y)) / (b.y - a.y) + a.x
    )
      ins = !ins;
  }
  return ins;
}

function mtrace(m, w, h) {
  let s = -1;
  for (let i = 0; i < m.length; i++)
    if (m[i]) {
      s = i;
      break;
    }
  if (s < 0) return null;
  const DX = [-1, -1, 0, 1, 1, 1, 0, -1],
    DY = [0, -1, -1, -1, 0, 1, 1, 1],
    on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] == 1,
    sx = s % w,
    sy = (s / w) | 0,
    out = [[sx, sy]];
  let cx = sx,
    cy = sy,
    b = 0,
    lim = w * h * 2;
  while (lim-- > 0) {
    let moved = false;
    for (let i = 1; i <= 8; i++) {
      const d = (b + i) & 7,
        nx = cx + DX[d],
        ny = cy + DY[d];
      if (!on(nx, ny)) continue;
      const pd = (b + i - 1) & 7,
        bx = cx + DX[pd] - nx,
        by = cy + DY[pd] - ny;
      cx = nx;
      cy = ny;
      for (let k = 0; k < 8; k++)
        if (DX[k] == bx && DY[k] == by) {
          b = k;
          break;
        }
      moved = true;
      break;
    }
    if (!moved) break;
    if (cx == sx && cy == sy && b == 0) break;
    out.push([cx, cy]);
  }
  return out;
}

function areaSig() {
  const u = s2u(mouse.x, mouse.y);
  return (
    "a:" +
    u[0].toFixed(7) +
    ":" +
    u[1].toFixed(7) +
    ":" +
    src +
    ":" +
    Math.round(V.z)
  );
}

function autoArea() {
  AUTO.tm = 0;
  if (!mouse) return;
  const f = 2,
    tz = Math.min(Math.round(V.z), 19),
    W = 256 * (1 << tz),
    off = offU(),
    u = s2u(mouse.x, mouse.y),
    tu = [u[0] - off[0], u[1] - off[1]],
    img = grab(tu[0], tu[1], tz, AUTO.half);
  if (img.err == "wait") {
    if (AUTO.tries++ < 10) AUTO.tm = setTimeout(autoArea, 300);
    return;
  }
  if (img.err == "tile") {
    msg("autocomplete: imagery tiles did not load, try again");
    return;
  }
  if (img.err) {
    msg("autocomplete: imagery blocked by cors, try another layer");
    return;
  }
  const gw = (img.size / f) | 0,
    n = gw * gw,
    d = img.d,
    sz = img.size,
    lb = new Float32Array(n * 3),
    got = new Uint8Array(n),
    kk = f * f;
  const getLab = (x, y) => {
    const idx = y * gw + x;
    if (!got[idx]) {
      got[idx] = 1;
      let r = 0,
        gg = 0,
        b = 0;
      const bx = x * f,
        by = y * f;
      for (let j = 0; j < f; j++)
        for (let i = 0; i < f; i++) {
          const q = ((by + j) * sz + bx + i) * 4;
          r += d[q];
          gg += d[q + 1];
          b += d[q + 2];
        }
      lab(
        Math.round(r / kk),
        Math.round(gg / kk),
        Math.round(b / kk),
        lb,
        idx * 3,
      );
    }
    return idx * 3;
  };
  const sx = Math.max(
      3,
      Math.min(gw - 4, Math.round((tu[0] * W - img.x0) / f)),
    ),
    sy = Math.max(3, Math.min(gw - 4, Math.round((tu[1] * W - img.y0) / f)));
  let sl = 0,
    sa = 0,
    sb = 0,
    cnt = 0;
  for (let j = -3; j <= 3; j++)
    for (let i = -3; i <= 3; i++) {
      const k = getLab(sx + i, sy + j);
      sl += lb[k];
      sa += lb[k + 1];
      sb += lb[k + 2];
      cnt++;
    }
  sl /= cnt;
  sa /= cnt;
  sb /= cnt;
  let spread = 0;
  for (let j = -3; j <= 3; j++)
    for (let i = -3; i <= 3; i++) {
      const k = ((sy + j) * gw + sx + i) * 3;
      spread += Math.hypot(lb[k] - sl, lb[k + 1] - sa, lb[k + 2] - sb);
    }
  spread /= cnt;
  const thr = Math.max(12, Math.min(38, 9 + 2.5 * spread)),
    thr2 = thr * thr,
    mask = new Uint8Array(n),
    stack = new Int32Array(n),
    si = sy * gw + sx;
  let top = 0,
    area = 0,
    edge = false,
    minX = sx,
    maxX = sx,
    minY = sy,
    maxY = sy;
  mask[si] = 1;
  stack[top++] = si;
  while (top) {
    const p = stack[--top],
      x = p % gw,
      y = (p / gw) | 0;
    area++;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (x == 0 || y == 0 || x == gw - 1 || y == gw - 1 || area > 80000) {
      edge = true;
      break;
    }
    for (let k = 0; k < 4; k++) {
      const nx = x + (k == 0 ? 1 : k == 1 ? -1 : 0),
        ny = y + (k == 2 ? 1 : k == 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= gw || ny >= gw) continue;
      const ni = ny * gw + nx;
      if (mask[ni]) continue;
      const q = getLab(nx, ny),
        dl = lb[q] - sl,
        da = lb[q + 1] - sa,
        db = lb[q + 2] - sb;
      if (dl * dl + da * da + db * db < thr2) {
        mask[ni] = 1;
        stack[top++] = ni;
      }
    }
  }
  if (edge) {
    msg("autocomplete: region is bigger than the window, zoom out!");
    return;
  }
  if (area < 30) {
    msg("autocomplete: region too small or too noisy here");
    return;
  }
  const m2 = new Uint8Array(n),
    y0 = Math.max(1, minY - 1),
    y1 = Math.min(gw - 2, maxY + 1),
    x0 = Math.max(1, minX - 1),
    x1 = Math.min(gw - 2, maxX + 1);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      let c2 = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) c2 += mask[(y + j) * gw + x + i];
      m2[y * gw + x] = c2 >= 5 ? 1 : 0;
    }
  const ring = mtrace(m2, gw, gw);
  if (!ring || ring.length < 8) {
    msg("autocomplete: could not outline this region!");
    return;
  }
  const closed = ring.concat([ring[0]]);
  let eps = 1.2,
    simp = dp(closed, eps);
  while (simp.length > 150 && eps < 10) {
    eps *= 1.5;
    simp = dp(closed, eps);
  }
  simp.pop();
  if (simp.length < 3) {
    msg("autocomplete: could not outline this region!");
    return;
  }
  const out = simp.map((q) => ({
      x: (img.x0 + q[0] * f + f / 2) / W + off[0],
      y: (img.y0 + q[1] * f + f / 2) / W + off[1],
    })),
    k = (6371008.8 * Math.PI) / 180,
    lat0 = LAT(out[0].y),
    lon0 = LON(out[0].x),
    c0 = Math.cos((lat0 * Math.PI) / 180);
  let ar = 0;
  for (let i = 0; i < out.length; i++) {
    const a = out[i],
      b = out[(i + 1) % out.length],
      ax = (LON(a.x) - lon0) * k * c0,
      ay = (LAT(a.y) - lat0) * k,
      bx = (LON(b.x) - lon0) * k * c0,
      by = (LAT(b.y) - lat0) * k;
    ar += ax * by - bx * ay;
  }
  AUTO.g = { closed: true, pts: out, len: fa(Math.abs(ar) / 2), why: "" };
  msg("autocomplete area ready. can be inaccurate, check the imagery");
  draw();
}

function autoDismiss() {
  if (AUTO.g && AUTO.g.closed) AUTO.skip = AUTO.g.pts;
  AUTO.g = null;
  draw();
}
