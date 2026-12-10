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

// multiselect.js - multi select and lasso

const MS = new Set();

let lasso = null,
  MSMODE = false;

function batch(fn) {
  const h0 = hist.length;
  batching++;
  try {
    fn();
  } finally {
    batching--;
  }
  if (hist.length - h0 >= 2) {
    const merged = [],
      seen = new Set();
    for (const e of hist.splice(h0))
      for (const r of e) {
        const key = r[0] + r[1];
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(r);
      }
    hist.push(merged);
  }
  if (!batching) changed();
}

function eachSel(t, fn, ks = [...MS]) {
  const keep = sel;
  for (const k of ks)
    if (k[0] == t) {
      sel = { t, id: +k.slice(1) };
      fn();
    }
  sel = keep;
}

function msNodes() {
  const s = new Set();
  for (const k of MS) {
    const id = +k.slice(1);
    if (k[0] == "n") {
      const n = nodes.get(id);
      if (n && n.st != 3) s.add(id);
    } else {
      const w = ways.get(id);
      if (w && w.st != 3) w.n.forEach((i) => s.add(i));
    }
  }
  return s;
}

function msUnits() {
  const r = [];
  for (const k of MS) {
    const id = +k.slice(1);
    let ids;
    if (k[0] == "n") {
      const n = nodes.get(id);
      if (!n || n.st == 3) continue;
      ids = [id];
    } else {
      const w = ways.get(id);
      if (!w || w.st == 3) continue;
      ids = [...new Set(w.n)];
    }
    let x0 = 9,
      y0 = 9,
      x1 = -9,
      y1 = -9;
    for (const i of ids) {
      const n = nodes.get(i);
      if (!n) continue;
      x0 = Math.min(x0, n.x);
      x1 = Math.max(x1, n.x);
      y0 = Math.min(y0, n.y);
      y1 = Math.max(y1, n.y);
    }
    if (x1 >= x0) r.push({ ids, b: [x0, y0, x1, y1] });
  }
  return r;
}

function shiftIds(ids, dx, dy, done) {
  for (const i of ids) {
    if (done.has(i)) continue;
    done.add(i);
    const n = nodes.get(i);
    if (!n) continue;
    n.x += dx;
    n.y += dy;
    setLL(n);
    touch(n);
  }
  giDirtyWays();
}

function msAlign(m) {
  if (!need()) return;
  const u = msUnits();
  if (u.length < 2) return;
  const x0 = Math.min(...u.map((a) => a.b[0])),
    y0 = Math.min(...u.map((a) => a.b[1])),
    x1 = Math.max(...u.map((a) => a.b[2])),
    y1 = Math.max(...u.map((a) => a.b[3])),
    all = new Set();
  u.forEach((a) => a.ids.forEach((i) => all.add(i)));
  snap([...all].map((i) => ["n", i]));
  const done = new Set();
  for (const a of u) {
    const dx =
        m == "l"
          ? x0 - a.b[0]
          : m == "r"
            ? x1 - a.b[2]
            : m == "h"
              ? (x0 + x1) / 2 - (a.b[0] + a.b[2]) / 2
              : 0,
      dy =
        m == "t"
          ? y0 - a.b[1]
          : m == "b"
            ? y1 - a.b[3]
            : m == "v"
              ? (y0 + y1) / 2 - (a.b[1] + a.b[3]) / 2
              : 0;
    shiftIds(a.ids, dx, dy, done);
  }
  BV++;
  changed();
}

function msDist(ax) {
  if (!need()) return;
  const u = msUnits();
  if (u.length < 3) {
    msg(t("ms.distribute_need"));
    return;
  }
  const i0 = ax == "h" ? 0 : 1,
    mid = (a) => (a.b[i0] + a.b[i0 + 2]) / 2;
  u.sort((a, b) => mid(a) - mid(b));
  const first = mid(u[0]),
    step = (mid(u[u.length - 1]) - first) / (u.length - 1),
    all = new Set();
  u.forEach((a) => a.ids.forEach((i) => all.add(i)));
  snap([...all].map((i) => ["n", i]));
  const done = new Set();
  u.forEach((a, k) => {
    const dv = first + step * k - mid(a);
    shiftIds(a.ids, ax == "h" ? dv : 0, ax == "h" ? 0 : dv, done);
  });
  BV++;
  changed();
}

function moveIds() {
  if (MS.size > 1) return msNodes();
  const o = selo();
  return new Set(o ? (sel.t == "w" ? o.n : [o.id]) : []);
}

