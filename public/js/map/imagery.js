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

// imagery.js - imagery catalogue from the editor layer index

const ELI = { list: null };

const eliFix = (u) => {
  const s = u
    .replace(/\{zoom\}/g, "{z}")
    .replace(/\{switch:([^}]*)\}/g, (m, a) =>
      a == "a,b,c" ? "{s}" : a.split(",")[0],
    );
  if (!s.startsWith("https://")) return "";
  if (/\{(?!z\}|x\}|y\}|-y\}|s\})/.test(s)) return "";
  return s;
};

const eliBox = (geom) => {
  let x0 = 181,
    y0 = 91,
    x1 = -181,
    y1 = -91;
  const polys = geom.type == "Polygon" ? [geom.coordinates] : geom.coordinates;
  for (const p of polys)
    for (const [x, y] of p[0]) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  return [x0, y0, x1, y1];
};

const eliRing = (r, x, y) => {
  let in_ = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i],
      b = r[j];
    if (
      a[1] > y != b[1] > y &&
      x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
    )
      in_ = !in_;
  }
  return in_;
};

const eliCovers = (l, x, y) => {
  if (!l.g) return true;
  if (x < l.bb[0] || x > l.bb[2] || y < l.bb[1] || y > l.bb[3]) return false;
  const polys = l.g.type == "Polygon" ? [l.g.coordinates] : l.g.coordinates;
  return polys.some(
    (p) => eliRing(p[0], x, y) && !p.slice(1).some((h) => eliRing(h, x, y)),
  );
};

async function eliLoad() {
  if (ELI.list) return ELI.list;
  let c = null;
  try {
    c = await KV.get("eli");
  } catch (e) {}
  if (c && Array.isArray(c.l) && Date.now() - c.t < 6048e5)
    return (ELI.list = c.l);
  const j = await (
    await fetch(
      "https://osmlab.github.io/editor-layer-index/imagery.geojson",
      fetchTimeout(20000),
    )
  ).json();
  const l = [];
  for (const f of j.features) {
    const p = f.properties || {};
    if (p.type != "tms" || !p.url || p.overlay) continue;
    const u = eliFix(p.url);
    if (!u) continue;
    l.push({
      n: p.name,
      u,
      a: (p.attribution && p.attribution.text) || p.name,
      best: p.best ? 1 : 0,
      cc: p.country_code || "",
      g: f.geometry || null,
      bb: f.geometry ? eliBox(f.geometry) : null,
    });
  }
  try {
    await KV.set("eli", { t: Date.now(), l });
  } catch (e) {}
  return (ELI.list = l);
}

function eliPick(l) {
  if (!okTms(l.u)) {
    msg(t("imagery.tms_bad"));
    return;
  }
  SRC.custom.u = l.u;
  SRC.custom.n = l.n;
  SRC.custom.a = l.a;
  try {
    localStorage.setItem("cu", l.u);
  } catch (e) {}
  cuRemember(l.u);
  for (const k of [...tc.keys()]) if (k.startsWith("custom/")) tcEvict(k);
  src = "custom";
  bgInit();
}

function eliInit() {
  const d = $("eli");
  if (!d) return;
  const box = el("div"),
    inp = el("input", {
      size: 24,
      placeholder: t("imagery.filter_catalogue"),
      hidden: true,
      oninput: () => paint(),
    }),
    paint = () => {
      const q = inp.value.trim().toLowerCase(),
        lon = LON(V.x),
        lat = LAT(V.y),
        m = ELI.list
          .filter(
            (l) =>
              eliCovers(l, lon, lat) &&
              (l.n + " " + l.cc).toLowerCase().includes(q),
          )
          .sort((a, b) => b.best - a.best || a.n.localeCompare(b.n));
      box.textContent = "";
      m.slice(0, 40).forEach((l) =>
        box.append(
          el(
            "div",
            null,
            el("button", { textContent: l.n, onclick: () => eliPick(l) }),
            " ",
            el("small", {
              textContent: l.best ? t("imagery.best") : l.cc,
            }),
          ),
        ),
      );
      if (!m.length) box.append(t("imagery.nothing_here"));
      if (m.length > 40) box.append(t("imagery.showing", { n: m.length }));
    },
    btn = el("button", {
      textContent: t("imagery.browse"),
      onclick: async () => {
        btn.disabled = true;
        btn.textContent = t("app.loading_dots");
        try {
          await eliLoad();
          inp.hidden = false;
          btn.textContent = t("imagery.refresh_view");
          paint();
        } catch (e) {
          btn.textContent = t("imagery.browse");
          msg(t("imagery.catalogue_failed", { msg: e.message }), 0, 1);
        }
        btn.disabled = false;
      },
    });
  d.append(btn, " ", inp, box);
}

i18nWhenReady(eliInit);
