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

// mobile.js - the whole mobile system because mobile users exist (unfortunately)

const MQ = matchMedia("(pointer:coarse),(max-width:700px)");

const MOB = () => MQ.matches;

// true when the last pointer to touch the canvas was a finger or pen.
// fingers are fat, so hit testing uses bigger radii (see hit() in edit.js)
let TOUCH = false;

const buzz = (ms = 12) => {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {}
};

// ---- toast ------------------------------------------------------------

let toastT = 0;

// toast("saved"), toast("update ready", 0, { label: "reload", fn })
// ms = 0 keeps it up until replaced or dismissed
function toast(s, ms = 2800, act) {
  const t = $("toast");
  if (!t) return;
  clearTimeout(toastT);
  t.textContent = s;
  t.classList.toggle("act", !!act);
  if (act)
    t.append(
      " ",
      el("button", {
        textContent: act.label,
        onclick: () => {
          t.hidden = true;
          act.fn();
        },
      }),
    );
  t.hidden = false;
  if (ms) toastT = setTimeout(() => (t.hidden = true), ms);
}

// ---- back button ------------------------------------------------------
// android back / swipe back should close the sheet or pane, not leave the app.
// we push one dummy history entry while anything is open.

let uiEntry = false,
  uiSkip = 0;

function uiPush() {
  if (!MOB() || uiEntry) return;
  history.pushState({ ui: 1 }, "", location.href);
  uiEntry = true;
}

function uiPop() {
  if (!uiEntry) return;
  uiEntry = false;
  uiSkip++;
  history.back();
}

addEventListener("popstate", () => {
  if (!READY) return;
  if (uiSkip) {
    uiSkip--;
    return;
  }
  if (!uiEntry) return;
  uiEntry = false;
  closeOverlays();
});

// close the popup, the pane and the sheet. used by the back button
function closeOverlays() {
  $("pk").hidden = true;
  if (pcur) pane("");
  if (sheetOn) {
    if (view == "save") view = "sel";
    pnote = null;
    sheet(0);
    rsel();
    draw();
  }
}

// ---- keeping the selection visible -----------------------------------

// pan the map if the selection is outside the (now smaller) visible map
function ensureVisible() {
  if (!MOB() || !sel) return;
  const o = selo();
  if (!o) return;
  let u, v;
  if (sel.t == "n" || sel.t == "o") {
    if (!Number.isFinite(o.x) || !Number.isFinite(o.y)) return;
    u = o.x;
    v = o.y;
  } else if (sel.t == "w") {
    if (sel.at) [u, v] = sel.at;
    else {
      wbb(o);
      u = (o.b[0] + o.b[2]) / 2;
      v = (o.b[1] + o.b[3]) / 2;
    }
  } else return;
  const [x, y] = u2s(u, v),
    m = 36;
  if (x > m && x < CW - m && y > m && y < CH - m) return;
  const S = SC();
  V.x += (x - CW / 2) / S;
  V.y += (y - CH / 2) / S;
  clampV();
  draw();
  refresh();
}

// ---- + button (crosshair) --------------------------------------------

// the type chosen in the + menu sticks to the object it was drawn with, so
// the preset picker does not have to guess point/line/area from the shape.
// (line and area now draw their real shape, so they mostly rely on geometry.)
function setMT(o, mode) {
  if (!o) return;
  if (mode == "auto") delete o.mt;
  else o.mt = mode;
}

// the + mode a node was drawn with. remembered on the node so tapping + again
// keeps drawing the same kind of thing instead of asking the menu every time.
function setPM(n, mode) {
  if (n) n.pm = mode;
}

// tapping + asks what is being mapped instead of guessing from the selection
function plusMenu() {
  if (!need()) return;
  if (!MOB()) {
    plus("auto");
    return;
  }
  popup([
    [t("ms.plus_auto"), () => plus("auto")],
    [t("ms.plus_point"), () => plus("point")],
    [t("ms.plus_line"), () => plus("line")],
    [t("ms.plus_area"), () => plus("area")],
  ]);
}

// a line or area cannot be dropped as a single node the way a point can, so
// these start the real drawing tools at the crosshair. the first point is
// taken from the selection (a node or the end of a way) or placed here; the
// rest are tapped on the map, and the action bar finishes the shape.
function startShape(mode) {
  const o = selo(),
    node = sel && sel.t == "n" && o ? o : null,
    end = node && mode == "line" ? endWay(node) : null,
    s = snapAt(CW / 2, CH / 2, false, false);
  setTool(mode == "area" ? "area" : "way");
  let p;
  // setTool drops the selection, which can also discard an untagged new
  // node. only start from it when it survived.
  if (node && nodes.get(node.id)) p = { n: node.id, x: node.x, y: node.y };
  else if (s.h && s.h.k == "n" && nodes.get(s.h.o.id))
    p = { n: s.h.o.id, x: s.h.o.x, y: s.h.o.y };
  else if (s.h && s.h.k == "s") p = { x: s.h.x, y: s.h.y, w: s.h.o.id };
  else p = { x: s.u, y: s.v };
  draft = [p];
  // continuing an existing line grows that way in place, like "continue"
  if (end && ways.get(end.w.id)) draft.cont = end;
  draw();
  rab();
  toast(t(mode == "area" ? "ms.hint_area" : "ms.hint_line"));
}

