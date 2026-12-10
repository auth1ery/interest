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

// relations.js - relations: rendering, members, roles, editing

const rk = () => BV + "/" + RV;

function rbuild(r) {
  if (r.rv === rk()) return r.rings;
  r.rv = rk();
  r.rings = [];
  const segs = [[], []];
  for (const m of r.m) {
    if (m.type != "way") continue;
    const w = ways.get(m.ref);
    if (!w || w.st == 3 || w.n.some((i) => !nodes.has(i))) return r.rings;
    segs[m.role == "inner" ? 1 : 0].push(w.n.slice());
  }
  for (const ss of segs)
    while (ss.length) {
      let ring = ss.shift();
      while (ring[0] != ring[ring.length - 1]) {
        const e = ring[ring.length - 1],
          i = ss.findIndex((s) => s[0] == e || s[s.length - 1] == e);
        if (i < 0) break;
        const s = ss.splice(i, 1)[0];
        if (s[0] != e) s.reverse();
        ring = ring.concat(s.slice(1));
      }
      if (ring.length > 3 && ring[0] == ring[ring.length - 1])
        r.rings.push(ring);
    }
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9;
  for (const rg of r.rings)
    for (const id of rg) {
      const n = nodes.get(id);
      if (n.x < x0) x0 = n.x;
      if (n.x > x1) x1 = n.x;
      if (n.y < y0) y0 = n.y;
      if (n.y > y1) y1 = n.y;
    }
  r.b = [x0, y0, x1, y1];
  return r.rings;
}

function rdata(S, ox, oy) {
  const x0 = V.x - CW / 2 / S,
    x1 = V.x + CW / 2 / S,
    y0 = V.y - CH / 2 / S,
    y1 = V.y + CH / 2 / S,
    ci = dm ? 0 : 1,
    z = zf();
  rels.forEach((r) => {
    if (r.st == 3 || r.t.type != "multipolygon") return;
    const s = sty(r);
    if (s[0] == "o") return;
    const rings = rbuild(r);
    if (!rings.length) return;
    const b = r.b;
    if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) return;
    g.strokeStyle = CL[r.st ? "m" : s[0]][ci];
    g.beginPath();
    for (const rg of rings) {
      let f = 1;
      for (const id of rg) {
        const n = nodes.get(id),
          x = n.x * S + ox,
          y = n.y * S + oy;
        if (f) {
          g.moveTo(x, y);
          f = 0;
        } else g.lineTo(x, y);
      }
      g.closePath();
    }
    if (!WF) {
      g.save();
      g.clip("evenodd");
      g.lineWidth = 9 * z;
      g.globalAlpha = 0.4;
      g.stroke();
      g.restore();
    }
    g.lineWidth = WF ? 1 : Math.max(1, 2 * z);
    g.stroke();
  });
}

function rebuildRel() {
  rel.clear();
  rels.forEach((r) => {
    if (r.st != 3) for (const m of r.m) rel.add(m.type[0] + m.ref);
  });
}

document.body.append(
  el(
    "datalist",
    { id: "rl" },
    ...ROLES.map((r) => el("option", { value: r })),
  ),
);

function roleInput(v, f) {
  const i = el("input", {
    value: v,
    size: 8,
    placeholder: t("rel.role"),
    spellcheck: false,
    onchange: () => f(i.value.trim()),
  });
  i.setAttribute("list", "rl");
  return i;
}

function relEdit(r, fn) {
  if (!need()) return;
  snap([["r", r.id]]);
  fn();
  if (r.m.length) touch(r);
  else rmRel(r);
  BV++;
  changed();
}

function pickObj(t, id) {
  select(t, id);
  if (MOB() && t == "r") {
    sheet(1);
    rsel();
  }
}

function newRel(type, role) {
  const o = selo();
  if (!o || !need()) return;
  const id = nid--;
  snap([["r", id]]);
  rels.set(id, {
    id,
    v: 0,
    t: { type },
    m: [{ type: sel.t == "n" ? "node" : "way", ref: o.id, role }],
    st: 2,
  });
  BV++;
  changed();
  pickObj("r", id);
}

