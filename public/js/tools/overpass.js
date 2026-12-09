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

// overpass.js - overpass query panel, results shown as a reference layer

const OV = {
  url: C.op || "https://overpass-api.de/api/interpreter",
  busy: 0,
};

const OVP = [
  ["overpass.cafes", "nwr[amenity=cafe]({{bbox}});\nout geom;"],
  ["overpass.roads_no_name", "way[highway][!name]({{bbox}});\nout geom;"],
  ["overpass.bus_stops", "nwr[highway=bus_stop]({{bbox}});\nout geom;"],
  ["overpass.fixme", 'nwr[~"^(fixme|FIXME)$"~"."]({{bbox}});\nout geom;'],
  [
    "overpass.buildings_no_levels",
    'way[building][!"building:levels"]({{bbox}});\nout geom;',
  ],
];

function ovBbox() {
  const S = SC(),
    a = LAT(V.y - CH / 2 / S),
    b = LAT(V.y + CH / 2 / S);
  return [
    Math.min(a, b),
    LON(V.x - CW / 2 / S),
    Math.max(a, b),
    LON(V.x + CW / 2 / S),
  ]
    .map((n) => n.toFixed(6))
    .join(",");
}

function ovLayer(els) {
  const out = { lines: [], pts: [] },
    line = (g) => {
      if (!g || g.length < 2) return;
      const r = new Float64Array(g.length * 2);
      let x0 = 9,
        y0 = 9,
        x1 = -9,
        y1 = -9;
      g.forEach((p, k) => {
        const x = X(p.lon),
          y = Y(p.lat);
        r[2 * k] = x;
        r[2 * k + 1] = y;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      });
      out.lines.push({ a: r, b: [x0, y0, x1, y1] });
    };
  for (const e of els) {
    const nm = (e.tags && (e.tags.name || e.tags.ref)) || "";
    if (e.type == "node") out.pts.push({ x: X(e.lon), y: Y(e.lat), n: nm });
    else if (e.type == "way" && e.geometry) line(e.geometry);
    else if (e.type == "relation" && e.members) {
      for (const m of e.members) {
        if (m.type == "way") line(m.geometry);
        else if (m.type == "node" && m.lat != null)
          out.pts.push({ x: X(m.lon), y: Y(m.lat), n: m.role || "" });
      }
    } else if (e.center)
      out.pts.push({ x: X(e.center.lon), y: Y(e.center.lat), n: nm });
  }
  return out;
}

async function ovRun(q) {
  if (OV.busy) return;
  q = q.trim();
  if (!q) return;
  if (V.z < 13) {
    msg(t("overpass.zoom"));
    return;
  }
  try {
    localStorage.setItem("ovq", q);
  } catch (e) {}
  if (!/\[out:/.test(q)) q = "[out:json][timeout:25];" + q;
  else if (!/\[out:json\]/.test(q)) {
    msg(t("overpass.output_json"));
    return;
  }
  q = q.replace(/\{\{bbox\}\}/g, ovBbox());
  const s = $("ovs"),
    ac = new AbortController(),
    // not "t": that name is the translation function used below, and the
    // timer shadowed it, so every run threw before the request was made and
    // left OV.busy set, which disabled the tool until a reload.
    to = setTimeout(() => ac.abort(), 35000);
  OV.busy = 1;
  try {
    if (s) s.textContent = t("overpass.running");
    const r = await fetch(OV.url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "data=" + encodeURIComponent(q),
      signal: ac.signal,
    });
    if (!r.ok)
      throw new Error(
        r.status == 429
          ? t("overpass.rate")
          : r.status == 504
            ? t("overpass.busy")
            : t("overpass.http", { status: r.status }),
      );
    const j = await r.json();
    if (j.remark && /error/i.test(j.remark)) throw new Error(j.remark);
    const els = j.elements || [];
    if (els.length > 20000)
      throw new Error(t("overpass.toomany", { n: els.length }));
    if (s) s.textContent = t("overpass.elements", { n: els.length });
    const out = ovLayer(els);
    if (!out.lines.length && !out.pts.length) {
      msg(t("overpass.no_results"));
      return;
    }
    addLines(out, t("overpass.name", { n: els.length }), true);
  } catch (e) {
    if (s) s.textContent = "";
    msg(
      t("overpass.failed", {
        msg: e.name == "AbortError" ? t("api.timed_out") : e.message,
      }),
    );
  } finally {
    clearTimeout(to);
    OV.busy = 0;
  }
}

function ovOpen() {
  const q = $("ovq");
  if (q) q.focus();
}

function ovInit() {
  const d = $("pov"),
    ta = el("textarea", {
      id: "ovq",
      rows: 8,
      spellcheck: false,
      value: localStorage.getItem("ovq") || OVP[0][1],
    }),
    sel = el(
      "select",
      {
        onchange: () => {
          if (sel.value !== "") ta.value = OVP[+sel.value][1];
          sel.value = "";
        },
      },
      el("option", { value: "", textContent: t("overpass.presets") }),
      ...OVP.map((p, i) => el("option", { value: i, textContent: t(p[0]) })),
    );
  ta.onkeydown = (e) => {
    if (e.key == "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      ovRun(ta.value);
    }
  };
  d.append(
    el("b", { textContent: "overpass" }),
    el("br"),
    sel,
    el("br"),
    ta,
    el("br"),
    el("button", {
      textContent: t("overpass.run"),
      onclick: () => ovRun(ta.value),
    }),
    el("div", { id: "ovs" }),
    el("small", { textContent: t("overpass.hint") }),
  );
}

i18nWhenReady(ovInit);