function startMove() {
  if ((MS.size < 2 && (!selo() || sel.t == "o")) || !need()) return;
  moveObj = 1;
  c.style.cursor = "move";
  msg(t("ms.start_move"));
}

function msFix() {
  if (MS.size == 1) {
    const k = [...MS][0];
    MS.clear();
    select(k[0], +k.slice(1));
    return;
  }
  if (!MS.size) {
    select(null);
    return;
  }
  rsel();
  draw();
}

function msClick(x, y) {
  const h = hit(x, y, 0);
  if (!h || h.k == "o") return false;
  const key = (h.k == "n" ? "n" : "w") + h.o.id;
  if (!MS.size && sel && (sel.t == "n" || sel.t == "w")) MS.add(sel.t + sel.id);
  if (MS.has(key)) MS.delete(key);
  else MS.add(key);
  sel = null;
  pnote = null;
  msFix();
  return true;
}

function lassoDone() {
  const pts = lasso.pts;
  lasso = null;
  if (pts.length < 3) return;
  const S = SC(),
    ox = CW / 2 - V.x * S,
    oy = CH / 2 - V.y * S,
    inside = (n) => pip([n.x * S + ox, n.y * S + oy], pts),
    add = new Set(),
    covered = new Set();
  ways.forEach((w) => {
    if (w.st == 3 || (!has(w.t) && rel.has("w" + w.id))) return;
    const ok = w.n.every((i) => {
      const n = nodes.get(i);
      return n && inside(n);
    });
    if (ok) {
      add.add("w" + w.id);
      w.n.forEach((i) => covered.add(i));
    }
  });
  nodes.forEach((n) => {
    if (n.st == 3 || covered.has(n.id) || !has(n.t) || !inside(n)) return;
    add.add("n" + n.id);
  });
  if (!add.size) {
    msg(t("ms.lasso_empty"));
    return;
  }
  if (!MS.size && sel && (sel.t == "n" || sel.t == "w")) MS.add(sel.t + sel.id);
  add.forEach((k) => MS.add(k));
  sel = null;
  pnote = null;
  msFix();
}

function msDraw(S, ox, oy) {
  if (MS.size) {
    g.save();
    g.strokeStyle = g.fillStyle = ccol("sel", "#f0f");
    g.lineWidth = 5;
    g.globalAlpha = 0.55;
    g.beginPath();
    let anyw = 0;
    for (const k of MS) {
      if (k[0] != "w") continue;
      const w = ways.get(+k.slice(1));
      if (w && w.st != 3 && wpathInto(w, S, ox, oy)) anyw = 1;
    }
    if (anyw) g.stroke();
    g.beginPath();
    let anyn = 0;
    for (const k of MS) {
      if (k[0] == "w") continue;
      const n = nodes.get(+k.slice(1));
      if (n && n.st != 3) {
        g.rect(n.x * S + ox - 5, n.y * S + oy - 5, 10, 10);
        anyn = 1;
      }
    }
    if (anyn) g.fill();
    g.restore();
  }
  if (lasso && lasso.pts.length > 1) {
    g.save();
    g.strokeStyle = ccol("sel", "#f0f");
    g.lineWidth = 1.5;
    g.setLineDash([4, 4]);
    g.beginPath();
    lasso.pts.forEach((p, i) => {
      if (i) g.lineTo(p.x, p.y);
      else g.moveTo(p.x, p.y);
    });
    g.closePath();
    g.stroke();
    g.restore();
  }
}

