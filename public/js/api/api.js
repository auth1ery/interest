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

// api.js - osm api: calls, merge, loading, refresh, hash

let zsBase = "",
  loadErr = "";
// object counts right after the last prune, so a dataset that is simply dense
// is not pruned again on every refresh
let pruneN = 0,
  pruneW = 0;

// pump only runs three loads at a time, so a request that never settles would
// stop all map loading until a page reload. generous enough for a dense z16
// cell on a slow link, but short enough that a stalled connection frees its
// slot and the normal retry/backoff takes over. uploads are not timed: a large
// changeset can legitimately take minutes.
const LOAD_TIMEOUT = 45000;

function zsShow() {
  const n = jq.length + act;
  $("zs").textContent = [zsBase, n ? t("api.loading", { n }) : ""]
    .filter(Boolean)
    .join(", ");
}

function changed(keep) {
  if (batching) return;
  P.c = P.m = P.d = 0;
  for (const m of [nodes, ways, rels])
    m.forEach((o) => {
      if (o.st == 2) P.c++;
      else if (o.st == 1) P.m++;
      else if (o.st == 3) P.d++;
    });
  rebuildRel();
  const n = P.c + P.m + P.d;
  document.title = (n ? "(" + n + ") " : "") + "interest";
  document.querySelectorAll("[data-a=save]").forEach((b) => {
    b.textContent = t("app.save", { n });
    b.disabled = !n;
    b.hidden = !n && b.parentNode.id == "bb";
  });
  document.querySelectorAll("[data-a=redo]").forEach((b) => {
    b.disabled = !redoS.length;
  });
  document.querySelectorAll("[data-a=undo]").forEach((b) => {
    b.disabled = !hist.length;
  });
  if (!n && view == "save") view = "sel";
  if (keep) rab();
  else rsel();
  draw();
  saveDraft();
}

function pump() {
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  while (act < 3 && jq.length && Date.now() >= hold) {
    const j = jq.shift();
    let ok = 0;
    act++;
    j.run()
      .then(() => {
        ok = 1;
        failCount = 0;
        // one cell got through, so the network is working again: do not make
        // the cells still queued wait out a backoff for a failure that is over
        hold = 0;
      })
      .catch((x) => {
        done.delete(j.key);
        failCount++;
        const wait = Math.min(
            60000,
            4000 * Math.pow(2, Math.min(failCount - 1, 4)),
          ),
          on = typeof navigator === "undefined" || navigator.onLine;
        hold = Date.now() + wait;
        loadErr = t("msg.load_failed", { msg: x.message });
        msg(loadErr, true);
        // keep retrying on the capped backoff even after many failures. a
        // long outage used to stop automatic retries for good, leaving the
        // map blank until the user happened to pan or click retry.
        if (on) {
          clearTimeout(retryT);
          retryT = setTimeout(refresh, wait + 100);
        }
      })
      .finally(() => {
        act--;
        zsShow();
        // a retry that finally loads used to leave the load-failure message on
        // the status line forever. clear only that stale load message, and
        // only once nothing is loading, queued, backing off or waiting to
        // retry, so a failure from another cell is never hidden.
        if (
          ok &&
          !act &&
          !jq.length &&
          !retryT &&
          Date.now() >= hold &&
          loadErr &&
          $("st").textContent == loadErr
        ) {
          loadErr = "";
          msg("", true);
        }
        pump();
      });
  }
  zsShow();
}

function doRefresh() {
  clearTimeout(retryT);
  retryT = 0;
  jq.forEach((j) => done.delete(j.key));
  jq.length = 0;
  hashSync();
  // pruning throws the spatial index and every bbox away (BV++), so it is not
  // free. a dense view can hold more than the flat limits on its own, and then
  // the old condition pruned on every single refresh, rebuilding the index and
  // reloading the screen each time. keep the flat limits for the first prune
  // and afterwards only prune once the working set really has grown.
  if (
    dcount > 60 ||
    (nodes.size > 20000 && (!pruneN || nodes.size > pruneN * 1.35 + 2000)) ||
    (ways.size > 4000 && (!pruneW || ways.size > pruneW * 1.35 + 400))
  ) {
    pruneData();
    // never wipe the map out from under an in-progress line, shape, move or
    // drag. wipe() clears the object maps, so a draft that still points at
    // those ids would create ways referencing nodes that no longer exist.
    const busy =
      draft.length ||
      (typeof SHP != "undefined" && SHP.length) ||
      (typeof lasso != "undefined" && lasso) ||
      ptr.size ||
      drag ||
      moveObj;
    if (!pending() && nodes.size > 60000 && !busy) wipe();
  }
  const m = [];
  if (L.d) {
    if (V.z < 16) m.push(t("api.zoom_data"));
    else {
      const cl = cells(16, 20);
      if (!cl) m.push(t("api.zoom_more"));
      else cl.forEach(([x, y]) => enq(dataJob(16, x, y)));
    }
  }
  if (L.t) {
    const z = V.z >= 16 ? 16 : 14,
      cl = V.z >= 13 ? cells(z, 12) : null;
    if (!cl) m.push(t("api.zoom_traces"));
    else cl.forEach(([x, y]) => enq(trkJob(z, x, y)));
  }
  if (L.n && V.z >= 12) loadNotes();
  zsBase = m.join(", ");
  zsShow();
  if (typeof plRefresh == "function") plRefresh();
}

