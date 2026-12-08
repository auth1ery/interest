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

// shapes.js - rect and circle tools, tool switching

let SHP = [];

function rectPts(a, b, pu, pv) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l = Math.hypot(dx, dy) || 1,
    nx = dy / l,
    ny = -dx / l,
    w = (pu - a.x) * nx + (pv - a.y) * ny;
  return [
    a,
    b,
    { x: b.x + nx * w, y: b.y + ny * w },
    { x: a.x + nx * w, y: a.y + ny * w },
  ];
}

function circlePts(c0, p) {
  const r = Math.hypot(p.x - c0.x, p.y - c0.y),
    a0 = Math.atan2(p.y - c0.y, p.x - c0.x),
    N = 4 * Math.round(Math.max(3, Math.min(16, (r * SC()) / 6))),
    out = [];
  for (let i = 0; i < N; i++) {
    const a = a0 + (i * 2 * Math.PI) / N;
    out.push({ x: c0.x + r * Math.cos(a), y: c0.y + r * Math.sin(a) });
  }
  return out;
}

function shapeClick(x, y, alt) {
  if (tool != "rect" && tool != "circle") return false;
  if (!need()) return true;
  const s = snapAt(x, y, alt, false),
    h = s.h,
    p =
      h && h.k == "n" ? { n: h.o.id, x: h.o.x, y: h.o.y } : { x: s.u, y: s.v },
    last = SHP[SHP.length - 1];
  if (last && Math.hypot(p.x - last.x, p.y - last.y) * SC() < 4) return true;
  SHP.push(p);
  if (tool == "circle" && SHP.length == 2) {
    draft = circlePts(SHP[0], SHP[1]);
    SHP = [];
    finish(true);
  } else if (tool == "rect" && SHP.length == 3) {
    draft = rectPts(SHP[0], SHP[1], s.u, s.v);
    SHP = [];
    finish(true);
  } else draw();
  return true;
}

function shapeDraw(S, ox, oy) {
  if (tool != "rect" && tool != "circle") {
    SHP = [];
    return;
  }
  if (!SHP.length || !mouse) return;
  const [mu, mv] = s2u(mouse.x, mouse.y),
    m = { x: mu, y: mv },
    pts =
      tool == "circle"
        ? circlePts(SHP[0], m)
        : SHP.length == 1
          ? [SHP[0], m]
          : rectPts(SHP[0], SHP[1], mu, mv);
  g.save();
  g.strokeStyle = g.fillStyle = dm ? "#0ff" : "#00c";
  g.lineWidth = 3;
  g.globalAlpha = 0.8;
  g.beginPath();
  pts.forEach((p, i) => {
    const x = p.x * S + ox,
      y = p.y * S + oy;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  });
  if (pts.length > 2) g.closePath();
  g.stroke();
  for (const p of SHP) g.fillRect(p.x * S + ox - 4, p.y * S + oy - 4, 8, 8);
  g.restore();
}

$("mw").addEventListener("pointermove", () => {
  if (READY && SHP.length) draw();
});

// choosing the active tool again turns it off. every way of picking a tool
// (button, number key, command palette) goes through this so they all toggle.
function toolToggle(t) {
  setTool(tool == t ? "sel" : t);
}

function setTool(mode) {
  tool = mode;
  draft = [];
  SHP = [];
  pnote = null;
  lastClick = null;
  hov = null;
  hk = "";
  document.querySelectorAll('[data-a^="mode:"]').forEach((b) => {
    const lbl = t(b.dataset.l);
    b.textContent = b.dataset.a.slice(5) == tool ? "[" + lbl + "]" : lbl;
  });
  c.style.cursor = mode == "sel" ? "" : "crosshair";
  if (mode != "sel") select(null);
  else rsel();
  draw();
  msg(t(hint[mode]), true);
}
