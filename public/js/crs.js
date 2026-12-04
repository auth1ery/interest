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

// crs.js - coordinate system picker, readout, jump to coordinates

const CRSUI = (() => {
  const st = { d: "wgs84", p: "geo", z: 0, at: null, lt: 0 };

  const fill = (s, rows) => {
    s.textContent = "";
    rows.forEach((r) =>
      s.append(el("option", { value: r[0], textContent: r[1] })),
    );
  };

  const sel = () => ({ d: st.d, p: st.p });

  const rows = () => {
    const r = [["geo", "latitude, longitude"]];
    CRS.projs(st.d).forEach((p) => r.push([p.id, p.name]));
    return r;
  };

  const info = () => {
    const d = CRS.defs[st.d];
    const lines = [];
    if (!d) lines.push("osm stores wgs 84, nothing to convert");
    else {
      lines.push(d.note);
      if (d.aka) lines.push("also: " + d.aka);
      if (d.acc) lines.push("accuracy: " + d.acc);
      lines.push(d.src);
      if (st.at) {
        if (!CRS.inside(st.d, st.at[0], st.at[1]))
          lines.push("view is outside this datum's area of use");
        else if (CRS.moves(st.d)) {
          const s = CRS.shift(st.d, st.at[0], st.at[1]);
          lines.push(
            "same spot reads " +
              s[0].toFixed(2) +
              " m e, " +
              s[1].toFixed(2) +
              " m n vs wgs 84",
          );
        }
      }
    }
    $("cx").replaceChildren(...lines.map((l) => el("div", null, l)));
  };

  const save = () => {
    try {
      localStorage.setItem("cs", JSON.stringify({ d: st.d, p: st.p }));
    } catch (e) {}
  };

  const set = async (d, p) => {
    try {
      await CRS.load(d);
    } catch (e) {
      msg(e.message);
      $("cd").value = st.d;
      return;
    }
    st.d = d;
    const r = rows();
    st.p = r.some((x) => x[0] == p) ? p : "geo";
    st.z = 0;
    fill($("cp"), r);
    $("cp").value = st.p;
    $("cp").hidden = r.length < 2;
    save();
    info();
    redraw();
  };

  const text = (lat, lon) => {
    st.at = [lat, lon];
    if (st.d == "wgs84" && st.p == "geo")
      return lat.toFixed(5) + ", " + lon.toFixed(5);
    const r = CRS.show(sel(), lat, lon);
    if (r.zone) st.z = r.zone;
    const n = Date.now();
    if (!$("pdt").hidden && n - st.lt > 250) {
      st.lt = n;
      info();
    }
    return r.text;
  };

  const redraw = () => {
    if (st.at) $("co").textContent = text(st.at[0], st.at[1]);
  };

  const go = () => {
    const r = CRS.read(sel(), $("ci").value, CRS.epoch(), st.z);
    if (r.err) {
      msg(r.err);
      return;
    }
    jump(r.lat, r.lon, Math.max(V.z, 17));
    msg("moved to " + r.lat.toFixed(6) + ", " + r.lon.toFixed(6) + " (wgs 84)");
  };

  const init = async () => {
    fill(
      $("cd"),
      CRS.man.map((m) => [m.id, m.name]),
    );
    let s = {};
    try {
      s = JSON.parse(localStorage.getItem("cs") || "{}");
    } catch (e) {}
    $("cd").onchange = () => set($("cd").value, "geo");
    $("cp").onchange = () => {
      st.p = $("cp").value;
      save();
      info();
      redraw();
    };
    $("cg").onclick = go;
    $("ci").onkeydown = (e) => {
      if (e.key == "Enter") go();
    };
    $("cd").value = "wgs84";
    $("cp").hidden = true;
    $("cd").value = s.d || "wgs84";
    await set(s.d || "wgs84", s.p || "geo");
  };

  return { init, text, sel };
})();