const pending = () => P.c + P.m + P.d > 0;

async function call(m, p, o = {}) {
  const h = {};
  if (o.auth && tok) h.Authorization = "Bearer " + tok;
  if (o.ct) h["Content-Type"] = o.ct;
  const ctl = o.timeout ? new AbortController() : null,
    to = ctl ? setTimeout(() => ctl.abort(), o.timeout) : 0;
  try {
    const r = await fetch(C.api + "/api/0.6" + p, {
      method: m,
      headers: h,
      body: o.body,
      signal: ctl ? ctl.signal : undefined,
    });
    if (!r.ok) {
      const t = await r.text();
      const e = new Error(r.status + " " + t.slice(0, 160));
      e.s = r.status;
      throw e;
    }
    // read the body here too when asked: a server that sends headers and then
    // stalls mid-body would still hold the load slot otherwise
    if (o.json) return await r.json();
    if (o.text) return await r.text();
    return r;
  } catch (e) {
    if (e.name == "AbortError") throw new Error(t("api.timed_out"));
    throw e;
  } finally {
    clearTimeout(to);
  }
}

function merge(j) {
  // a merge replaces objects with fresh ones, so whatever the renderer cached
  // about them is gone. flag the replaced ids so the spatial index follows
  // them: without this, re-loading an area strips every way of its bounds and
  // the frame throws (nothing at all gets drawn).
  const mark = (o) => {
    if (typeof giDirty == "function") giDirty(o);
  };
  for (const o of j.elements) {
    if (o.type == "node") {
      const n = nodes.get(o.id);
      if (n && n.st) continue;
      const nn = {
        id: o.id,
        lat: o.lat,
        lon: o.lon,
        x: X(o.lon),
        y: Y(o.lat),
        v: o.version,
        ...editMeta(o),
        t: o.tags || {},
        st: 0,
      };
      nodes.set(o.id, nn);
      mark(nn);
    } else if (o.type == "way") {
      const w = ways.get(o.id);
      if (w && w.st) continue;
      const nw = {
        id: o.id,
        v: o.version,
        ...editMeta(o),
        n: o.nodes,
        t: o.tags || {},
        st: 0,
      };
      ways.set(o.id, nw);
      mark(nw);
    } else if (o.type == "relation") {
      const r = rels.get(o.id);
      if (r && r.st) continue;
      rels.set(o.id, {
        id: o.id,
        v: o.version,
        ...editMeta(o),
        t: o.tags || {},
        m: o.members.map((m) => ({
          type: m.type,
          ref: m.ref,
          role: m.role || "",
        })),
        st: 0,
      });
      for (const m of o.members) rel.add(m.type[0] + m.ref);
    }
  }
  // a fresh relation can have had members removed elsewhere; the additive
  // rel set above would keep treating those members as relation members
  if (
    j.elements.some((o) => o.type == "relation") &&
    typeof rebuildRel == "function"
  )
    rebuildRel();
  RV++;
}

const bb = (z, x, y) => {
  const n = 1 << z;
  return [LON(x / n), LAT((y + 1) / n), LON((x + 1) / n), LAT(y / n)]
    .map((v) => v.toFixed(6))
    .join(",");
};

const dataJob = (z, x, y) => ({
  key: "d" + z + "/" + x + "/" + y,
  run: async () => {
    let j;
    try {
      j = await call("GET", "/map.json?bbox=" + bb(z, x, y), {
        timeout: LOAD_TIMEOUT,
        json: 1,
      });
    } catch (er) {
      if (er.s == 400 && z < 18) {
        for (let i = 0; i < 4; i++)
          enq(dataJob(z + 1, x * 2 + (i & 1), y * 2 + (i >> 1)));
        return;
      }
      throw er;
    }
    merge(j);
    dcount++;
    draw();
  },
});

