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

// edit.js - hit testing, selection, undo/redo, placing, clicking, finishing, deleting

function sd(x, y, ax, ay, bx, by) {
  const dx = bx - ax,
    dy = by - ay,
    l = dx * dx + dy * dy;
  let t = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + t * dx,
    qy = ay + t * dy;
  return [(x - qx) ** 2 + (y - qy) ** 2, qx, qy];
}

function selNodes() {
  const s = new Set();
  if (sel && sel.t == "w") {
    const w = ways.get(sel.id);
    if (w) w.n.forEach((i) => s.add(i));
  }
  return s;
}

// what is under (x, y) in canvas pixels? nodes win over line segments.
// tn: include notes. ex: ignore this node id (and ways using it). all: show
// untagged nodes at any zoom. fingers get bigger radii than a mouse.
function hit(x, y, tn, ex, all) {
  const S = SC(),
    ox = CW / 2 - V.x * S,
    oy = CH / 2 - V.y * S,
    so = selNodes(),
    drw = tool == "way" || tool == "area" || tool == "node",
    rn = TOUCH ? 26 : 14,
    rw = TOUCH ? 20 : 12,
    mn = rn / S,
    u = V.x + (x - CW / 2) / S,
    v = V.y + (y - CH / 2) / S;
  let best = null,
    bd = rn * rn;
  if (tn)
    notes.forEach((n) => {
      if (!n.open && !L.c) return;
      if (n.x < u - mn || n.x > u + mn || n.y < v - mn || n.y > v + mn) return;
      const dx = n.x * S + ox - x,
        dy = n.y * S + oy - y,
        d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = { k: "o", o: n };
      }
    });
  if (best) return best;
  const sv = V.z >= 17.5 || drw || all;
  giQueryNodes(u - mn, v - mn, u + mn, v + mn).forEach((n) => {
    if (
      n.st == 3 ||
      n.id === ex ||
      n.x < u - mn ||
      n.x > u + mn ||
      n.y < v - mn ||
      n.y > v + mn ||
      !(sv || n.st || has(n.t) || so.has(n.id))
    )
      return;
    const dx = n.x * S + ox - x,
      dy = n.y * S + oy - y,
      d = dx * dx + dy * dy;
    if (d < bd) {
      bd = d;
      best = { k: "n", o: n };
    }
  });
  if (best) return best;
  bd = rw * rw;
  const m = (rw + 2) / S;
  giQueryWays(u - m, v - m, u + m, v + m).forEach((w) => {
    if (w.st == 3 || (ex !== undefined && w.n.includes(ex))) return;
    wbb(w);
    const b = w.b;
    if (u < b[0] - m || u > b[2] + m || v < b[1] - m || v > b[3] + m) return;
    for (let i = 0; i < w.n.length - 1; i++) {
      const a = nodes.get(w.n[i]),
        e = nodes.get(w.n[i + 1]);
      if (!a || !e) continue;
      const r = sd(
        x,
        y,
        a.x * S + ox,
        a.y * S + oy,
        e.x * S + ox,
        e.y * S + oy,
      );
      if (r[0] < bd) {
        bd = r[0];
        best = {
          k: "s",
          o: w,
          i,
          x: (r[1] - ox) / S,
          y: (r[2] - oy) / S,
        };
      }
    }
  });
  return best;
}

const selo = () => {
  if (!sel) return null;
  // relations are stored by id too. select("r", id) is how every caller that
  // finds a relation (member lists, search, find, the validator) selects one,
  // so reading only sel.o left those selections empty.
  const o =
    sel.t == "n"
      ? nodes.get(sel.id)
      : sel.t == "w"
        ? ways.get(sel.id)
        : sel.t == "r"
          ? rels.get(sel.id)
          : sel.o;
  return o && o.st != 3 ? o : null;
};

function select(t, id, o, at) {
  MS.clear();
  const p = sel && sel.t == "n" ? nodes.get(sel.id) : null;
  sel = t ? { t, id, o, at } : null;
  pnote = null;
  ppick = 0;
  view = "sel";
  if (MOB()) sheet(0);
  if (
    MOB() &&
    p &&
    p.st == 2 &&
    !has(p.t) &&
    p.mt != "point" &&
    !(t == "n" && id == p.id) &&
    !inWaysList(p.id).length &&
    // relation members are not disposable either: deleting the node here
    // would leave the relation pointing at a member that no longer exists
    !rel.has("n" + p.id)
  ) {
    nodes.delete(p.id);
    DIFF.base.delete("n" + p.id);
    const top = hist[hist.length - 1];
    if (
      top &&
      top.length === 1 &&
      top[0][0] === "n" &&
      top[0][1] === p.id &&
      top[0][2] === null
    )
      hist.pop();
    changed();
    hashSync();
    return;
  }
  rsel();
  draw();
  hashSync();
}

