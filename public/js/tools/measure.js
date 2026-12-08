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

// measure.js - measure tool: distance, bearing and area

const MEAS = { on: 0, pts: [], cur: null, done: 0, closed: 0, lc: null };

const mmll = (p) => ({ lat: LAT(p.y), lon: LON(p.x) });

function mbear(a, b) {
  const r = Math.PI / 180,
    dl = (b.lon - a.lon) * r,
    y = Math.sin(dl) * Math.cos(b.lat * r),
    x =
      Math.cos(a.lat * r) * Math.sin(b.lat * r) -
      Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function parea(ps) {
  if (ps.length < 3) return 0;
  const k = (6371008.8 * Math.PI) / 180,
    c0 = Math.cos((ps[0].lat * Math.PI) / 180),
    q = ps.map((p) => [(p.lon - ps[0].lon) * k * c0, (p.lat - ps[0].lat) * k]);
  let a = 0;
  for (let i = 0; i < q.length; i++) {
    const p = q[i],
      e = q[(i + 1) % q.length];
    a += p[0] * e[1] - e[0] * p[1];
  }
  return Math.abs(a) / 2;
}

function minfo() {
  const ps = MEAS.pts.slice();
  if (MEAS.cur && !MEAS.done) ps.push(MEAS.cur);
  const ll = ps.map(mmll),
    segs = [];
  for (let i = 0; i < ll.length - 1; i++)
    segs.push({ d: mdist(ll[i], ll[i + 1]), b: mbear(ll[i], ll[i + 1]) });
  if (MEAS.closed && ll.length > 2) {
    const l = ll[ll.length - 1];
    segs.push({ d: mdist(l, ll[0]), b: mbear(l, ll[0]) });
  }
  return {
    n: ps.length,
    segs,
    total: segs.reduce((s, x) => s + x.d, 0),
    area: ll.length > 2 ? parea(ll) : 0,
  };
}

function measText() {
  const m = minfo();
  if (!m.n) return t("measure.status");
  const l = m.segs[m.segs.length - 1],
    vars = {
      n: m.n,
      total: fm(m.total),
      bearing: l ? l.b.toFixed(0) : "",
      area: m.area ? fa(m.area) : "",
    };
  if (l && m.area) return t("measure.bearing_area", vars);
  if (l) return t("measure.bearing", vars);
  return t("measure.points", vars);
}

const measMsg = () => msg(measText(), 1);

function measActive() {
  if (MEAS.on && tool != "sel") measOff();
  return MEAS.on;
}

function mpick(x, y, alt) {
  const h = alt ? null : hit(x, y, 0);
  if (h && h.k == "n") return { x: h.o.x, y: h.o.y };
  if (h && h.k == "s") return { x: h.x, y: h.y };
  const [u, v] = s2u(x, y);
  return { x: u, y: v };
}

function measClear() {
  MEAS.pts = [];
  MEAS.cur = null;
  MEAS.done = 0;
  MEAS.closed = 0;
  MEAS.lc = null;
  measMsg();
  rsel();
  draw();
}

function measDone() {
  if (MEAS.pts.length < 2) return;
  MEAS.done = 1;
  MEAS.cur = null;
  measMsg();
  rsel();
  draw();
}

function measOff() {
  MEAS.on = 0;
  MEAS.pts = [];
  MEAS.cur = null;
  MEAS.done = 0;
  MEAS.closed = 0;
  hov = null;
  // measMove() drove hover() while measuring, so the cached hit key can be
  // stale; clearing it makes the next hover redraw the highlight.
  hk = "";
  c.style.cursor = "";
  msg(t("measure.off"), 1);
  rsel();
  draw();
}

function measToggle() {
  if (MEAS.on) {
    measOff();
    return;
  }
  setTool("sel");
  select(null);
  MEAS.on = 1;
  MEAS.pts = [];
  MEAS.cur = null;
  MEAS.done = 0;
  MEAS.closed = 0;
  c.style.cursor = "crosshair";
  measMsg();
  rsel();
  draw();
}

function measClick(x, y, alt) {
  if (!measActive()) return false;
  const now = Date.now();
  if (MEAS.done) {
    MEAS.pts = [];
    MEAS.done = 0;
    MEAS.closed = 0;
  } else if (
    MEAS.lc &&
    now - MEAS.lc.t < 350 &&
    Math.hypot(MEAS.lc.x - x, MEAS.lc.y - y) < 10
  ) {
    measDone();
    return true;
  }
  MEAS.lc = { t: now, x, y };
  const f = MEAS.pts[0];
  if (MEAS.pts.length > 2) {
    const [fx, fy] = u2s(f.x, f.y);
    if (Math.hypot(fx - x, fy - y) < 12) {
      MEAS.closed = 1;
      MEAS.done = 1;
      MEAS.cur = null;
      measMsg();
      rsel();
      draw();
      return true;
    }
  }
  MEAS.pts.push(mpick(x, y, alt));
  measMsg();
  rsel();
  draw();
  return true;
}

function measMove(e) {
  const h = e.altKey ? null : hit(e.offsetX, e.offsetY, 0);
  hov = h ? { h } : null;
  MEAS.cur = mpick(e.offsetX, e.offsetY, e.altKey);
  measMsg();
  draw();
}

function measDraw(S, ox, oy) {
  if (!MEAS.on) return;
  const ps = MEAS.pts.slice();
  if (MEAS.cur && !MEAS.done) ps.push(MEAS.cur);
  if (!ps.length) return;
  const sp = ps.map((p) => [p.x * S + ox, p.y * S + oy]),
    col = dm ? "#0f0" : "#080";
  g.save();
  g.strokeStyle = g.fillStyle = col;
  g.lineWidth = 2;
  g.setLineDash([6, 4]);
  g.beginPath();
  sp.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (MEAS.closed) g.closePath();
  g.stroke();
  if (sp.length > 2) {
    g.globalAlpha = 0.12;
    g.fill();
    g.globalAlpha = 1;
  }
  g.setLineDash([]);
  sp.forEach(([x, y]) => g.fillRect(x - 3, y - 3, 6, 6));
  g.font = "11px monospace";
  g.textAlign = "center";
  g.lineWidth = 3;
  g.strokeStyle = dm ? "#000" : "#fff";
  const n = MEAS.closed ? sp.length : sp.length - 1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % sp.length,
      t = fm(mdist(mmll(ps[i]), mmll(ps[j]))),
      mx = (sp[i][0] + sp[j][0]) / 2,
      my = (sp[i][1] + sp[j][1]) / 2 - 5;
    g.strokeText(t, mx, my);
    g.fillText(t, mx, my);
  }
  g.restore();
}

PANELS.push({
  id: "meas",
  title: "panel.measure",
  open: 1,
  when: () => MEAS.on,
  render: (b) => {
    const m = minfo();
    if (!m.n) {
      plin(b, t("measure.click"));
      plin(b, t("measure.close_hint"));
    } else {
      plin(b, t("measure.total", { n: m.n, total: fm(m.total) }));
      m.segs
        .slice(0, 12)
        .forEach((s, i) =>
          plin(
            b,
            t("measure.segment", {
              i: i + 1,
              dist: fm(s.d),
              bearing: s.b.toFixed(0),
            }),
          ),
        );
      if (m.area) plin(b, t("measure.area", { area: fa(m.area) }));
    }
    b.append(
      el("button", { textContent: t("app.clear"), onclick: measClear }),
      el("button", {
        textContent: t("app.copy"),
        onclick: () => copyText(measText()),
      }),
      el("button", { textContent: t("app.exit"), onclick: measOff }),
    );
  },
});
