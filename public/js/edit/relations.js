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
    opts = [...rels.values()].filter((r) => r.st != 3).slice(0, 50),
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