const need = () => {
  if (upBusy) {
    msg("upload in progress");
    return 0;
  }
  if (!tok) {
    msg("login to edit");
    // on a phone the status line is easy to miss: open the menu, it has login
    if (MOB() && pcur != "st") pane("st");
    return 0;
  }
  return 1;
};

function begin() {
  imgUsed.add(src);
  hist.push([]);
  redoS.length = 0;
  if (hist.length > 200) hist.shift();
}

function csXml(cm, sv) {
  const tags = {
    created_by: "interest " + C.ver,
    comment: cm,
    host: location.origin + "/",
    hashtags: "#interest",
  };
  const im = [...imgUsed]
    .map((k) => IMG[k])
    .filter(Boolean)
    .join(";");
  if (im) tags.imagery_used = im;
  if (sv) tags.source = sv;
  return (
    "<osm><changeset>" +
    Object.keys(tags)
      .map(
        (k) =>
          '<tag k="' + esc(k) + '" v="' + esc(tags[k].slice(0, 255)) + '"/>',
      )
      .join("") +
    "</changeset></osm>"
  );
}

async function resolveConflict(text) {
  const m = text.match(/\b(node|way|relation)\s+(\d+)/i);
  if (!m) return false;
  const type = m[1].toLowerCase(),
    id = +m[2],
    k = type[0],
    o = store(k).get(id);
  if (!o) return false;
  let j;
  try {
    j = await (
      await call("GET", "/" + type + "/" + id + ".json", {
        timeout: LOAD_TIMEOUT,
      })
    ).json();
  } catch (e) {
    return false;
  }
  const s = j.elements && j.elements[0];
  if (!s) return false;
  DIFF.base.delete(k + id);
  if (
    confirm(
      type +
        " " +
        id +
        " was changed on the server! ok keeps your version, cancel takes theirs",
    )
  ) {
    o.v = s.version;
    setMeta(o, s);
    return true;
  }
  store(k).delete(id);
  merge(j);
  hist.length = 0;
  redoS.length = 0;
  BV++;
  return true;
}

function rec(k, id) {
  const e = hist[hist.length - 1];
  if (!e) return;
  const s = e.s || (e.s = new Set(e.map((x) => x[0] + x[1]))),
    key = k + id;
  if (s.has(key)) return;
  s.add(key);
  baseOf(k, id);
  const o = store(k).get(id);
  e.push([k, id, o ? cp(o) : null]);
}

function cp(o) {
  // why does THIS have to be the function name
  const r = Object.assign({}, o);
  r.t = Object.assign({}, o.t);
  if (o.n) r.n = o.n.slice();
  if (o.m) r.m = o.m.map((x) => Object.assign({}, x));
  return r;
}

function swapState(a) {
  const r = a.map(([k, id]) => {
    const o = store(k).get(id);
    return [k, id, o ? cp(o) : null];
  });
  for (const [k, id, o] of a) {
    const m = store(k),
      cur = m.get(id);
    if (o) {
      // undo/redo can move a node back without recording its ways, so their
      // cached bounds need refreshing too
      if (k == "n" && cur && (cur.x !== o.x || cur.y !== o.y)) giDirtyWays();
      m.set(id, o);
      giDirty(o);
    } else m.delete(id);
  }
  return r;
}

function snap(list) {
  begin();
  list.forEach(([k, id]) => rec(k, id));
}

function touch(o) {
  if (!o.st) o.st = 1;
  stCheck(o);
  o.s = 0;
  o.ar = undefined;
  o._poi = undefined;
  giDirty(o);
}

function undo() {
  if (upBusy) {
    msg("upload in progress");
    return;
  }
  if (draft.length) {
    draft.pop();
    // an empty draft has nothing left to continue from: leaving cont set made
    // finish() skip the first point of the next line
    if (!draft.length) draft.cont = null;
    draw();
    rab();
    return;
  }
  const a = hist.pop();
  if (!a) {
    msg("nothing to undo");
    return;
  }
  redoS.push(swapState(a));
  BV++;
  changed();
}

function redo() {
  if (upBusy) {
    msg("upload in progress");
    return;
  }
  const a = redoS.pop();
  if (!a) {
    msg("nothing to redo");
    return;
  }
  hist.push(swapState(a));
  BV++;
  changed();
}

