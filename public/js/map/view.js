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

// view.js - draw loop, resize, zoom, fit, jump

function draw() {
  if (!raf) raf = requestAnimationFrame(paint);
}

function size() {
  const ow = CW,
    oh = CH;
  DPR = Math.min(window.devicePixelRatio || 1, 3);
  CW = c.clientWidth;
  CH = c.clientHeight;
  // on a phone the canvas grows and shrinks as the action bar, sheet and
  // keyboard come and go. the view is stored as its center, so without this
  // the map would slide under your finger every time. keep the top left fixed.
  if (MOB() && ow && oh && CW && CH && (ow != CW || oh != CH)) {
    const S = SC();
    V.x += (CW - ow) / 2 / S;
    V.y += (CH - oh) / 2 / S;
    clampV();
  }
  const nw = Math.round(CW * DPR),
    nh = Math.round(CH * DPR);
  if (c.width !== nw) c.width = nw;
  if (c.height !== nh) c.height = nh;
  if (!CW || !CH) return;
  draw();
}

function paint() {
  raf = 0;
  if (!CW || !CH) return;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  dm = (src != "osm" && src != "none") || (src == "none" && dark);
  const S = SC(),
    ox = CW / 2 - V.x * S,
    oy = CH / 2 - V.y * S;
  g.fillStyle = bgc(src);
  g.fillRect(0, 0, CW, CH);
  // panning redraws every frame at an unchanged zoom: only touch the dom when
  // the text really changed
  const zt = "z" + V.z.toFixed(1),
    zl = $("zl");
  if (zl.textContent !== zt) zl.textContent = zt;
  tiles(S);
  swipeDraw(S);
  if (L.t) traces(S, ox, oy);
  if (lines.length || wpts.length) gpxl(S, ox, oy);
  if (L.d && V.z >= 14.5) {
    data(S, ox, oy);
    rdata(S, ox, oy);
  }
  plow(S, ox, oy);
  labels(S, ox, oy);
  if (L.n) nts(S, ox, oy);
  svDraw(S, ox, oy);
  diffDraw(S, ox, oy);
  over(S, ox, oy);
  gpsDraw(S, ox, oy);
  measDraw(S, ox, oy);
  msDraw(S, ox, oy);
  shapeDraw(S, ox, oy);
  autoDraw(S, ox, oy);
  scalebar();
  loupe();
  autoSync();
  vtick();
}

function zoomAt(x, y, z) {
  z = Math.max(2, Math.min(21, z));
  const S = SC(),
    u = V.x + (x - CW / 2) / S,
    v = V.y + (y - CH / 2) / S;
  V.z = z;
  const S2 = SC();
  V.x = u - (x - CW / 2) / S2;
  V.y = v - (y - CH / 2) / S2;
  clampV();
  draw();
  refresh();
}

function fit(x0, y0, x1, y1) {
  V.x = (x0 + x1) / 2;
  V.y = (y0 + y1) / 2;
  const w = Math.max(x1 - x0, 1e-7),
    h = Math.max(y1 - y0, 1e-7);
  V.z = Math.max(
    2,
    Math.min(18, Math.log2(Math.min(CW / w, CH / h) / 256) - 0.2),
  );
  clampV();
  draw();
  refresh();
}

function jump(lat, lon, z) {
  V.x = X(lon);
  V.y = Y(lat);
  V.z = z;
  clampV();
  draw();
  refresh();
}