function plus(mode) {
  if (!mode) {
    // while a line or area is being drawn, + adds the next point at the
    // crosshair. lastClick is cleared so two quick taps cannot double-finish.
    if (draft.length && (tool == "way" || tool == "area")) {
      const s = snapAt(CW / 2, CH / 2, false, false),
        last = draft[draft.length - 1],
        px = s.h && s.h.k == "n" ? s.h.o.x : s.h && s.h.k == "s" ? s.h.x : s.u,
        py = s.h && s.h.k == "n" ? s.h.o.y : s.h && s.h.k == "s" ? s.h.y : s.v;
      // the crosshair has not moved (or is on the same node): do not stack
      // two identical points on top of each other
      if (s.close) {
        finish(true);
        return;
      }
      if (last && Math.hypot(last.x - px, last.y - py) * SC() < 3) {
        msg(t("ms.pan_hint"));
        return;
      }
      lastClick = null;
      click(CW / 2, CH / 2, false, false);
      lastClick = null;
      return;
    }
    // still on a node drawn with +: keep drawing instead of asking again
    const p = sel && sel.t == "n" ? selo() : null;
    if (p && p.pm) {
      plus(p.pm);
      return;
    }
    plusMenu();
    return;
  }
  if (!need()) return;
  const [u, v] = s2u(CW / 2, CH / 2),
    o = selo();

  // line and area draw actual ways. dropping a bare node here made every
  // menu choice look exactly like auto.
  if (mode == "line" || mode == "area") {
    startShape(mode);
    return;
  }

  // a point is a point: do not extend a line or insert a node into one
  if (mode == "point") {
    const p = hit(CW / 2, CH / 2, 0, undefined, 1);
    if (p && p.k == "n") {
      select("n", p.o.id);
      setMT(p.o, "point");
      setPM(p.o, "point");
      buzz();
      return;
    }
    begin();
    const n = place(u, v, null);
    setMT(n, "point");
    setPM(n, "point");
    changed();
    select("n", n.id);
    buzz();
    return;
  }

  if (sel && sel.t == "w" && o && sel.at) {
    begin();
    const n = place(sel.at[0], sel.at[1], nearSeg(o, sel.at[0], sel.at[1]));
    setPM(n, mode);
    changed();
    select("n", n.id);
    buzz();
    return;
  }
  const on = sel && sel.t == "n" && o;
  const h = hit(CW / 2, CH / 2, 0, on ? o.id : undefined, 1);
  // the crosshair is on another node: select it. place() would just hand that
  // node back, leaving an empty way edit (or an empty undo step) behind
  if (h && h.k == "n") {
    select("n", h.o.id);
    setPM(h.o, mode);
    return;
  }
  if (on) {
    const e = endWay(o),
      used = inWaysList(o.id).length;
    if (e || !used) {
      begin();
      const n = place(u, v, h);
      if (e) {
        rec("w", e.w.id);
        if (e.start) e.w.n.unshift(n.id);
        else e.w.n.push(n.id);
        touch(e.w);
      } else {
        const wid = nid--;
        rec("w", wid);
        ways.set(wid, { id: wid, v: 0, n: [o.id, n.id], t: {}, st: 2 });
      }
      setPM(n, mode);
      BV++;
      changed();
      select("n", n.id);
      buzz();
      return;
    }
  }
  begin();
  const n = place(u, v, h);
  setPM(n, mode);
  changed();
  select("n", n.id);
  buzz();
}

// what the crosshair would snap to, for the indicator drawn in over()
let ch = { t: 0, h: null },
  cht = 0,
  chk = "";

function crossHit() {
  if (!tok || (sel && sel.t == "w" && sel.at)) return null;
  const now = Date.now();
  if (now - ch.t > 100) {
    ch = {
      t: now,
      h: hit(CW / 2, CH / 2, 0, sel && sel.t == "n" ? sel.id : undefined, 1),
    };
    const k = ch.h ? ch.h.k + (ch.h.o ? ch.h.o.id : "") : "";
    if (k && k != chk) buzz(6);
    chk = k;
  } else {
    clearTimeout(cht);
    cht = setTimeout(draw, 120);
  }
  return ch.h;
}

// ---- sheet and action bar --------------------------------------------

let sheetOn = false;

function sheet(v) {
  sheetOn = !!v;
  $("sb").className = v ? "open" : "";
  if (v) uiPush();
  else if (!pcur) uiPop();
  rab();
  if (v) {
    $("sb").scrollTop = 0;
    setTimeout(ensureVisible, 80);
  }
}

