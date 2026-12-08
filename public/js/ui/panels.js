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

// panels.js - context sensitive panels that only appear when they apply

const PANELS = [];

const PNL = {};

try {
  Object.assign(PNL, JSON.parse(localStorage.getItem("po") || "{}"));
} catch (e) {}

const plin = (b, t) => b.append(el("div", { textContent: t }));

function rpanels(d, o) {
  for (const p of PANELS) {
    let r = 0;
    try {
      r = p.when(o);
    } catch (e) {}
    if (!r) continue;
    const box = el("div"),
      dt = el(
        "details",
        { open: p.id in PNL ? PNL[p.id] : !!p.open },
        el("summary", {
          textContent:
            t(p.title) + (typeof r == "string" ? " (" + r + ")" : ""),
        }),
        box,
      );
    dt.ontoggle = () => {
      PNL[p.id] = dt.open;
      try {
        localStorage.setItem("po", JSON.stringify(PNL));
      } catch (e) {}
    };
    try {
      p.render(box, o);
    } catch (e) {
      box.textContent = t("panel.failed", { msg: e.message });
    }
    d.append(dt);
  }
}

function selIssues(o) {
  const ids = sel.t == "w" ? new Set(o.n) : null;
  return VAL.list.filter(
    (it) =>
      (it.t == sel.t && it.id == o.id) ||
      (ids && it.t == "n" && ids.has(it.id)),
  );
}

PANELS.push({
  id: "geo",
  title: "panel.geometry",
  when: (o) => o && sel.t != "o",
  render: (b, o) => {
    if (sel.t == "n") {
      plin(b, CRSUI.text(o.lat, o.lon));
      const n = inWaysList(o.id).length;
      plin(b, n ? t("panel.part_of", { n }) : t("panel.not_part"));
    } else if (sel.t == "w") {
      const a = nodes.get(o.n[0]),
        z = nodes.get(o.n[o.n.length - 1]),
        bb = bboxOf("w", o);
      plin(
        b,
        t("panel.unique", {
          n: new Set(o.n).size,
          state: t(
            o.n.length > 1 && o.n[0] == o.n[o.n.length - 1]
              ? "panel.closed"
              : "panel.open",
          ),
        }),
      );
      if (a && z && a !== z)
        plin(
          b,
          t("panel.end_to_end", {
            dist: fm(mdist(a, z)),
            deg: mbear(a, z).toFixed(0),
          }),
        );
      if (bb) {
        const la = LAT((bb[1] + bb[3]) / 2);
        plin(
          b,
          t("panel.extent", {
            w: fm(
              mdist({ lat: la, lon: LON(bb[0]) }, { lat: la, lon: LON(bb[2]) }),
            ),
            h: fm(
              mdist(
                { lat: LAT(bb[1]), lon: LON(bb[0]) },
                { lat: LAT(bb[3]), lon: LON(bb[0]) },
              ),
            ),
          }),
        );
      }
    } else {
      const c = {};
      o.m.forEach((m) => (c[m.type] = (c[m.type] || 0) + 1));
      plin(
        b,
        Object.keys(c)
          .map((k) => c[k] + " " + t("object." + k[0]))
          .join(", ") || t("panel.no_members"),
      );
      const miss = o.m.filter((m) => !store(m.type[0]).get(m.ref)).length;
      if (miss) plin(b, t("panel.missing", { n: miss }));
    }
  },
});

PANELS.push({
  id: "iss",
  title: "panel.issues",
  open: 1,
  when: (o) => {
    if (!o || sel.t == "o") return 0;
    const n = selIssues(o).length;
    return n ? String(n) : 0;
  },
  render: (b, o) =>
    selIssues(o).forEach((it) =>
      b.append(
        el(
          "div",
          null,
          el("button", {
            textContent: it.m.slice(0, 60),
            onclick: () => goIssue(it),
          }),
        ),
      ),
    ),
});

PANELS.push({
  id: "chg",
  title: "panel.changes",
  open: 1,
  when: (o) =>
    o && sel.t != "o" && o.st
      ? t(["", "diff.status_modified", "diff.status_new", "diff.status_deleted"][o.st])
      : 0,
  render: (b, o) => {
    const r = objDiff(sel.t, o);
    if (!r.known) {
      b.append(
        el("button", {
          textContent: t("panel.load_original"),
          onclick: async () => {
            try {
              await fetchBase(sel.t, o);
            } catch (e) {
              DIFF.base.set(sel.t + o.id, false);
            }
            rsel();
          },
        }),
      );
      return;
    }
    if (r.geo) plin(b, r.geo);
    tagLines(r.tags).forEach((t) => plin(b, t));
    if (!r.geo && !r.tags.length) plin(b, t("panel.no_change"));
  },
});