const trkJob = (z, x, y) => ({
  key: "t" + z + "/" + x + "/" + y,
  run: async () => {
    const k = "t" + z + "/" + x + "/" + y,
      b = bb(z, x, y),
      a = [];
    let bx0 = 9,
      by0 = 9,
      bx1 = -9,
      by1 = -9;
    for (let p = 0; p < 2; p++) {
      const t = new DOMParser()
        .parseFromString(
          await call("GET", "/trackpoints?bbox=" + b + "&page=" + p, {
            timeout: LOAD_TIMEOUT,
            text: 1,
          }),
          "text/xml",
        )
        .getElementsByTagName("trkpt");
      for (let i = 0; i < t.length; i++) {
        const px = X(+t[i].getAttribute("lon")),
          py = Y(+t[i].getAttribute("lat"));
        a.push(px, py);
        if (px < bx0) bx0 = px;
        if (px > bx1) bx1 = px;
        if (py < by0) by0 = py;
        if (py > by1) by1 = py;
      }
      if (t.length < 5000) break;
    }
    const pts = Float64Array.from(a);
    // bounds let the renderer skip a whole trace that is off screen instead of
    // testing every one of its points against the viewport on every frame.
    pts.bb = [bx0, by0, bx1, by1];
    trk.set(k, pts);
    if (trk.size > 80) {
      const o = trk.keys().next().value;
      trk.delete(o);
      done.delete(o);
    }
    draw();
  },
});

function enq(j) {
  if (done.has(j.key)) return;
  done.add(j.key);
  jq.push(j);
  pump();
}

let retryT = 0,
  failCount = 0;

function cells(z, cap) {
  const n = 1 << z,
    S = SC();
  const x0 = Math.floor((V.x - CW / 2 / S) * n),
    x1 = Math.floor((V.x + CW / 2 / S) * n);
  const y0 = Math.max(0, Math.floor((V.y - CH / 2 / S) * n)),
    y1 = Math.min(n - 1, Math.floor((V.y + CH / 2 / S) * n));
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > cap) return null;
  const r = [],
    cx = V.x * n,
    cy = V.y * n;
  for (let x = x0; x <= x1; x++)
    if (x >= 0 && x < n) for (let y = y0; y <= y1; y++) r.push([x, y]);
  return r.sort(
    (a, b) =>
      (a[0] + 0.5 - cx) ** 2 +
      (a[1] + 0.5 - cy) ** 2 -
      ((b[0] + 0.5 - cx) ** 2 + (b[1] + 0.5 - cy) ** 2),
  );
}

function refresh() {
  clearTimeout(rt);
  rt = setTimeout(doRefresh, 250);
}

function hashSync() {
  const h =
      "#" +
      V.z.toFixed(2) +
      "/" +
      LAT(V.y).toFixed(5) +
      "/" +
      LON(V.x).toFixed(5),
    id =
      sel && (sel.t == "n" || sel.t == "w" || sel.t == "r") && sel.id > 0
        ? "&id=" + sel.t + sel.id
        : "";
  // keep history.state: mobile.js uses it for the back button. safari throws
  // after 100 replaceState calls in 30s, which used to abort doRefresh before
  // it queued any data: a stale url is better than a map that stops loading.
  try {
    history.replaceState(history.state, "", h + id);
  } catch (e) {}
  try {
    localStorage.setItem("v", h);
  } catch (e) {}
}
0;

const HR =
  /^#(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)(?:&id=([nwr])(\d+))?$/;

const HI = /^#id=([nwr])(\d+)$/;

function hashObj() {
  const a = location.hash.match(HR),
    b = location.hash.match(HI),
    m = a && a[4] ? [a[4], a[5], 0] : b ? [b[1], b[2], 1] : null;
  if (m)
    goObj(
      { n: "node", w: "way", r: "relation" }[m[0]],
      +m[1],
      el("div"),
      !!m[2],
    );
}

addEventListener("hashchange", () => {
  if (!READY) return;
  const m = location.hash.match(HR);
  if (m) jump(+m[2], +m[3], +m[1]);
  hashObj();
});

function wipe() {
  pruneN = pruneW = 0;
  nodes.clear();
  ways.clear();
  rel.clear();
  rels.clear();
  hist.length = 0;
  redoS.length = 0;
  DIFF.base.clear();
  MS.clear();
  hov = null;
  hk = "";
  if (typeof ch !== "undefined") ch = { t: 0, h: null };
  dcount = 0;
  BV++;
  RV++;
  for (const k of [...done]) if (k[0] == "d") done.delete(k);
  if (sel && sel.t != "o") sel = null;
  rsel();
}