// where the selection sits, so the "add to relation" list can show the
// nearby relations instead of whichever fifty happened to load first
function refPt(kind, o) {
  if (!o || o.st == 3) return null;
  if (kind == "n") return Number.isFinite(o.x) ? o : null;
  if (kind == "w") {
    for (const i of o.n) {
      const n = nodes.get(i);
      if (n) return n;
    }
    return null;
  }
  for (const m of o.m || []) {
    if (m.type != "node" && m.type != "way") continue;
    const p = refPt(m.type[0], store(m.type[0]).get(m.ref));
    if (p) return p;
  }
  return null;
}

function relGap(r, p) {
  let best = Infinity;
  for (const m of r.m) {
    const o = store(m.type[0]).get(m.ref);
    if (!o || o.st == 3) continue;
    if (m.type == "node") {
      if (!Number.isFinite(o.x)) continue;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d < best) best = d;
    } else if (m.type == "way") {
      wbb(o);
      const b = o.b;
      if (!b || b[2] < b[0]) continue;
      const dx = Math.max(b[0] - p.x, 0, p.x - b[2]),
        dy = Math.max(b[1] - p.y, 0, p.y - b[3]),
        d = Math.hypot(dx, dy);
      if (d < best) best = d;
    }
  }
  return best;
}

const relClosed = (w) => w.n.length > 3 && w.n[0] == w.n[w.n.length - 1];

function inRing(n, w) {
  return pip(
    [n.x, n.y],
    w.n.map((i) => nodes.get(i)).filter(Boolean),
  );
}

// make one multipolygon out of the selected ways. closed rings get outer or
// inner by how deeply they nest, the same alternating rule iD uses, so an
// island inside a hole is outer again. open ways are outer: there is no ring
// to test containment against.
function msMultipolygon() {
  if (!need()) return;
  const ws = [];
  for (const k of MS) {
    if (k[0] != "w") continue;
    const w = ways.get(+k.slice(1));
    if (w && w.st != 3 && w.n.length > 1 && w.n.every((i) => nodes.has(i)))
      ws.push(w);
  }
  if (ws.length < 2) {
    msg(t("ms.multipolygon_need"));
    return;
  }
  const rings = ws.filter(relClosed),
    members = ws.map((w) => {
      let role = "outer";
      if (relClosed(w)) {
        const n = nodes.get(w.n[0]);
        let depth = 0;
        for (const o of rings) if (o !== w && inRing(n, o)) depth++;
        if (depth % 2) role = "inner";
      }
      return { type: "way", ref: w.id, role };
    }),
    outers = members
      .filter((m) => m.role == "outer")
      .map((m) => ways.get(m.ref)),
    tags = { type: "multipolygon" };
  // with one closed outer there is no ambiguity about where its area tags
  // belong. with several, moving them would merge unrelated features, so the
  // tags stay on their ways. natural=coastline is a line tag and never moves.
  let move = null;
  if (outers.length == 1 && relClosed(outers[0])) {
    move = outers[0];
    const mt = Object.assign({}, move.t);
    delete mt.area;
    delete mt.type; // a way's stray type must not replace multipolygon
    if (mt.natural == "coastline") delete mt.natural;
    Object.assign(tags, mt);
  }
  const id = nid--;
  snap([
    ["r", id],
    ...ws.map((w) => ["w", w.id]),
  ]);
  rels.set(id, { id, v: 0, t: tags, m: members, st: 2 });
  if (move) {
    const keep = {};
    if (move.t.natural == "coastline") keep.natural = "coastline";
    move.t = keep;
    touch(move);
  }
  BV++;
  changed();
  select("r", id);
  msg(t("ms.multipolygon_done", { n: members.length }));
}

