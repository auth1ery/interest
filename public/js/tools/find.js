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

// find.js - search loaded data by tags

const rxe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function fq(q) {
  const f = [];
  for (const w of q.trim().split(/\s+/).filter(Boolean)) {
    let m;
    if ((m = w.match(/^type:(node|way|relation)$/i))) {
      const t = m[1].toLowerCase();
      f.push((o, ty) => ty == t);
    } else if ((m = w.match(/^is:(new|modified)$/i))) {
      const s = m[1].toLowerCase() == "new" ? 2 : 1;
      f.push((o) => o.st == s);
    } else if ((m = w.match(/^has:(.+)$/i))) {
      const k = m[1];
      f.push((o) => k in o.t);
    } else if (w[0] == "!" && w.length > 1) {
      const k = w.slice(1);
      f.push((o) => !(k in o.t));
    } else if ((m = w.match(/^([^=!~]+)(!=|=|~)(.+)$/))) {
      const k = m[1],
        op = m[2],
        v = m[3],
        re = new RegExp(
          op == "~" ? v : "^" + v.split("*").map(rxe).join(".*") + "$",
          "i",
        );
      f.push(
        op == "!="
          ? (o) => !(k in o.t) || !re.test(o.t[k])
          : (o) => k in o.t && re.test(o.t[k]),
      );
    } else {
      const s = w.toLowerCase();
      f.push((o) =>
        [o.t.name, o.t.ref, o.t["addr:housenumber"], o.t["addr:street"]].some(
          (x) => x && x.toLowerCase().includes(s),
        ),
      );
    }
  }
  return f;
}

function frun(q) {
  const fs = fq(q),
    out = [];
  if (!fs.length) return out;
  const scan = (m, ty) =>
    m.forEach((o) => {
      if (out.length >= 2000 || o.st == 3 || !has(o.t)) return;
      if (fs.every((f) => f(o, ty))) out.push([ty, o]);
    });
  scan(nodes, "node");
  scan(ways, "way");
  scan(rels, "relation");
  return out;
}

function zoomAll(r) {
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9;
  const grow = (x, y) => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  };
  const seen = new Set();
  const growRel = (rel) => {
    if (!rel || seen.has(rel.id)) return;
    seen.add(rel.id);
    for (const m of rel.m) {
      if (m.type == "node") {
        const n = nodes.get(m.ref);
        if (n) grow(n.x, n.y);
      } else if (m.type == "way") {
        const w = ways.get(m.ref);
        if (!w) continue;
        wbb(w);
        if (w.b[0] > w.b[2]) continue;
        grow(w.b[0], w.b[1]);
        grow(w.b[2], w.b[3]);
      } else growRel(rels.get(m.ref));
    }
  };
  for (const [ty, o] of r) {
    if (ty == "node") grow(o.x, o.y);
    else if (ty == "way") {
      wbb(o);
      if (o.b[0] > o.b[2]) continue;
      grow(o.b[0], o.b[1]);
      grow(o.b[2], o.b[3]);
    } else growRel(o);
  }
  if (x1 < x0) {
    msg("no loaded geometry to zoom to");
    return;
  }
  fit(x0, y0, x1, y1);
}

function rfind() {
  const d = $("pfd");
  d.textContent = "";
  const box = el("div", { id: "fdr" }),
    inp = el("input", {
      size: 30,
      placeholder: "highway=residential !name type:way",
      spellcheck: false,
      autocomplete: "off",
      oninput: () => paint(),
    }),
    paint = () => {
      box.textContent = "";
      if (!inp.value.trim()) {
        box.append(
          "key=value, key=*, key!=value, key~regex, !key, has:key, type:way, is:new, or a name",
        );
        return;
      }
      let r;
      try {
        r = frun(inp.value);
      } catch (e) {
        box.append("bad query");
        return;
      }
      if (!r.length) {
        box.append("no matches in loaded data");
        return;
      }
      box.append(
        el(
          "div",
          null,
          r.length + " match(es) ",
          el("button", {
            textContent: "zoom to all",
            onclick: () => zoomAll(r),
          }),
        ),
      );
      r.slice(0, 100).forEach(([ty, o]) =>
        box.append(
          el(
            "div",
            null,
            el("button", {
              textContent: title(o, ty),
              onclick: () => {
                pickObj(ty[0], o.id);
                zoomSel();
              },
            }),
          ),
        ),
      );
      if (r.length > 100) box.append("showing the first 100");
    };
  d.append(el("b", { textContent: "find in loaded data" }), el("br"), inp, box);
  paint();
  inp.focus();
}