const mk = (u, v, id) => {
  const n = { id: id || nid--, v: 0, t: {}, st: 2 };
  return setPos(n, LAT(v), LON(u));
};

function place(u, v, h) {
  if (h && h.k == "n") return h.o;
  if (h && h.k == "s") {
    u = h.x;
    v = h.y;
  }
  const n = mk(u, v);
  rec("n", n.id);
  nodes.set(n.id, n);
  if (h && h.k == "s") {
    const w = h.o;
    rec("w", w.id);
    w.n.splice(h.i + 1, 0, n.id);
    touch(w);
    BV++;
  }
  return n;
}

function nearSeg(w, u, v) {
  let b = null,
    bd = 1e9;
  for (let i = 0; i < w.n.length - 1; i++) {
    const a = nodes.get(w.n[i]),
      e = nodes.get(w.n[i + 1]);
    if (!a || !e) continue;
    const r = sd(u, v, a.x, a.y, e.x, e.y);
    if (r[0] < bd) {
      bd = r[0];
      b = { k: "s", o: w, i, x: r[1], y: r[2] };
    }
  }
  return b;
}

function snapAt(x, y, alt, shift) {
  let close = false;
  if (draft.length >= 3 && !draft.cont && !alt) {
    const [fx, fy] = u2s(draft[0].x, draft[0].y);
    close = Math.hypot(fx - x, fy - y) < 12;
  }
  const lock = shift && draft.length,
    h = alt || lock || close ? null : hit(x, y, 0);
  let u, v;
  if (close) {
    u = draft[0].x;
    v = draft[0].y;
  } else if (h && h.k == "n") {
    u = h.o.x;
    v = h.o.y;
  } else if (h && h.k == "s") {
    u = h.x;
    v = h.y;
  } else {
    let sx = x,
      sy = y;
    if (lock) {
      const l = draft[draft.length - 1],
        [lx, ly] = u2s(l.x, l.y),
        q = Math.PI / 4,
        a = Math.round(Math.atan2(y - ly, x - lx) / q) * q,
        d = Math.hypot(x - lx, y - ly);
      sx = lx + Math.cos(a) * d;
      sy = ly + Math.sin(a) * d;
    }
    [u, v] = s2u(sx, sy);
  }
  return { h, u, v, close };
}

function draftLen(u, v) {
  let s = 0,
    a = null;
  for (const p of [...draft, { x: u, y: v }]) {
    const b = { lat: LAT(p.y), lon: LON(p.x) };
    if (a) s += mdist(a, b);
    a = b;
  }
  return fm(s);
}

function drawHit(h, S, ox, oy) {
  g.strokeStyle = g.fillStyle = ccol("hover", dm ? "#ff0" : "#d60");
  if (h.k == "n") {
    g.lineWidth = 2;
    g.strokeRect(h.o.x * S + ox - 8, h.o.y * S + oy - 8, 16, 16);
  } else if (h.k == "s") {
    g.lineWidth = lw(h.o) + 3;
    g.globalAlpha = 0.4;
    wpath(h.o, S, ox, oy);
    g.stroke();
    g.globalAlpha = 1;
    g.beginPath();
    g.arc(h.x * S + ox, h.y * S + oy, 5, 0, 7);
    g.fill();
  } else if (h.k == "o") {
    g.lineWidth = 2;
    g.strokeRect(h.o.x * S + ox - 9, h.o.y * S + oy - 9, 18, 18);
  }
}

function hover(e) {
  if (moveObj) return;
  // the measure tool needs the same pointer moves to draw its rubber band.
  // measMove() existed but nothing called it, so the preview never followed
  // the cursor.
  if (MEAS.on) {
    measMove(e);
    return;
  }
  const x = e.offsetX,
    y = e.offsetY;
  if (tool == "way" || tool == "area" || tool == "node") {
    const s = snapAt(x, y, e.altKey, e.shiftKey),
      k = s.close ? "c" : s.h ? s.h.k + s.h.o.id + (s.h.i ?? "") : "";
    hov = s;
    c.style.cursor = s.h || s.close ? "pointer" : "crosshair";
    if (draft.length)
      msg(
        tool +
          ": " +
          draft.length +
          " points, " +
          draftLen(s.u, s.v) +
          (s.close
            ? ", click to close"
            : s.h
              ? s.h.k == "n"
                ? ", snapping to node"
                : ", snapping to way"
              : "") +
          ", enter finishes",
        true,
      );
    if (draft.length || k != hk) {
      hk = k;
      draw();
    } else if (tool == "area" && typeof autoSync === "function") autoSync();
    return;
  }
  if (tool != "sel" || drag) return;
  const h = hit(x, y, 1),
    k = h ? h.k + h.o.id + (h.i ?? "") : "";
  c.style.cursor = h ? "pointer" : "";
  if (k != hk) {
    hk = k;
    hov = h ? { h } : null;
    draw();
  }
}