// the strip under the map: what is selected, and the usual buttons
function rab() {
  const d = $("ab"),
    o = sel ? selo() : null;
  // while a line or area is being drawn the bar is how it gets finished
  if (draft.length && (tool == "way" || tool == "area")) {
    d.hidden = !!sheetOn;
    if (d.hidden) return;
    d.textContent = "";
    const area = tool == "area",
      min = draft.cont ? 1 : 0;
    d.append(
      el("div", {
        className: "abt",
        textContent: t(area ? "ms.draft_area" : "ms.draft_line", {
          n: draft.length,
        }),
      }),
      el("button", {
        textContent: t("app.finish"),
        onclick: () => finish(area),
      }),
      el("button", {
        textContent: t("app.undo_point"),
        disabled: draft.length <= min,
        onclick: () => {
          draft.pop();
          // nothing left to draw: leave the drawing tool instead of sitting
          // on an empty draft
          if (!draft.length) setTool("sel");
          else {
            draw();
            rab();
          }
        },
      }),
      el("button", {
        textContent: t("app.cancel"),
        onclick: () => setTool("sel"),
      }),
    );
    return;
  }
  d.hidden = !o || sheetOn;
  if (d.hidden) return;
  d.textContent = "";
  if (sel.t == "o") {
    d.append(
      el("div", {
        className: "abt",
        textContent: t("note.name", { id: sel.id }),
      }),
      el("button", {
        textContent: t("app.open"),
        onclick: () => {
          sheet(1);
          rsel();
        },
      }),
    );
    return;
  }
  const kn = sel.t == "n" ? "node" : sel.t == "w" ? "way" : "relation";
  d.append(
    el(
      "div",
      { className: "abt" },
      title(o, kn) + (sel.t == "w" ? " (" + meas(o) + ")" : ""),
      histLine(o),
    ),
    el("button", {
      id: "abt",
      textContent: t("app.tags"),
      onclick: () => acts.tags(),
    }),
    el("button", { textContent: t("app.copy"), onclick: () => acts.copy() }),
    el("button", {
      textContent: t("app.paste"),
      onclick: () => acts.paste(),
      disabled: !clip,
    }),
    el("button", { textContent: t("app.delete"), onclick: () => acts.del() }),
    el("button", { textContent: t("app.more"), onclick: () => acts.more() }),
  );
}

// ---- long press -------------------------------------------------------

// list everything under the finger. fingers are fat, just like your mother (jk): wider radii than hit()
function lpick(x, y) {
  buzz(20);
  const S = SC(),
    ox = CW / 2 - V.x * S,
    oy = CH / 2 - V.y * S,
    it = [],
    sv = V.z >= 17.5,
    so = selNodes(),
    rn = (TOUCH ? 28 : 20) ** 2,
    rw = (TOUCH ? 22 : 14) ** 2,
    // the same search box hit() uses, so a long press on a big dataset does
    // not walk every loaded node and way
    mn = 30 / S,
    u = V.x + (x - CW / 2) / S,
    v = V.y + (y - CH / 2) / S;
  notes.forEach((n) => {
    if (!n.open && !L.c) return;
    const dx = n.x * S + ox - x,
      dy = n.y * S + oy - y;
    if (dx * dx + dy * dy < rn)
      it.push([t("note.name", { id: n.id }), () => select("o", n.id, n)]);
  });
  giQueryNodes(u - mn, v - mn, u + mn, v + mn).forEach((n) => {
    if (n.st == 3 || !(sv || n.st || has(n.t) || so.has(n.id))) return;
    const dx = n.x * S + ox - x,
      dy = n.y * S + oy - y;
    if (dx * dx + dy * dy < rn)
      it.push([title(n, "node"), () => select("n", n.id)]);
  });
  giQueryWays(u - mn, v - mn, u + mn, v + mn).forEach((w) => {
    if (w.st == 3) return;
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
      if (r[0] < rw) {
        it.push([
          title(w, "way"),
          () => select("w", w.id, null, [(r[1] - ox) / S, (r[2] - oy) / S]),
        ]);
        break;
      }
    }
  });
  if (!it.length) {
    msg(t("imagery.nothing_here"));
    return;
  }
  popup(it.slice(0, 8), x, y);
}

// ---- misc phone things ------------------------------------------------

// crossing the breakpoint (rotating a tablet, resizing a window): relayout
MQ.onchange = () => {
  if (!READY) return;
  size();
  rsel();
};

// ios does not resize the page for the keyboard: bring the field into view
document.addEventListener("focusin", (e) => {
  if (!MOB() || !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  setTimeout(() => {
    try {
      e.target.scrollIntoView({ block: "center", behavior: "smooth" });
    } catch (x) {}
  }, 300);
});
