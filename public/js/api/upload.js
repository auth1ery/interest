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
  const nx = (n) => {
    const pos =
      n.lat !== undefined &&
      n.lon !== undefined &&
      Number.isFinite(+n.lat) &&
      Number.isFinite(+n.lon)
        ? ' lat="' + (+n.lat).toFixed(7) + '" lon="' + (+n.lon).toFixed(7) + '"'
        : "";
    return (
      '<node id="' +
      n.id +
      '"' +
      (n.id > 0 ? ' version="' + n.v + '"' : "") +
      ' changeset="' +
      id +
      '"' +
      pos +
      ">" +
      t(n.t) +
      "</node>"
    );
  };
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
  const n = P.c + P.m + P.d;
  if (n > 10000)
    return "too many changes for one changeset (" + n + " of 10000)";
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

function suggestComment() {
  const g = new Map();
  for (const m of [nodes, ways, rels])
    m.forEach((o) => {
      if (!o.st || !has(o.t)) return;
      const p = presetOf(o),
        k =
          (o.st == 2 ? "add" : o.st == 1 ? "update" : "delete") +
          " " +
          (p ? p.l.toLowerCase() : "feature");
      g.set(k, (g.get(k) || 0) + 1);
    });
  if (!g.size) return "update map geometry";
  const parts = [...g]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, n]) => {
      const [a, ...r] = k.split(" ");
      return a + " " + n + " " + r.join(" ") + (n > 1 ? "s" : "");
    });
  const s = parts.join(", ") + (g.size > 3 ? " and more" : "");
  return (s[0].toUpperCase() + s.slice(1)).slice(0, 255);
}

