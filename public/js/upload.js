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

// upload.js - changesets, upload, drafts

function osc(id) {
  const t = (o) =>
    Object.keys(o)
      .map((k) => '<tag k="' + esc(k) + '" v="' + esc(o[k]) + '"/>')
      .join("");
  const nx = (n) =>
    '<node id="' +
    n.id +
    '"' +
    (n.id > 0 ? ' version="' + n.v + '"' : "") +
    ' changeset="' +
    id +
    '" lat="' +
    n.lat +
    '" lon="' +
    n.lon +
    '">' +
    t(n.t) +
    "</node>";
  const wx = (w) =>
    '<way id="' +
    w.id +
    '"' +
    (w.id > 0 ? ' version="' + w.v + '"' : "") +
    ' changeset="' +
    id +
    '">' +
    w.n.map((i) => '<nd ref="' + i + '"/>').join("") +
    t(w.t) +
    "</way>";
  const rx = (r) =>
    '<relation id="' +
    r.id +
    '"' +
    (r.id > 0 ? ' version="' + r.v + '"' : "") +
    ' changeset="' +
    id +
    '">' +
    r.m
      .map(
        (m) =>
          '<member type="' +
          m.type +
          '" ref="' +
          m.ref +
          '" role="' +
          esc(m.role) +
          '"/>',
      )
      .join("") +
    t(r.t) +
    "</relation>";
  let a = "",
    b = "",
    d = "";
  nodes.forEach((n) => {
    if (n.st == 2) a += nx(n);
    else if (n.st == 1) b += nx(n);
  });
  ways.forEach((w) => {
    if (w.st == 2) a += wx(w);
    else if (w.st == 1) b += wx(w);
  });
  rels.forEach((r) => {
    if (r.st == 2) a += rx(r);
    else if (r.st == 1) b += rx(r);
  });
  rels.forEach((r) => {
    if (r.st == 3) d += rx(r);
  });
  ways.forEach((w) => {
    if (w.st == 3) d += wx(w);
  });
  nodes.forEach((n) => {
    if (n.st == 3) d += nx(n);
  });
  return (
    '<osmChange version="0.6" generator="interest ' +
    C.ver +
    '">' +
    (a ? "<create>" + a + "</create>" : "") +
    (b ? "<modify>" + b + "</modify>" : "") +
    (d ? '<delete if-unused="true">' + d + "</delete>" : "") +
    "</osmChange>"
  );
}

function check() {
  const used = new Set();
  ways.forEach((w) => {
    if (w.st != 3) w.n.forEach((i) => used.add(i));
  });
  rels.forEach((r) => {
    if (r.st != 3)
      r.m.forEach((m) => {
        if (m.type == "node") used.add(m.ref);
      });
  });
  for (const w of ways.values())
    if (w.st == 2 && !has(w.t) && !rel.has("w" + w.id))
      return "new way " + w.id + " has no tags";
  for (const n of nodes.values())
    if (n.st == 2 && !has(n.t) && !used.has(n.id))
      return "new node " + n.id + " has no tags";
  for (const r of rels.values())
    if (r.st == 2 && !r.t.type)
      return "new relation " + r.id + " needs a type tag";
  return "";
}

const cmHist = () => {
  try {
    return JSON.parse(localStorage.getItem("cmh") || "[]");
  } catch (e) {
    return [];
  }
};

function cmList() {
  let d = $("cml");
  if (!d) {
    d = el("datalist", { id: "cml" });
    document.body.append(d);
  }
  d.textContent = "";
  d.append(...cmHist().map((v) => el("option", { value: v })));
}

function cmRemember(s) {
  const r = cmHist().filter((x) => x != s);
  r.unshift(s);
  try {
    localStorage.setItem("cmh", JSON.stringify(r.slice(0, 10)));
  } catch (e) {}
  cmList();
}

