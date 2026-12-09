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

// diff.js - change review: original snapshots, diff list, map overlay

const DIFF = { base: new Map(), on: 0, busy: 0 };

// a base snapshot is kept so a change can be reviewed and reverted. one is
// taken for every object edited, so a long session that never uploads would
// keep growing it forever; past the cap the oldest are dropped. a missing base
// is a normal state, not an error: objDiff() reports it as unknown and gets it
// back through diffPrefetch() or rvBase().
const DMAX = 4000;

function baseSet(key, v) {
  DIFF.base.set(key, v);
  if (DIFF.base.size <= DMAX) return;
  for (const k of DIFF.base.keys()) {
    if (DIFF.base.size <= DMAX) break;
    DIFF.base.delete(k);
  }
}

const KIND = { n: "node", w: "way", r: "relation" };

const ownp = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function baseOf(k, id) {
  const key = k + id;
  if (DIFF.base.has(key)) return;
  const o = store(k).get(id);
  if (!o || o.st == 2) baseSet(key, null);
  else if (!o.st) baseSet(key, cp(o));
}

async function fetchBase(k, o) {
  const j = await (
    await call("GET", "/" + KIND[k] + "/" + o.id + "/" + o.v + ".json", {
      timeout: LOAD_TIMEOUT,
    })
  ).json();
  const s = j.elements && j.elements[0];
  if (!s) throw new Error("no such version");
  const b = { id: o.id, v: s.version, t: s.tags || {} };
  if (k == "n") {
    b.lat = s.lat;
    b.lon = s.lon;
  } else if (k == "w") b.n = s.nodes || [];
  else
    b.m = (s.members || []).map((m) => ({
      type: m.type,
      ref: m.ref,
      role: m.role || "",
    }));
  baseSet(k + o.id, b);
}

function tagDiff(a, b) {
  const r = [];
  for (const k in b)
    if (!ownp(a, k)) r.push(["+", k, "", b[k]]);
    else if (a[k] !== b[k]) r.push(["~", k, a[k], b[k]]);
  for (const k in a) if (!ownp(b, k)) r.push(["-", k, a[k], ""]);
  return r;
}

const cut = (v) => (v.length > 40 ? v.slice(0, 40) + "..." : v);

const tagLines = (r) =>
  r.map(([s, k, a, b]) =>
    s == "+"
      ? "+ " + k + "=" + cut(b)
      : s == "-"
        ? "- " + k + "=" + cut(a)
        : "~ " + k + ": " + cut(a) + " > " + cut(b),
  );

function objDiff(k, o) {
  const b = DIFF.base.get(k + o.id),
    // false marks a base version that could not be fetched. it is not a base,
    // so it must not be read as "the tags did not change"
    miss = b === false,
    r = {
      k,
      o,
      st: o.st,
      tags: [],
      geo: "",
      miss,
      known: o.st != 1 || (b !== undefined && !miss),
    };
  if (o.st == 2) r.tags = tagDiff({}, o.t);
  else if (o.st == 3) r.tags = tagDiff(o.t, {});
  else if (b) {
    r.tags = tagDiff(b.t, o.t);
    if (k == "n") {
      const d = mdist(b, o);
      if (d > 0.005) r.geo = t("diff.moved", { dist: fm(d) });
    } else if (k == "w") {
      if (b.n.join() != o.n.join())
        r.geo = t("diff.nodes", { from: b.n.length, to: o.n.length });
    } else {
      const f = (m) => m.type + m.ref + (m.role || "");
      if (b.m.map(f).join("|") != o.m.map(f).join("|"))
        r.geo = t("diff.members", { from: b.m.length, to: o.m.length });
    }
  }
  return r;
}

function diffList() {
  const rows = [];
  let hid = 0;
  const add = (k) => (o) => {
    if (!o.st) return;
    const r = objDiff(k, o);
    if (k == "n" && !has(o.t) && !r.tags.length) hid++;
    else rows.push(r);
  };
  nodes.forEach(add("n"));
  ways.forEach(add("w"));
  rels.forEach(add("r"));
  const ord = { w: 0, r: 1, n: 2 };
  rows.sort((a, b) => ord[a.k] - ord[b.k]);
  return { rows, hid };
}