function zoomSel() {
  const o = selo();
  if (!o || sel.t == "o") return;
  if (sel.t == "n") {
    if (!Number.isFinite(o.lat) || !Number.isFinite(o.lon)) {
      msg("no position for this node");
      return;
    }
    jump(o.lat, o.lon, Math.max(V.z, 19));
    return;
  }
  if (sel.t == "w") {
    wbb(o);
    fit(o.b[0], o.b[1], o.b[2], o.b[3]);
    return;
  }
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9;
  const add = (n) => {
    if (!n) return;
    x0 = Math.min(x0, n.x);
    x1 = Math.max(x1, n.x);
    y0 = Math.min(y0, n.y);
    y1 = Math.max(y1, n.y);
  };
  for (const m of o.m) {
    if (m.type == "node") add(nodes.get(m.ref));
    else if (m.type == "way") {
      const w = ways.get(m.ref);
      if (w) w.n.forEach((i) => add(nodes.get(i)));
    }
  }
  if (x1 < x0) {
    msg("no members loaded, use load all");
    return;
  }
  fit(x0, y0, x1, y1);
}

const modKey = (e) => {
  if (READY && (e.key == "Shift" || e.key == "Alt") && mouse && !ptr.size)
    hover({
      offsetX: mouse.x,
      offsetY: mouse.y,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
    });
};

addEventListener("keyup", modKey);

function click(x, y, alt, shift) {
  if (measClick(x, y, alt)) return;
  if (shapeClick(x, y, alt)) return;
  if (tool == "sel") {
    const h = hit(x, y, 1),
      now = Date.now();
    if (
      !h &&
      lastClick &&
      now - lastClick.t < 350 &&
      Math.hypot(lastClick.x - x, lastClick.y - y) < 10
    ) {
      lastClick = null;
      zoomAt(x, y, V.z + 1);
      return;
    }
    lastClick = h ? null : { t: now, x, y };
    if (!h) select(null);
    else if (h.k == "n") select("n", h.o.id);
    else if (h.k == "s") select("w", h.o.id, null, [h.x, h.y]);
    else select("o", h.o.id, h.o);
    return;
  }
  if (tool == "note") {
    const [u, v] = s2u(x, y);
    sel = null;
    pnote = { x: u, y: v };
    view = "sel";
    sheet(1);
    rsel();
    draw();
    return;
  }
  if (!need()) return;
  const s = snapAt(x, y, alt, shift),
    h = s.h;
  if (tool == "node") {
    if (h && h.k == "n") {
      select("n", h.o.id);
      return;
    }
    begin();
    const n = place(s.u, s.v, h);
    changed();
    select("n", n.id);
    openPick();
    return;
  }
  const now = Date.now();
  if (
    draft.length &&
    lastClick &&
    now - lastClick.t < 350 &&
    Math.hypot(lastClick.x - x, lastClick.y - y) < 10
  ) {
    lastClick = null;
    finish(tool == "area");
    return;
  }
  lastClick = { t: now, x, y };
  if (s.close) {
    finish(true);
    return;
  }
  let p;
  if (h && h.k == "n") p = { n: h.o.id, x: h.o.x, y: h.o.y };
  else if (h && h.k == "s") p = { x: h.x, y: h.y, w: h.o.id };
  else p = { x: s.u, y: s.v };
  const last = draft[draft.length - 1];
  if (last && p.n && last.n == p.n) return;
  draft.push(p);
  draw();
  rab();
  msg(tool + ": " + draft.length + " points, enter or double-click finishes");
}

