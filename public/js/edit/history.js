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

// history.js - "last edited by": who touched an object last, when, and in which changeset

const editMeta = (o) => ({
  ts: o.timestamp,
  u: o.user,
  ui: o.uid,
  cg: o.changeset,
});

const setMeta = (o, s) => Object.assign(o, editMeta(s));

const osmUrl = (path) => C.web + path;

function link(href, text, title) {
  return el("a", {
    href,
    target: "_blank",
    rel: "noopener",
    textContent: text,
    title: title || "",
  });
}

// one line for the sidebar:
// last edited by mapper, 3 months ago, in changeset 1234 (v3)
function rhist(d, o, kind) {
  if (!o) return;
  const box = el("div", { className: "hist" });
  if (o.id < 0) {
    box.append("new, not uploaded yet");
    d.append(box);
    return;
  }
  if (!o.ts && !o.u && !o.cg) {
    // object came from a draft saved before this existed
    box.append("last edit info loads with the object, reload to see it");
    d.append(box);
    return;
  }
  box.append("last edited by ");
  if (o.u) box.append(link(osmUrl("/user/" + encodeURIComponent(o.u)), o.u));
  else box.append(el("i", { textContent: "a hidden user" }));
  if (o.ts)
    box.append(
      ", ",
      el("span", { title: stamp(o.ts), textContent: ago(o.ts) }),
    );
  if (o.cg)
    box.append(
      ", in ",
      link(osmUrl("/changeset/" + o.cg), "changeset " + o.cg),
    );
  box.append(
    " (v" + o.v + ") ",
    link(osmUrl("/" + kind + "/" + o.id + "/history"), "all versions"),
  );
  if (o.st == 1)
    box.append(
      el("small", { textContent: "you changed it, not uploaded yet" }),
    );
  d.append(box);
}

// compact version for the mobile action bar: "last edit: mapper, 3 months ago"
function histLine(o) {
  if (!o || o.id < 0 || (!o.u && !o.ts)) return "";
  return el("small", {
    textContent:
      " last edit: " + (o.u || "hidden user") + (o.ts ? ", " + ago(o.ts) : ""),
  });
}