function mergeNodes(ids) {
  if (!need()) return;
  const ns = ids.map((i) => nodes.get(i)).filter((n) => n && n.st != 3);
  if (ns.length < 2) {
    msg(t("ms.merge_need"));
    return;
  }
  const keep =
      ns.filter((n) => n.id > 0).sort((a, b) => a.id - b.id)[0] || ns[0],
    gone = ns.filter((n) => n !== keep),
    gs = new Set(gone.map((n) => n.id)),
    sl = [["n", keep.id]];
  gone.forEach((n) => sl.push(["n", n.id]));
  for (const w of ways.values())
    if (w.st != 3 && w.n.some((i) => gs.has(i))) sl.push(["w", w.id]);
  rels.forEach((r) => {
    if (r.st != 3 && r.m.some((m) => m.type == "node" && gs.has(m.ref)))
      sl.push(["r", r.id]);
  });
  snap(sl);
  if (keep.id < 0) {
    keep.x = ns.reduce((s, n) => s + n.x, 0) / ns.length;
    keep.y = ns.reduce((s, n) => s + n.y, 0) / ns.length;
    setLL(keep);
  }
  keep.t = Object.assign({}, ...gone.map((n) => n.t), keep.t);
  touch(keep);
  const dead = [];
  for (const w of [...ways.values()]) {
    if (w.st == 3 || !w.n.some((i) => gs.has(i))) continue;
    const out = [];
    for (const i of w.n) {
      const j = gs.has(i) ? keep.id : i;
      if (out[out.length - 1] != j) out.push(j);
    }
    w.n = out;
    touch(w);
    if (new Set(w.n).size < 2) dead.push(w);
  }
  // rmWay also garbage collects the untagged nodes of a deleted way, and it
  // looks for other users through the spatial index: a way that has not been
  // rewritten yet still points at the gone nodes, not at keep, so deleting a
  // collapsed way here would throw away the node the merge is keeping. defer
  // the deletions until every way is rewritten, and protect keep explicitly:
  // a collapsed way can otherwise collect it before relation refs are moved.
  const keepSet = new Set([keep.id]);
  dead.forEach((w) => rmWay(w, keepSet));
  rels.forEach((r) => {
    if (r.st == 3) return;
    let ch = 0;
    for (const m of r.m)
      if (m.type == "node" && gs.has(m.ref)) {
        m.ref = keep.id;
        ch = 1;
      }
    if (ch) touch(r);
  });
  gone.forEach((n) => rmN(n));
  BV++;
  changed();
  select("n", keep.id);
}

function msMerge() {
  const ids = [...MS].filter((k) => k[0] == "n").map((k) => +k.slice(1));
  if (ids.length < 2) {
    msg(t("ms.select_two"));
    return;
  }
  mergeNodes(ids);
}

function delAll() {
  const ks = [...MS];
  batch(() => {
    eachSel("w", del, ks);
    eachSel("n", del, ks);
  });
}

function msObjs() {
  const r = [];
  for (const k of MS) {
    const o = store(k[0]).get(+k.slice(1));
    if (o && o.st != 3) r.push([k[0], o]);
  }
  return r;
}

// set or remove one tag on every selected object as a single undo step
function msSetTag(k, v) {
  if (!need()) return;
  const key = String(k || "").trim();
  if (!key) return;
  const val = String(v == null ? "" : v).trim(),
    ch = [],
    sl = [];
  for (const [kind, o] of msObjs()) {
    const nt = Object.assign({}, o.t);
    if (val) nt[key] = val;
    else delete nt[key];
    if (txt(nt) == txt(o.t)) continue;
    ch.push([o, nt]);
    sl.push([kind, o.id]);
  }
  if (!ch.length) return;
  snap(sl);
  for (const [o, nt] of ch) {
    rememberTags(o.t, nt);
    o.t = nt;
    touch(o);
  }
  BV++;
  changed();
}

// keys present on every selected object, with their distinct values. only
// common keys are offered so editing one cannot quietly add it to objects
// that never had it.
function msCommonTags(objs) {
  let keys = null;
  for (const [, o] of objs) {
    const ks = new Set(Object.keys(o.t));
    keys = keys ? new Set([...keys].filter((k) => ks.has(k))) : ks;
  }
  return [...(keys || [])].sort().map((k) => {
    const vals = [...new Set(objs.map(([, o]) => o.t[k]))];
    return { k, vals, mixed: vals.length > 1 };
  });
}

function msTags(d) {
  const objs = msObjs();
  if (!objs.length) return;
  const rows = msCommonTags(objs),
    box = el("div");
  rows.forEach(({ k, vals, mixed }) => {
    const inp = el("input", {
      value: mixed ? "" : vals[0],
      size: 12,
      spellcheck: false,
      placeholder: mixed ? t("ms.mixed") : "",
      title: mixed ? vals.join(" | ") : "",
      onchange: () => msSetTag(k, inp.value),
    });
    box.append(
      el(
        "div",
        null,
        el("small", { textContent: k + " " }),
        inp,
        el("button", {
          textContent: "x",
          title: t("tags.remove_tag"),
          onclick: () => msSetTag(k, ""),
        }),
      ),
    );
  });
  const ak = el("input", {
      size: 10,
      placeholder: t("tags.key"),
      spellcheck: false,
    }),
    av = el("input", {
      size: 12,
      placeholder: t("tags.value"),
      spellcheck: false,
    }),
    add = () => msSetTag(ak.value, av.value);
  av.onchange = add;
  d.append(
    el(
      "details",
      { open: true },
      el("summary", {
        textContent: t("ms.common_tags") + " (" + rows.length + ")",
      }),
      box,
      el(
        "div",
        null,
        ak,
        av,
        el("button", { textContent: t("tags.add_tag"), onclick: add }),
      ),
    ),
  );
}