async function upload() {
  if (!need()) return;
  const cm = cmt.trim();
  if (!cm) {
    msg("changeset comment required bro");
    return;
  }
  const bad = check();
  if (bad) {
    msg(bad);
    return;
  }
  const ub = $("upb");
  if (ub) ub.disabled = true;
  try {
    if (!cs) {
      cs = +(await (
        await call("PUT", "/changeset/create", {
          auth: 1,
          ct: "text/xml",
          body: csXml(cm, srcv.trim()),
        })
      ).text());
    }
    await call("POST", "/changeset/" + cs + "/upload", {
      auth: 1,
      ct: "text/xml",
      body: osc(cs),
    });
    call("PUT", "/changeset/" + cs + "/close", { auth: 1 }).catch(() => {});
    const id = cs;
    cs = 0;
    cmRemember(cm);
    cmt = "";
    imgUsed.clear();
    localStorage.removeItem("cm");
    view = "sel";
    sheet(0);
    reset();
    msg("uploaded in changeset " + id, true);
    toast("uploaded in changeset " + id, 15000, {
      label: "open",
      fn: () => open(C.web + "/changeset/" + id, "_blank", "noopener"),
    });
  } catch (x) {
    const closed = /closed/i.test(x.message);
    if (x.s == 410 || (x.s == 409 && closed)) cs = 0;
    if (x.s == 409 && !closed && (await resolveConflict(x.message))) {
      changed();
      msg("conflict resolved, review and upload again");
      return;
    }
    msg("upload failed: " + x.message);
    const b = $("upb");
    if (b) b.disabled = false;
  }
}

let draftT = 0,
  draftDirty = 0,
  draftLoaded = 0,
  draftWarn = 0;

async function saveDraftNow() {
  clearTimeout(draftT);
  draftT = 0;
  draftDirty = 0;
  if (!draftLoaded) return;
  if (!pending()) {
    try {
      localStorage.removeItem("dr");
    } catch (e) {}
    try {
      await KV.del("dr");
    } catch (e) {}
    return;
  }
  const need2 = new Set(),
    W = [],
    N = [],
    R = [];
  ways.forEach((w) => {
    if (w.st) {
      W.push(slim(w));
      w.n.forEach((i) => need2.add(i));
    }
  });
  nodes.forEach((n) => {
    if (n.st || need2.has(n.id)) N.push(slim(n));
  });
  rels.forEach((r) => {
    if (r.st) R.push(slim(r));
  });
  let s;
  try {
    s = JSON.stringify({ n: N, w: W, q: R, r: [...rel], nid });
  } catch (e) {
    return;
  }
  try {
    await KV.set("dr", s);
    draftWarn = 0;
    try {
      localStorage.removeItem("dr");
    } catch (e) {}
    return;
  } catch (e) {}
  try {
    localStorage.setItem("dr", s);
    draftWarn = 0;
  } catch (e) {
    if (!draftWarn) {
      draftWarn = 1;
      toast("could not save your draft, upload soon", 8000);
    }
  }
}

function reset() {
  nodes.clear();
  ways.clear();
  rel.clear();
  rels.clear();
  hist.length = 0;
  redoS.length = 0;
  MS.clear();
  hov = null;
  hk = "";
  if (typeof ch !== "undefined") ch = { t: 0, h: null };
  sel = null;
  draft = [];
  dcount = 0;
  BV++;
  RV++;
  for (const k of [...done]) if (k[0] == "d") done.delete(k);
  changed();
  saveDraftNow();
  refresh();
  DIFF.base.clear();
  VAL.list = [];
  VAL.all = 0;
  vbadge();
}

const slim = (o) => {
  const r = Object.assign({}, o);
  delete r.b;
  delete r.bv;
  delete r.s;
  delete r.ar;
  delete r.rings;
  delete r.rv;
  return r;
};

function saveDraft() {
  draftDirty = 1;
  clearTimeout(draftT);
  draftT = setTimeout(saveDraftNow, 300);
}

addEventListener("pagehide", () => {
  if (draftDirty) saveDraftNow();
});

async function loadDraft() {
  try {
    let raw = null;
    try {
      raw = await KV.get("dr");
    } catch (e) {}
    if (raw == null) {
      raw = localStorage.getItem("dr");
      if (raw != null) {
        try {
          await KV.set("dr", raw);
          localStorage.removeItem("dr");
        } catch (e) {}
      }
    }
    const d = JSON.parse(raw || "null");
    if (d) {
      d.n.forEach((n) => nodes.set(n.id, n));
      d.w.forEach((w) => ways.set(w.id, w));
      (d.q || []).forEach((r) => rels.set(r.id, r));
      d.r.forEach((r) => rel.add(r));
      nid = Math.min(nid, d.nid);
      toast("restored unsaved changes", 15000, {
        label: "discard",
        fn: () => reset(),
      });
    }
  } catch (e) {}
  draftLoaded = 1;
  BV++;
  RV++;
  changed();
}

cmList();