function rrels(d, o) {
  const T = sel.t == "n" ? "node" : "way",
    mine = [];
  rels.forEach((r) =>
    r.m.forEach((m, i) => {
      if (r.st != 3 && m.type == T && m.ref == o.id) mine.push([r, i]);
    }),
  );
  d.append(el("br"), el("b", { textContent: t("rel.relations") }));
  mine.forEach(([r, i]) =>
    d.append(
      el(
        "div",
        null,
        el("button", {
          textContent: title(r, "relation"),
          onclick: () => pickObj("r", r.id),
        }),
        " ",
        roleInput(r.m[i].role, (v) =>
          relEdit(r, () => {
            r.m[i].role = v;
          }),
        ),
        el("button", {
          textContent: "x",
          title: t("rel.remove_from"),
          onclick: () => relEdit(r, () => r.m.splice(i, 1)),
        }),
      ),
    ),
  );
  const role = roleInput("", () => {}),
    at = refPt(sel.t, o),
    inRel = new Set(mine.map(([r]) => r.id)),
    opts = [...rels.values()]
      .filter((r) => r.st != 3 && !inRel.has(r.id))
      .map((r) => ({ r, d: at ? relGap(r, at) : 0 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 50)
      .map((x) => x.r),
    s = el(
      "select",
      null,
      el("option", { value: "", textContent: t("rel.add_to") }),
      ...opts.map((r) =>
        el("option", {
          value: r.id,
          textContent: title(r, "relation") + " (" + r.m.length + ")",
        }),
      ),
      ...["multipolygon", "route", "boundary", "restriction"].map((ty) =>
        el("option", {
          value: "n:" + ty,
          textContent: t("rel.new", { type: ty }),
        }),
      ),
    );
  s.onchange = () => {
    const v = s.value;
    if (!v) return;
    if (v.startsWith("n:")) newRel(v.slice(2), role.value.trim());
    else {
      const r = rels.get(+v);
      if (r)
        relEdit(r, () =>
          r.m.push({ type: T, ref: o.id, role: role.value.trim() }),
        );
    }
  };
  d.append(el("div", null, t("rel.role") + " ", role, " ", s));
}

async function loadFull(r) {
  if (r.id < 0) return;
  try {
    merge(
      await (
        await call("GET", "/relation/" + r.id + "/full.json", {
          timeout: 60000,
        })
      ).json(),
    );
    draw();
    rsel();
    msg(t("rel.loaded"));
  } catch (x) {
    msg(t("rel.failed", { msg: x.message }), 0, 1);
  }
}

function rmembers(d, o, all) {
  const box = el("div");
  d.append(
    el("br"),
    el("b", { textContent: t("rel.members", { n: o.m.length }) + " " }),
    el("button", { textContent: t("rel.load_all"), onclick: () => loadFull(o) }),
    box,
  );
  const lim = all ? o.m.length : Math.min(o.m.length, 100);
  for (let i = 0; i < lim; i++) {
    const m = o.m[i],
      obj = store(m.type[0]).get(m.ref),
      mv = (dx) => () => {
        const j = i + dx;
        if (j < 0 || j >= o.m.length) return;
        relEdit(o, () => {
          [o.m[i], o.m[j]] = [o.m[j], o.m[i]];
        });
      };
    box.append(
      el(
        "div",
        null,
        el("button", {
          textContent:
            obj && obj.st != 3
              ? title(obj, m.type)
              : t("rel.not_loaded", { type: m.type, id: m.ref }),
          disabled: !obj || obj.st == 3,
          onclick: () => pickObj(m.type[0], m.ref),
        }),
        " ",
        roleInput(m.role, (v) =>
          relEdit(o, () => {
            o.m[i].role = v;
          }),
        ),
        ...(o.t.type == "multipolygon" && m.type == "way"
          ? [
              el("button", {
                textContent: t("rel.flip_role"),
                title: t("rel.flip_role"),
                onclick: () =>
                  relEdit(o, () => {
                    m.role = m.role == "inner" ? "outer" : "inner";
                  }),
              }),
            ]
          : []),
        el("button", {
          textContent: "^",
          title: t("rel.move_up"),
          onclick: mv(-1),
        }),
        el("button", {
          textContent: "v",
          title: t("rel.move_down"),
          onclick: mv(1),
        }),
        el("button", {
          textContent: "x",
          title: t("rel.remove_member"),
          onclick: () => relEdit(o, () => o.m.splice(i, 1)),
        }),
      ),
    );
  }
  if (!all && o.m.length > 100)
    box.append(
      el("button", {
        textContent: t("rel.show_all", { n: o.m.length }),
        onclick: () => {
          box.replaceWith(
            (() => {
              const tmp = el("div");
              rmembers(tmp, o, true);
              return tmp.lastChild;
            })(),
          );
        },
      }),
    );
}

function rlist(d) {
  const rs = [...rels.values()].filter((r) => r.st != 3);
  if (!rs.length) return;
  d.append(
    el(
      "details",
      null,
      el("summary", {
        textContent: t("rel.loaded_list", { n: rs.length }),
      }),
      el(
        "div",
        null,
        ...rs.slice(0, 60).map((r) =>
          el(
            "div",
            null,
            el("button", {
              textContent: title(r, "relation"),
              onclick: () => pickObj("r", r.id),
            }),
          ),
        ),
      ),
    ),
  );
}