function rmulti(d, back) {
  const b = (l, f) => el("button", { textContent: l, onclick: f }),
    row = (t, items) =>
      el(
        "div",
        null,
        el("small", { textContent: t + " " }),
        ...items.map(([l, f]) => b(l, f)),
      );
  d.append(
    back,
    " ",
    t("ms.selected", { n: MS.size }),
    el("br"),
    row(t("ms.align"), [
      [t("ms.left"), () => msAlign("l")],
      [t("ms.right"), () => msAlign("r")],
      [t("ms.top"), () => msAlign("t")],
      [t("ms.bottom"), () => msAlign("b")],
      [t("ms.h_center"), () => msAlign("h")],
      [t("ms.v_center"), () => msAlign("v")],
    ]),
    row(t("ms.distribute"), [
      [t("ms.horizontal"), () => msDist("h")],
      [t("ms.vertical"), () => msDist("v")],
    ]),
    row(t("ms.shape"), [
      [t("action.square"), () => batch(() => eachSel("w", square))],
      [t("action.circularize"), () => batch(() => eachSel("w", circularize))],
      [t("action.straighten"), () => batch(() => eachSel("w", straighten))],
      [t("ops.reverse"), () => batch(() => eachSel("w", reverse))],
      [t("ops.align"), () => alignLine(msNodes())],
    ]),
    row(t("ms.transform"), [
      [t("action.move"), startMove],
      [t("action.rotate"), () => xform("rot")],
      [t("ops.scale"), () => xform("scale")],
    ]),
    row(t("ms.edit"), [
      [t("action.merge"), msMerge],
      [
        t("action.paste_tags"),
        () =>
          batch(() => {
            const ks = [...MS];
            eachSel("n", pasteTags, ks);
            eachSel("w", pasteTags, ks);
          }),
      ],
      [t("app.delete"), delAll],
    ]),
    row(t("ms.relations"), [[t("ms.multipolygon"), msMultipolygon]]),
  );
  msTags(d);
}

$("mw").addEventListener(
  "pointerdown",
  (e) => {
    if (
      !READY ||
      e.target !== c ||
      tool != "sel" ||
      e.button != 0 ||
      moveObj ||
      !(e.shiftKey || MSMODE)
    )
      return;
    e.stopImmediatePropagation();
    // same guard as the pan/drag handlers in input.js: capture can throw when
    // the pointer is already gone, and an uncaught throw here left the click
    // swallowed with no lasso and no selection at all.
    try {
      c.setPointerCapture(e.pointerId);
    } catch (x) {}
    lasso = {
      id: e.pointerId,
      x: e.offsetX,
      y: e.offsetY,
      mv: 0,
      pts: [{ x: e.offsetX, y: e.offsetY }],
    };
  },
  true,
);

$("mw").addEventListener(
  "pointermove",
  (e) => {
    if (!lasso || e.pointerId != lasso.id) return;
    e.stopImmediatePropagation();
    if (Math.hypot(e.offsetX - lasso.x, e.offsetY - lasso.y) > 6) lasso.mv = 1;
    const p = lasso.pts[lasso.pts.length - 1];
    if (Math.hypot(e.offsetX - p.x, e.offsetY - p.y) > 3) {
      lasso.pts.push({ x: e.offsetX, y: e.offsetY });
      draw();
    }
  },
  true,
);

const lassoEnd = (e) => {
  if (!lasso || e.pointerId != lasso.id) return;
  e.stopImmediatePropagation();
  const l = lasso;
  if (!l.mv) {
    lasso = null;
    msClick(l.x, l.y);
  } else lassoDone();
  draw();
};

$("mw").addEventListener("pointerup", lassoEnd, true);

$("mw").addEventListener("pointercancel", lassoEnd, true);

c.addEventListener("lostpointercapture", lassoEnd);

addEventListener("blur", () => {
  if (lasso) {
    lasso = null;
    draw();
  }
});
