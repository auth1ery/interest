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

// subpixel.js - 7 decimal position snapping and the loupe

const snap7 = (v) => Math.round(v * 1e7) / 1e7;

function setPos(n, lat, lon) {
  n.lat = snap7(lat);
  n.lon = snap7(lon);
  n.x = X(n.lon);
  n.y = Y(n.lat);
  return n;
}

const tagsEq = (a, b) => {
  a = a || {};
  b = b || {};
  const ks = Object.keys(a);
  if (ks.length != Object.keys(b).length) return false;
  for (const k of ks) if (a[k] !== b[k]) return false;
  return true;
};

// called by touch() after it marks a node modified: moving a node back to
// exactly where the version on the server has it is not a change at all.
function stCheck(o) {
  if (o.st != 1 || o.lat === undefined || o.id === undefined) return;
  const b = typeof DIFF != "undefined" ? DIFF.base.get("n" + o.id) : null;
  if (!b || b.lat !== o.lat || b.lon !== o.lon || !tagsEq(b.t, o.t)) return;
  o.st = 0;
}

let LP = localStorage.getItem("lp") != "0";

const lpk = $("lp");

if (lpk) {
  lpk.checked = LP;
  lpk.onchange = () => {
    LP = lpk.checked;
    try {
      localStorage.setItem("lp", LP ? "1" : "0");
    } catch (e) {}
    draw();
  };
}

function lpToggle() {
  LP = !LP;
  try {
    localStorage.setItem("lp", LP ? "1" : "0");
  } catch (e) {}
  const e = $("lp");
  if (e) e.checked = LP;
  msg(t("loupe.toggle", { state: t(LP ? "app.on" : "app.off") }), true);
  draw();
}

let loupeC = null,
  loupeX = null;

function loupe() {
  if (!LP || !drag || !drag.mv || !(drag.node || drag.move)) return;
  const px = drag.px,
    py = drag.py;
  if (px == null || py == null) return;
  const R = 64,
    M = 4,
    D = R * 2,
    sr = D / M;
  let lx = px + 90,
    ly = py - 90;
  if (MOB()) {
    lx = px;
    ly = py - 100;
    if (ly - R < 0) ly = py + 100;
  } else {
    if (lx + R > CW) lx = px - 90;
    if (ly - R < 0) ly = py + 90;
  }
  lx = Math.max(R, Math.min(CW - R, lx));
  ly = Math.max(R, Math.min(CH - R, ly));
  const bw = Math.round(D * DPR),
    sw = sr * DPR;
  if (!loupeC) {
    loupeC = document.createElement("canvas");
    loupeX = loupeC.getContext("2d");
  }
  if (loupeC.width != bw || loupeC.height != bw) {
    loupeC.width = bw;
    loupeC.height = bw;
  }
  const sx = Math.max(0, Math.min(c.width - sw, (px - sr / 2) * DPR)),
    sy = Math.max(0, Math.min(c.height - sw, (py - sr / 2) * DPR));
  loupeX.setTransform(1, 0, 0, 1, 0, 0);
  loupeX.clearRect(0, 0, bw, bw);
  loupeX.drawImage(c, sx, sy, sw, sw, 0, 0, bw, bw);
  g.save();
  g.beginPath();
  g.arc(lx, ly, R, 0, Math.PI * 2);
  g.clip();
  g.drawImage(loupeC, 0, 0, bw, bw, lx - R, ly - R, D, D);
  g.restore();
  g.save();
  g.lineWidth = 1.5;
  g.strokeStyle = dm ? "rgba(255,255,255,.85)" : "rgba(0,0,0,.8)";
  g.beginPath();
  g.arc(lx, ly, R - 0.75, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = dm ? "#fff" : "#000";
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(lx - 7, ly);
  g.lineTo(lx + 7, ly);
  g.moveTo(lx, ly - 7);
  g.lineTo(lx, ly + 7);
  g.stroke();
  g.restore();
}