function pruneData() {
  const S = SC(),
    vis = cells(16, 20),
    keepK = new Set(), // "d" keys of the cells that stay loaded
    keepN = new Set(),
    keepW = new Set(),
    keepR = new Set(),
    hw = Math.max(CW / S, 1 / 16384) * 1.5,
    hh = Math.max(CH / S, 1 / 16384) * 1.5;
  // the kept area always covers the viewport plus half a screen on each side,
  // but it is also widened to whole kept cells: leaving cells marked as loaded
  // while pruning part of their contents would leave holes that never refill.
  let kx0 = V.x - hw,
    kx1 = V.x + hw,
    ky0 = V.y - hh,
    ky1 = V.y + hh;
  if (vis && vis.length) {
    const n16 = 1 << 16;
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const [x, y] of vis) {
      keepK.add("d16/" + x + "/" + y);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    kx0 = Math.min(kx0, x0 / n16);
    kx1 = Math.max(kx1, (x1 + 1) / n16);
    ky0 = Math.min(ky0, y0 / n16);
    ky1 = Math.max(ky1, (y1 + 1) / n16);
  }
  const markRef = (k, id) => {
    if (k == "n") keepN.add(id);
    else if (k == "w") keepW.add(id);
    else if (k == "r") keepR.add(id);
  };
  if (sel && sel.t != "o") markRef(sel.t, sel.id);
  for (const k of MS) markRef(k[0], +k.slice(1));
  for (const p of draft) {
    if (p.n) keepN.add(p.n);
    if (p.w) keepW.add(p.w);
  }
  // a rect/circle in progress is not in draft yet, but it can be snapped to
  // existing nodes. pruning one of those away made finish() write a way that
  // referenced a deleted node.
  if (typeof SHP != "undefined")
    for (const p of SHP) {
      if (p.n) keepN.add(p.n);
      if (p.w) keepW.add(p.w);
    }
  if (draft.cont && draft.cont.w) keepW.add(draft.cont.w.id);
  for (const stack of [hist, redoS])
    for (const entry of stack)
      for (const [k, id, o] of entry) {
        markRef(k, id);
        if (o && o.n) o.n.forEach((ni) => keepN.add(ni));
        if (o && o.m) o.m.forEach((m) => markRef(m.type[0], m.ref));
      }
  rels.forEach((r) => {
    let keep = r.st != 0 || keepR.has(r.id);
    if (!keep)
      for (const m of r.m) {
        if (m.type == "node") {
          const n = nodes.get(m.ref);
          if (
            n &&
            (n.st || (n.x >= kx0 && n.x <= kx1 && n.y >= ky0 && n.y <= ky1))
          ) {
            keep = true;
            break;
          }
        } else if (m.type == "way") {
          const w = ways.get(m.ref);
          if (w && w.st != 3) {
            wbb(w);
            const b = w.b;
            if (
              w.st ||
              (b[2] >= kx0 && b[0] <= kx1 && b[3] >= ky0 && b[1] <= ky1)
            ) {
              keep = true;
              break;
            }
          }
        }
      }
    if (keep) {
      keepR.add(r.id);
      r.m.forEach((m) => markRef(m.type[0], m.ref));
    }
  });
  ways.forEach((w) => {
    wbb(w);
    const b = w.b;
    if (
      w.st != 0 ||
      keepW.has(w.id) ||
      (b[2] >= kx0 && b[0] <= kx1 && b[3] >= ky0 && b[1] <= ky1)
    ) {
      keepW.add(w.id);
      w.n.forEach((ni) => keepN.add(ni));
    }
  });
  nodes.forEach((n, id) => {
    if (
      n.st == 0 &&
      !keepN.has(id) &&
      (n.x < kx0 || n.x > kx1 || n.y < ky0 || n.y > ky1)
    ) {
      nodes.delete(id);
      DIFF.base.delete("n" + id);
    }
  });
  ways.forEach((w, id) => {
    if (!keepW.has(id)) {
      ways.delete(id);
      DIFF.base.delete("w" + id);
    }
  });
  rels.forEach((r, id) => {
    if (!keepR.has(id)) {
      rels.delete(id);
      DIFF.base.delete("r" + id);
    }
  });
  // cells whose contents are all still here keep their done marks, so the
  // refresh that follows the prune does not refetch the whole screen. clearing
  // every data cell made every prune reload the map under the user.
  for (const k of [...done])
    if (k[0] == "d" && !keepK.has(k)) done.delete(k);
  dcount = 0;
  pruneN = nodes.size;
  pruneW = ways.size;
  BV++;
  RV++;
  rebuildRel();
  hov = null;
  hk = "";
  if (typeof ch !== "undefined") ch = { t: 0, h: null };
}