function finish(closed) {
  const cont = draft.cont,
    pts = cont ? draft.slice(1) : draft;
  if (cont ? !pts.length : draft.length < (closed ? 3 : 2)) {
    msg(closed ? "an area needs 3+ points!" : "a line needs 2+ points!");
    return;
  }
  if (!need()) return;
  // the way being continued can be gone (another tab, a reloaded draft, the
  // validator jumping away). fail before anything is created or snapped.
  if (cont && !ways.get(cont.w.id)) {
    draft = [];
    hov = null;
    hk = "";
    draw();
    msg("the line you were continuing is gone");
    return;
  }
  // a draft can outlive a node it was snapped to (an old draft, a reload, a
  // prune). keep the way valid by placing a fresh node at the same spot
  // instead of writing a reference to an object that is no longer there.
  const alive = (p) => {
      const n = p.n && nodes.get(p.n);
      return !!n && n.st != 3;
    },
    ids = pts.map((p) => (alive(p) ? p.n : nid--)),
    wid = cont ? cont.w.id : nid--,
    sl = [["w", wid]];
  pts.forEach((p, i) => {
    if (!alive(p)) sl.push(["n", ids[i]]);
    if (p.w) sl.push(["w", p.w]);
  });
  snap(sl);
  pts.forEach((p, i) => {
    if (alive(p)) return;
    const n = mk(p.x, p.y, ids[i]);
    nodes.set(n.id, n);
    if (p.w) {
      const w = ways.get(p.w),
        sg = w && nearSeg(w, p.x, p.y);
      if (sg) {
        w.n.splice(sg.i + 1, 0, n.id);
        touch(w);
      }
    }
  });
  if (cont) {
    const w = ways.get(wid);
    w.n = cont.start ? [...ids.slice().reverse(), ...w.n] : [...w.n, ...ids];
    touch(w);
  } else
    ways.set(wid, {
      id: wid,
      v: 0,
      n: closed ? [...ids, ids[0]] : ids,
      t: {},
      st: 2,
    });
  draft = [];
  hov = null;
  hk = "";
  BV++;
  changed();
  select("w", wid);
  // on a phone the + menu is the way into drawing: go back to selecting so
  // the next map tap does not start another way by accident
  if (MOB()) setTool("sel");
  if (!has(ways.get(wid).t)) openPick();
}

function rmRel(r) {
  if (r.id < 0) rels.delete(r.id);
  else r.st = 3;
}

function dropFromRels(T, id) {
  rels.forEach((r) => {
    if (r.st == 3 || !r.m.some((m) => m.type == T && m.ref == id)) return;
    r.m = r.m.filter((m) => !(m.type == T && m.ref == id));
    if (r.m.length) touch(r);
    else rmRel(r);
  });
}

function rmN(n) {
  dropFromRels("node", n.id);
  if (n.id < 0) nodes.delete(n.id);
  else n.st = 3;
}

function rmWay(w, protect) {
  const ids = [...new Set(w.n)];
  dropFromRels("way", w.id);
  if (w.id < 0) ways.delete(w.id);
  else w.st = 3;
  for (const i of ids) {
    if (protect && protect.has(i)) continue;
    const n = nodes.get(i);
    if (!n || n.st == 3 || has(n.t) || rel.has("n" + i)) continue;
    let used = 0;
    for (const x of giQueryWays(n.x, n.y, n.x, n.y))
      if (x !== w && x.st != 3 && x.n.includes(i)) {
        used = 1;
        break;
      }
    if (!used) rmN(n);
  }
}

function rmNode(n) {
  for (const w of giQueryWays(n.x, n.y, n.x, n.y)) {
    if (w.st == 3 || !w.n.includes(n.id)) continue;
    w.n = w.n.filter((i) => i != n.id);
    touch(w);
    if (new Set(w.n).size < 2) rmWay(w);
  }
  rmN(n);
}

function del() {
  if (!need()) return;
  const o = selo();
  if (!o || sel.t == "o") return;
  if (sel.t == "r") {
    snap([["r", o.id]]);
    rmRel(o);
    BV++;
    select(null);
    changed();
    return;
  }
  const sl = [],
    keys = new Set();
  if (sel.t == "n") {
    keys.add("node" + o.id);
    sl.push(["n", o.id]);
    for (const w of giQueryWays(o.x, o.y, o.x, o.y))
      if (w.st != 3 && w.n.includes(o.id)) {
        keys.add("way" + w.id);
        sl.push(["w", w.id]);
        w.n.forEach((i) => sl.push(["n", i]));
      }
  } else {
    keys.add("way" + o.id);
    sl.push(["w", o.id]);
    o.n.forEach((i) => sl.push(["n", i]));
  }
  rels.forEach((r) => {
    if (r.st != 3 && r.m.some((m) => keys.has(m.type + m.ref)))
      sl.push(["r", r.id]);
  });
  snap(sl);
  if (sel.t == "n") rmNode(o);
  else rmWay(o);
  BV++;
  select(null);
  changed();
}
