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

// notes.js - osm notes

const pn = (f) => {
  const p = f.properties,
    [lon, lat] = f.geometry.coordinates;
  return {
    id: p.id,
    lat,
    lon,
    x: X(lon),
    y: Y(lat),
    open: p.status == "open",
    c: p.comments || [],
  };
};

async function loadNotes() {
  const my = ++nt,
    S = SC();
  const b = [
    LON(V.x - CW / 2 / S),
    LAT(V.y + CH / 2 / S),
    LON(V.x + CW / 2 / S),
    LAT(V.y - CH / 2 / S),
  ]
    .map((v) => v.toFixed(5))
    .join(",");
  try {
    const j = await (
      await call("GET", "/notes.json?limit=100&closed=-1&bbox=" + b, {
        timeout: 30000,
      })
    ).json();
    // the layer can be switched off while this request is in flight. without
    // the L.n test the reply used to refill the cleared layer.
    if (my != nt || !L.n) return;
    notes.clear();
    for (const f of j.features) notes.set(f.properties.id, pn(f));
    if (sel && sel.t == "o" && !notes.has(sel.id)) notes.set(sel.id, sel.o);
    draw();
  } catch (x) {
    if (my == nt && L.n) msg(t("notes.failed", { msg: x.message }), 0, 1);
  }
}

async function postNote(text) {
  // selecting anything, reloading or leaving the note tool clears pnote while
  // the note sheet can still be open. posting then used to throw.
  if (!pnote) {
    msg(t("note.pick_spot"));
    return;
  }
  text = text.trim();
  if (!text) {
    msg(t("note.empty"));
    return;
  }
  const p = new URLSearchParams({
    lat: LAT(pnote.y).toFixed(7),
    lon: LON(pnote.x).toFixed(7),
    text,
  });
  try {
    const n = pn(
      await (await call("POST", "/notes.json?" + p, { auth: 1 })).json(),
    );
    notes.set(n.id, n);
    setTool("sel");
    select("o", n.id, n);
    // the sheet is a phone affordance. asking for it on desktop left the
    // global sheetOn flag stuck true for the rest of the session.
    if (MOB()) sheet(1);
    msg(t("note.created", { id: n.id }));
  } catch (x) {
    msg(t("note.failed", { msg: x.message }), 0, 1);
  }
}

async function nact(n, a, text) {
  if (!need()) return;
  if (a == "comment" && !text.trim()) {
    msg(t("note.empty_comment"));
    return;
  }
  try {
    const m = pn(
      await (
        await call(
          "POST",
          "/notes/" +
            n.id +
            "/" +
            a +
            ".json?" +
            new URLSearchParams({ text: text.trim() }),
          { auth: 1 },
        )
      ).json(),
    );
    notes.set(m.id, m);
    select("o", m.id, m);
    return m;
  } catch (x) {
    msg(t("note.action_failed", { msg: x.message }), 0, 1);
  }
}
