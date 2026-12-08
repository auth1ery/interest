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

// streetview.js - the name explains it you moron

const SV = { imgs: new Map(), cur: null, follow: 1 };

// every load adds up to 300 images, so walking around all day would otherwise
// grow this map (and the per-frame scan in svDraw) without bound
const SV_MAX = 4000;

function svTrim() {
  while (SV.imgs.size > SV_MAX) {
    const k = SV.imgs.keys().next().value;
    if (SV.cur && k == SV.cur.id) {
      // keep the image being shown: move it to the newest end
      const v = SV.imgs.get(k);
      SV.imgs.delete(k);
      SV.imgs.set(k, v);
      continue;
    }
    SV.imgs.delete(k);
  }
}

async function svLoad(lat, lon, r) {
  if (!C.mt) {
    msg(t("sv.no_token"));
    return 0;
  }
  const d = r || 0.0006,
    u =
      "https://graph.mapillary.com/images?access_token=" +
      encodeURIComponent(C.mt) +
      "&fields=id,sequence,captured_at,compass_angle,computed_compass_angle,computed_geometry,geometry,thumb_1024_url&limit=300&bbox=" +
      [lon - d, lat - d, lon + d, lat + d].map((n) => n.toFixed(6)).join(",");
  try {
    const res = await fetch(u, fetchTimeout(20000));
    if (!res.ok)
      throw new Error(
        res.status == 401 || res.status == 400
          ? t("sv.bad_token")
          : t("overpass.http", { status: res.status }),
      );
    const j = await res.json();
    for (const x of j.data || []) {
      const gm = x.computed_geometry || x.geometry;
      if (!gm || !x.thumb_1024_url) continue;
      const lo = gm.coordinates[0],
        la = gm.coordinates[1];
      SV.imgs.set(x.id, {
        id: x.id,
        seq: x.sequence,
        t: x.captured_at,
        lat: la,
        lon: lo,
        x: X(lo),
        y: Y(la),
        a:
          x.computed_compass_angle != null
            ? x.computed_compass_angle
            : x.compass_angle || 0,
        u: x.thumb_1024_url,
      });
    }
    svTrim();
    draw();
    return 1;
  } catch (e) {
    msg(t("sv.failed", { msg: e.message }), 0, 1);
    return 0;
  }
}

function svShow(im) {
  SV.cur = im;
  svRender();
  if (SV.follow) {
    V.x = im.x;
    V.y = im.y;
    clampV();
    refresh();
  }
  draw();
}

async function svHere() {
  const lat = LAT(V.y),
    lon = LON(V.x);
  if (!(await svLoad(lat, lon))) return;
  let best = null,
    bd = 1e9;
  const k = Math.cos((lat * Math.PI) / 180);
  SV.imgs.forEach((m) => {
    const d = (m.lat - lat) ** 2 + ((m.lon - lon) * k) ** 2;
    if (d < bd) {
      bd = d;
      best = m;
    }
  });
  if (!best || bd > 0.0006 ** 2 * 2) {
    msg(t("sv.none"));
    return;
  }
  svShow(best);
}

async function svStep(d) {
  const c = SV.cur;
  if (!c) return;
  const seq = () =>
      [...SV.imgs.values()]
        .filter((x) => x.seq == c.seq)
        .sort((a, b) => a.t - b.t),
    nxt = () => {
      const s = seq(),
        i = s.findIndex((x) => x.id == c.id);
      return s[i + d];
    };
  let n = nxt();
  if (!n) {
    await svLoad(c.lat, c.lon, 0.002);
    n = nxt();
  }
  if (!n) {
    msg(t("sv.end"), true);
    return;
  }
  svShow(n);
}

function svRender() {
  const d = $("psvi");
  if (!d) return;
  d.textContent = "";
  const c = SV.cur;
  if (!c) return;
  // captured_at is optional in the api, and an invalid date made toISOString()
  // throw while rendering the panel
  const when = c.t && isFinite(Date.parse(c.t)) ? ", " + ago(c.t) : "";
  d.append(
    el("img", { src: c.u, alt: "" }),
    el(
      "small",
      null,
      "mapillary, cc by-sa 4.0" + when + " ",
      el("a", {
        href: "https://www.mapillary.com/app/?pKey=" + c.id,
        target: "_blank",
        rel: "noopener",
        textContent: t("app.open"),
      }),
    ),
  );
}

function svDraw(S, ox, oy) {
  if (!SV.imgs.size || V.z < 16) return;
  g.save();
  g.fillStyle = "#05cb63";
  g.beginPath();
  let any = 0;
  SV.imgs.forEach((m) => {
    const x = m.x * S + ox,
      y = m.y * S + oy;
    if (x < -5 || x > CW + 5 || y < -5 || y > CH + 5) return;
    g.moveTo(x + 2.5, y);
    g.arc(x, y, 2.5, 0, 7);
    any = 1;
  });
  if (any) g.fill();
  const c = SV.cur;
  if (c) {
    const x = c.x * S + ox,
      y = c.y * S + oy,
      a = (c.a * Math.PI) / 180;
    g.strokeStyle = "#05cb63";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.sin(a) * 28, y - Math.cos(a) * 28);
    g.stroke();
    g.fillStyle = "#fff";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, 5, 0, 7);
    g.fill();
    g.stroke();
  }
  g.restore();
}

function svInit() {
  const d = $("psv"),
    fl = el("input", {
      type: "checkbox",
      checked: true,
      onchange: () => (SV.follow = fl.checked ? 1 : 0),
    });
  d.append(
    el("b", { textContent: t("sv.title") }),
    el("br"),
    el("button", { textContent: t("sv.here"), onclick: svHere }),
    el("button", { textContent: t("app.prev"), onclick: () => svStep(-1) }),
    el("button", { textContent: t("app.next"), onclick: () => svStep(1) }),
    el("label", null, fl, " " + t("sv.follow")),
    el("div", { id: "psvi" }),
  );
}

i18nWhenReady(svInit);
