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

// gps.js - follow-me location with accuracy circle and heading

const GPS = { p: null, id: 0, follow: 0 };

function gpsStop() {
  if (GPS.id) navigator.geolocation.clearWatch(GPS.id);
  GPS.id = 0;
  GPS.follow = 0;
  GPS.p = null;
  draw();
}

function gpsCenter(z) {
  V.x = GPS.p.x;
  V.y = GPS.p.y;
  if (z) V.z = Math.max(V.z, z);
  clampV();
  draw();
  refresh();
}

function locate() {
  if (!navigator.geolocation) {
    msg(t("gps.unavailable"));
    return;
  }
  if (GPS.id && GPS.follow) {
    gpsStop();
    msg(t("gps.off"), true);
    return;
  }
  if (GPS.id && GPS.p) {
    GPS.follow = 1;
    gpsCenter(0);
    msg(t("gps.following"), true);
    return;
  }
  msg(t("gps.locating"), true);
  GPS.follow = 1;
  GPS.id = navigator.geolocation.watchPosition(
    (p) => {
      const first = !GPS.p;
      GPS.p = {
        x: X(p.coords.longitude),
        y: Y(p.coords.latitude),
        acc: p.coords.accuracy,
        hd: p.coords.heading,
      };
      if (first) gpsCenter(17);
      else if (GPS.follow) gpsCenter(0);
      else draw();
    },
    (e) => {
      msg(t("gps.failed", { msg: e.message }), 0, 1);
      gpsStop();
    },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
  );
}

function gpsDraw(S, ox, oy) {
  const p = GPS.p;
  if (!p) return;
  const x = p.x * S + ox,
    y = p.y * S + oy,
    r = Math.max(6, p.acc / mpp());
  g.fillStyle = "rgba(0,120,255,0.15)";
  g.strokeStyle = "rgba(0,120,255,0.6)";
  g.lineWidth = 1;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.stroke();
  if (p.hd != null && isFinite(p.hd)) {
    const a = ((p.hd - 90) * Math.PI) / 180;
    g.fillStyle = "#07f";
    g.beginPath();
    g.moveTo(x + 16 * Math.cos(a), y + 16 * Math.sin(a));
    g.lineTo(x + 8 * Math.cos(a + 2.4), y + 8 * Math.sin(a + 2.4));
    g.lineTo(x + 8 * Math.cos(a - 2.4), y + 8 * Math.sin(a - 2.4));
    g.closePath();
    g.fill();
  }
  g.fillStyle = "#07f";
  g.strokeStyle = "#fff";
  g.lineWidth = 2;
  g.beginPath();
  g.arc(x, y, 6, 0, 7);
  g.fill();
  g.stroke();
}

c.addEventListener("pointerdown", () => {
  GPS.follow = 0;
});

addEventListener("keydown", (e) => {
  if (e.key.startsWith("Arrow")) GPS.follow = 0;
});
