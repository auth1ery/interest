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

// search.js - search and gps

function rsearch(d) {
  const r = el("div"),
    i = el("input", { size: 22, placeholder: "search place or lat,lon" });
  const go = () => search(i.value, r);
  i.onkeydown = (e) => {
    if (e.key == "Enter") go();
  };
  d.append(i, el("button", { textContent: "go", onclick: go }), r);
}

async function goObj(type, id, r, fit = true) {
  r.textContent = "loading " + type + " " + id + "...";
  try {
    const path =
      type == "node"
        ? "/node/" + id + ".json"
        : "/" + type + "/" + id + "/full.json";
    merge(await (await call("GET", path)).json());
    r.textContent = "";
    const k = type[0];
    if (!store(k).has(id)) {
      r.textContent = "not found";
      return;
    }
    select(k, id);
    if (fit) zoomSel();
    if (pcur) pane("");
  } catch (x) {
    r.textContent = "load failed: " + x.message;
  }
}

function focusSearch() {
  if (MOB()) {
    pane("sr");
    return;
  }
  if (sel || MS.size) select(null);
  const i = $("sl").querySelector("input");
  if (i) {
    i.focus();
    i.select();
  }
}

async function search(s, r) {
  s = s.trim();
  if (!s) return;
  const T = { n: "node", w: "way", r: "relation" },
    lk = s.match(/(?:^|[/.])(node|way|relation)\/(\d+)/i),
    pl = s.match(/^(node|way|relation|n|w|r)[\s#:/]*(\d+)$/i),
    ob = lk || pl;
  if (ob) {
    const t = ob[1].length == 1 ? T[ob[1].toLowerCase()] : ob[1].toLowerCase();
    goObj(t, +ob[2], r);
    return;
  }
  const mp = s.match(
    /#map=(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/,
  );
  if (mp) {
    jump(+mp[2], +mp[3], +mp[1]);
    if (pcur) pane("");
    return;
  }
  const m = s.match(/^(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/);
  if (m) {
    jump(+m[1], +m[2], 17);
    if (pcur) pane("");
    return;
  }
  r.textContent = "searching...";
  try {
    const j = await (
      await fetch(
        "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=" +
          encodeURIComponent(s),
      )
    ).json();
    r.textContent = "";
    if (!j.length) r.textContent = "no result";
    j.forEach((x) => {
      const b = x.boundingbox.map(Number);
      r.append(
        el(
          "div",
          null,
          el("button", {
            textContent: x.display_name.slice(0, 60),
            onclick: () => {
              fit(X(b[2]), Y(b[1]), X(b[3]), Y(b[0]));
              if (pcur) pane("");
            },
          }),
        ),
      );
    });
  } catch (x) {
    r.textContent = "search failed";
  }
}

function locate() {
  if (!navigator.geolocation) {
    msg("no geolocation");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (p) => jump(p.coords.latitude, p.coords.longitude, Math.max(V.z, 17)),
    (x) => msg("locate failed: " + x.message),
  );
}
