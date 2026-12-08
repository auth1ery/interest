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

// revert.js - revert a single changed object without touching other edits

const RVC = ["b", "bv", "s", "ar", "rings", "rv", "_gq", "_poi"];

const rvClear = (o) => {
  for (const k of RVC) delete o[k];
};

function rvUse(k, id) {
  if (k == "n") {
    for (const w of ways.values())
      if (w.st != 3 && w.n.includes(id))
        return t("object.w") + " " + w.id;
    for (const r of rels.values())
      if (r.st != 3 && r.m.some((m) => m.type == "node" && m.ref == id))
        return t("object.r") + " " + r.id;
  } else if (k == "w") {
    for (const r of rels.values())
      if (r.st != 3 && r.m.some((m) => m.type == "way" && m.ref == id))
        return t("object.r") + " " + r.id;
  } else
    for (const r of rels.values())
      if (
        r.id != id &&
        r.st != 3 &&
        r.m.some((m) => m.type == "relation" && m.ref == id)
      )
        return t("object.r") + " " + r.id;
  return "";
}

function revertWhy(k, id) {
  const o = store(k).get(id);
  if (!o)
    return {
      ok: 0,
      why: t("revert.not_loaded", { kind: t("object." + k), id }),
    };
  if (o.st == 2) {
    const u = rvUse(k, id);
    return u ? { ok: 0, why: t("revert.used_by", { target: u }) } : { ok: 1, why: "" };
  }
  if (o.st != 1 && o.st != 3)
    return {
      ok: 0,
      why: t("revert.unchanged", { kind: t("object." + k), id }),
    };
  if (o.id < 0) return { ok: 0, why: t("revert.no_base") };
  const b = DIFF.base.get(k + id);
  if (b === false) return { ok: 0, why: t("revert.no_base") };
  if (o.st == 3 && !b) return { ok: 0, why: t("revert.original_loading") };
  if (o.st == 3 && k == "w")
    for (const ni of b.n) {
      const n = nodes.get(ni);
      if (!n) return { ok: 0, why: t("revert.node_not_loaded", { id: ni }) };
      if (n.st == 3 && (n.id < 0 || DIFF.base.get("n" + ni) === false))
        return { ok: 0, why: t("revert.node_unrestorable", { id: ni }) };
    }
  return { ok: 1, why: "" };
}

async function rvBase(k, o) {
  let b = DIFF.base.get(k + o.id);
  if (!b && o.id > 0) {
    try {
      await fetchBase(k, o);
    } catch (e) {
      DIFF.base.set(k + o.id, false);
    }
    b = DIFF.base.get(k + o.id);
  }
  return b && b !== false ? b : null;
}

function rvRestore(k, o, b) {
  o.t = Object.assign({}, b.t || {});
  if (b.v !== undefined) o.v = b.v;
  if (k == "n") {
    if (b.lat !== undefined && b.lon !== undefined) {
      if (typeof setPos == "function") setPos(o, b.lat, b.lon);
      else {
        o.lat = b.lat;
        o.lon = b.lon;
        o.x = X(b.lon);
        o.y = Y(b.lat);
      }
    }
  } else if (k == "w") o.n = (b.n || []).slice();
  else
    o.m = (b.m || []).map((m) => ({
      type: m.type,
      ref: m.ref,
      role: m.role || "",
    }));
  o.st = 0;
  rvClear(o);
}

function rvUsedBy(id) {
  for (const w of ways.values())
    if (w.st != 3 && w.n.includes(id)) return 1;
  for (const r of rels.values())
    if (r.st != 3 && r.m.some((m) => m.type == "node" && m.ref == id)) return 1;
  return 0;
}

function rvPrune(ids) {
  let gone = 0;
  for (const id of ids) {
    const n = nodes.get(id);
    if (!n || n.st != 2 || has(n.t) || rvUsedBy(id)) continue;
    rec("n", id);
    nodes.delete(id);
    DIFF.base.delete("n" + id);
    gone++;
  }
  return gone;
}

function revertDone() {
  if (sel && sel.t != "o" && !store(sel.t).get(sel.id)) sel = null;
  giReset();
  BV++;
  RV++;
  changed();
  saveDraft();
  refresh();
  draw();
  vnow();
}

let rvBusy = 0;

async function revert(k, id) {
  if (rvBusy || upBusy) return;
  rvBusy = 1;
  try {
    let chk = revertWhy(k, id);
    if (!chk.ok) {
      msg(chk.why);
      return;
    }
    const o = store(k).get(id),
      kind = t("object." + k),
      st = o.st,
      b = st == 2 ? null : await rvBase(k, o);
    if (st != 2 && !b) {
      msg(t("revert.load_failed", { kind, id }));
      return;
    }
    const restore = [],
      seen = new Set();
    if (st == 3 && k == "w")
      for (const ni of b.n) {
        if (seen.has(ni)) continue;
        seen.add(ni);
        const n = nodes.get(ni);
        if (!n || n.st != 3) continue;
        const nb = await rvBase("n", n);
        if (!nb) {
          msg(t("revert.restore_failed", { id: ni }));
          return;
        }
        restore.push([n, nb]);
      }
    chk = revertWhy(k, id);
    if (store(k).get(id) !== o || o.st != st || !chk.ok) {
      msg(t("revert.moved"));
      return;
    }
    for (const [n] of restore)
      if (nodes.get(n.id) !== n || n.st != 3) {
        msg(t("revert.moved"));
        return;
      }
    const cand = new Set();
    if (k == "w") {
      (o.n || []).forEach((i) => cand.add(i));
      if (b && b.n) b.n.forEach((i) => cand.add(i));
    } else if (k == "r") {
      for (const m of o.m) if (m.type == "node") cand.add(m.ref);
      if (b && b.m) for (const m of b.m) if (m.type == "node") cand.add(m.ref);
    }
    begin();
    rec(k, id);
    for (const [n] of restore) rec("n", n.id);
    if (st == 2) {
      store(k).delete(id);
      DIFF.base.delete(k + id);
    } else {
      rvRestore(k, o, b);
      for (const [n, nb] of restore) rvRestore("n", n, nb);
    }
    rvPrune(cand);
    revertDone();
    toast(t("revert.done", { kind, id }), 8000, {
      label: t("app.undo"),
      fn: undo,
    });
  } finally {
    rvBusy = 0;
  }
}