function bboxOf(k, o) {
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9;
  const add = (n) => {
    if (!n || !Number.isFinite(n.x) || !Number.isFinite(n.y)) return;
    x0 = Math.min(x0, n.x);
    x1 = Math.max(x1, n.x);
    y0 = Math.min(y0, n.y);
    y1 = Math.max(y1, n.y);
  };
  if (k == "n") add(o);
  else if (k == "w") o.n.forEach((i) => add(nodes.get(i)));
  else
    for (const m of o.m) {
      if (m.type == "node") add(nodes.get(m.ref));
      else if (m.type == "way") {
        const w = ways.get(m.ref);
        if (w) w.n.forEach((i) => add(nodes.get(i)));
      }
    }
  return x1 < x0 ? null : [x0, y0, x1, y1];
}

function diffGo(r) {
  const b = bboxOf(r.k, r.o);
  if (!b) {
    msg(t("diff.object_not_loaded"));
    return;
  }
  if (r.k == "n") jump(r.o.lat, r.o.lon, Math.max(V.z, 19));
  else fit(b[0], b[1], b[2], b[3]);
}

async function diffPrefetch(rows) {
  if (DIFF.busy) return;
  const todo = rows
    .filter(
      (r) =>
        !r.miss &&
        r.o.id > 0 &&
        (!r.known ||
          (r.o.st == 3 && DIFF.base.get(r.k + r.o.id) === undefined)),
    )
    .slice(0, 30);
  if (!todo.length) return;
  DIFF.busy = 1;
  try {
    for (const r of todo) {
      try {
        await fetchBase(r.k, r.o);
      } catch (e) {
        baseSet(r.k + r.o.id, false);
      }
    }
  } finally {
    DIFF.busy = 0;
  }
  const box = $("dfl");
  if (view == "save" && box) rdiffFill(box);
}

function rdiffFill(box) {
  box.textContent = "";
  const { rows, hid } = diffList(),
    cls = ["", "hunk", "add", "del"],
    sym = ["", "~", "+", "-"];
  diffPrefetch(rows);
  rows.slice(0, 80).forEach((r) => {
    const o = r.o,
      rv = revertWhy(r.k, o.id),
      row = el(
        "div",
        { className: cls[r.st] },
        el("button", { textContent: t("diff.go"), onclick: () => diffGo(r) }),
        " " +
          sym[r.st] +
          " " +
          t("object." + r.k) +
          " " +
          o.id +
          (o.t.name ? ' "' + o.t.name + '"' : "") +
          (r.geo ? ", " + r.geo : "") +
          (r.known
            ? ""
            : r.miss
              ? " " + t("diff.base_unavailable")
              : " " + t("diff.loading")),
        " ",
        el("button", {
          textContent: t("diff.revert"),
          disabled: !rv.ok,
          title: rv.ok ? "" : rv.why,
          onclick: () => revert(r.k, o.id),
        }),
      );
    if (!rv.ok) row.append(" ", el("small", { textContent: rv.why }));
    box.append(row);
    tagLines(r.tags)
      .slice(0, 12)
      .forEach((t) =>
        box.append(el("div", { className: "dl", textContent: t })),
      );
  });
  if (rows.length > 80)
    box.append(t("diff.more", { n: rows.length - 80 }));
  if (hid) box.append(el("div", { textContent: t("diff.untagged", { n: hid }) }));
}

function rdiff(d) {
  const box = el("div", { id: "dfl" });
  d.append(box);
  rdiffFill(box);
}

const DC = { 1: ["#fc0", "#ff0"], 2: ["#0c0", "#0f0"], 3: ["#f33", "#f66"] };

function diffDraw(S, ox, oy) {
  if (!DIFF.on && view != "save") return;
  const x0 = V.x - CW / 2 / S,
    x1 = V.x + CW / 2 / S,
    y0 = V.y - CH / 2 / S,
    y1 = V.y + CH / 2 / S,
    ci = dm ? 1 : 0;
  g.save();
  g.lineCap = g.lineJoin = "round";
  g.globalAlpha = 0.55;
  giQueryWays(x0, y0, x1, y1).forEach((w) => {
    if (!w.st) return;
    wbb(w);
    const b = w.b;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) return;
    g.strokeStyle = DC[w.st][ci];
    g.lineWidth = lw(w) + 6;
    g.setLineDash(w.st == 3 ? [6, 6] : []);
    wpath(w, S, ox, oy);
    g.stroke();
  });
  g.setLineDash([]);
  g.globalAlpha = 1;
  g.lineWidth = 2;
  giQueryNodes(x0, y0, x1, y1).forEach((n) => {
    if (!n.st || n.x < x0 || n.x > x1 || n.y < y0 || n.y > y1) return;
    if (!has(n.t) && V.z < 17.5) return;
    g.strokeStyle = DC[n.st][ci];
    g.strokeRect(n.x * S + ox - 6, n.y * S + oy - 6, 12, 12);
  });
  g.restore();
}