function exportOsc() {
  if (!pending()) {
    msg("no changes to export");
    return;
  }
  const b = new Blob(['<?xml version="1.0" encoding="UTF-8"?>' + osc(0)], {
      type: "application/xml",
    }),
    a = el("a", {
      href: URL.createObjectURL(b),
      download:
        "interest-" +
        new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-") +
        ".osc",
    });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function importOsc(s) {
  if (pending()) {
    msg("save or discard your changes first");
    return;
  }
  const d = new DOMParser().parseFromString(s, "text/xml");
  if (
    d.getElementsByTagName("parsererror").length ||
    !d.getElementsByTagName("osmChange").length
  ) {
    msg("not a valid osc file");
    return;
  }
  const tg = (e) => {
    const t = {};
    for (const k of e.children)
      if (k.tagName == "tag") t[k.getAttribute("k")] = k.getAttribute("v");
    return t;
  };
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9,
    low = nid,
    cnt = 0;
  for (const sec of d.documentElement.children) {
    const st =
      sec.tagName == "create"
        ? 2
        : sec.tagName == "modify"
          ? 1
          : sec.tagName == "delete"
            ? 3
            : 0;
    if (!st) continue;
    for (const e of sec.children) {
      const id = +e.getAttribute("id"),
        v = +e.getAttribute("version") || 0,
        t = tg(e),
        ty = e.tagName;
      if (id < 0) low = Math.min(low, id - 1);
      if (ty == "node") {
        const la = e.getAttribute("lat"),
          lo = e.getAttribute("lon"),
          hasPos =
            la !== null &&
            lo !== null &&
            la.trim() !== "" &&
            lo.trim() !== "" &&
            Number.isFinite(+la) &&
            Number.isFinite(+lo),
          n = hasPos
            ? setPos({ id, v, t, st }, +la, +lo)
            : Object.assign(nodes.get(id) || {}, { id, v, t, st });
        nodes.set(id, n);
        if (hasPos) {
          x0 = Math.min(x0, n.x);
          x1 = Math.max(x1, n.x);
          y0 = Math.min(y0, n.y);
          y1 = Math.max(y1, n.y);
        }
      } else if (ty == "way") {
        ways.set(id, {
          id,
          v,
          n: [...e.children]
            .filter((k) => k.tagName == "nd")
            .map((k) => +k.getAttribute("ref")),
          t,
          st,
        });
      } else if (ty == "relation") {
        rels.set(id, {
          id,
          v,
          t,
          m: [...e.children]
            .filter((k) => k.tagName == "member")
            .map((k) => ({
              type: k.getAttribute("type"),
              ref: +k.getAttribute("ref"),
              role: k.getAttribute("role") || "",
            })),
          st,
        });
      } else continue;
      cnt++;
    }
  }
  nid = Math.min(nid, low);
  BV++;
  RV++;
  if (typeof giReset == "function") giReset();
  changed();
  if (x1 >= x0) {
    if (x1 - x0 < 1e-6) {
      x0 -= 1e-5;
      x1 += 1e-5;
    }
    if (y1 - y0 < 1e-6) {
      y0 -= 1e-5;
      y1 += 1e-5;
    }
    fit(x0, y0, x1, y1);
  }
  msg("imported " + cnt + " objects from osc");
}

function pickOsc() {
  const i = el("input", {
    type: "file",
    accept: ".osc,.xml",
    onchange: async () => {
      const f = i.files[0];
      if (f) importOsc(await f.text());
    },
  });
  i.click();
}

const draftBC =
    typeof BroadcastChannel != "undefined"
      ? new BroadcastChannel("interest-draft")
      : null,
  tabId = Math.random().toString(36).slice(2);

if (draftBC)
  draftBC.onmessage = (e) => {
    if (e.data && e.data.t != tabId && pending())
      toast(
        "another tab is editing too, drafts will overwrite each other",
        10000,
      );
  };

async function saveDraftNow() {
  clearTimeout(draftT);
  draftT = 0;
  draftDirty = 0;
  if (!draftLoaded) return;
  const ds = $("ds");
  if (!pending()) {
    try {
      localStorage.removeItem("dr");
    } catch (e) {}
    try {
      await KV.del("dr");
    } catch (e) {}
    if (ds) ds.textContent = "";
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
  const ok = () => {
    draftWarn = 0;
    if (ds) ds.textContent = "draft saved";
    if (draftBC) draftBC.postMessage({ t: tabId });
  };
  try {
    await KV.set("dr", s);
    try {
      localStorage.removeItem("dr");
    } catch (e) {}
    ok();
    return;
  } catch (e) {}
  try {
    localStorage.setItem("dr", s);
    ok();
  } catch (e) {
    if (ds) ds.textContent = "draft not saved";
    if (!draftWarn) {
      draftWarn = 1;
      toast("could not save your draft, upload soon", 8000);
    }
  }
}

const cmHist = () => {
  try {
    const r = JSON.parse(localStorage.getItem("cmh") || "[]");
    return Array.isArray(r) ? r : [];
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
  // an upload can take minutes. without this guard the panel is rebuilt while
  // the request is still in flight, so a second upload can start and edits
  // made meanwhile are thrown away by reset() when the first one finishes.
  if (upBusy) return;
  if (typeof rvBusy != "undefined" && rvBusy) {
    msg("revert in progress");
    return;
  }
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
  upBusy = 1;
  // armed "drag anywhere to move" would otherwise keep editing the map while
  // the uploaded snapshot is in flight
  moveObj = null;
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
    call("PUT", "/changeset/" + cs + "/close", {
      auth: 1,
      timeout: 30000,
    }).catch(() => {});
    const id = cs;
    cs = 0;
    cmRemember(cm);
    cmt = "";
    imgUsed.clear();
    // storage can refuse writes in a private window or when it is full. this
    // line runs after the upload succeeded, so a throw here used to leave the
    // button disabled and invite a second upload of the same edits.
    try {
      localStorage.removeItem("cm");
    } catch (e) {}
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
  } finally {
    upBusy = 0;
    const b = $("upb");
    if (b) {
      b.disabled = false;
      b.textContent = "upload";
    }
  }
}

let draftT = 0,
  draftDirty = 0,
  draftLoaded = 0,
  draftWarn = 0;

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
  SHP = [];
  pnote = null;
  moveObj = null;
  sheet(0);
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
  // render caches too: giQ restarts at 0 on the next page load, so a restored
  // _gq can equal a fresh query id and make the object skip that query
  delete r._gq;
  delete r._poi;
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
      const dn = Array.isArray(d.n) ? d.n : [],
        dw = Array.isArray(d.w) ? d.w : [],
        dq = Array.isArray(d.q) ? d.q : [],
        dr = Array.isArray(d.r) ? d.r : [];
      for (const n of dn)
        if (n && Number.isFinite(n.id)) nodes.set(n.id, n);
      for (const w of dw)
        if (w && Number.isFinite(w.id)) ways.set(w.id, w);
      for (const r of dq)
        if (r && Number.isFinite(r.id)) rels.set(r.id, r);
      for (const r of dr) if (typeof r == "string") rel.add(r);
      // an older or damaged draft can have no usable nid. Math.min(nid,
      // undefined) is NaN, and then every new node, way and relation got id
      // NaN and overwrote the previous one. derive the next free negative id
      // from whatever was actually restored instead.
      let low =
        Number.isFinite(d.nid) && d.nid < 0 ? Math.min(nid, d.nid) : nid;
      for (const o of [...dn, ...dw, ...dq])
        if (o && Number.isFinite(o.id) && o.id < 0)
          low = Math.min(low, o.id - 1);
      nid = low;
      if (dn.length || dw.length || dq.length)
        toast("restored unsaved changes", 15000, {
          label: "discard",
          fn: () => reset(),
        });
    }
  } catch (e) {}
  draftLoaded = 1;
  BV++;
  RV++;
  if (typeof giReset == "function") giReset();
  changed();
}

cmList();
