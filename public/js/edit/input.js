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

// input.js - pointer input: pan, pinch, drag, long press

const ptr = new Map();

let drag = null,
  pinch = null;

// ways whose bbox covers any of these nodes, via the spatial index. scanning
// every loaded way on each drag start froze big datasets.
function waysWithNodes(ids) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const i of ids) {
    const n = nodes.get(i);
    if (!n) continue;
    if (n.x < x0) x0 = n.x;
    if (n.x > x1) x1 = n.x;
    if (n.y < y0) y0 = n.y;
    if (n.y > y1) y1 = n.y;
  }
  return x0 > x1 ? [] : giQueryWays(x0, y0, x1, y1);
}

c.addEventListener("pointerdown", (e) => {
  if (!READY) return;
  $("pk").hidden = true;
  if (MOB() && pcur) pane("");
  TOUCH = e.pointerType != "mouse";
  if (e.button == 2) return;
  try {
    c.setPointerCapture(e.pointerId);
  } catch (x) {}
  ptr.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (ptr.size == 1) {
    drag = {
      x: e.offsetX,
      y: e.offsetY,
      t: Date.now(),
      mv: 0,
      node: null,
      alt: e.altKey,
      shift: e.shiftKey,
      pt: e.pointerType,
      lp: 0,
    };
    if (tool == "sel" && tok && !moveObj && !upBusy && !MEAS.on) {
      const h = hit(e.offsetX, e.offsetY, 0);
      if (h && h.k == "n") {
        const n = h.o,
          mine = sel && sel.t == "n" && sel.id == n.id;
        if (
          mine ||
          selNodes().has(n.id) ||
          (e.pointerType == "mouse" && has(n.t))
        )
          drag.node = n;
      }
    }
    if (moveObj && !upBusy) drag.move = 1;
    if (e.pointerType != "mouse" && !moveObj) {
      drag.lp = setTimeout(() => {
        if (drag && !drag.mv && !drag.node) {
          const d = drag;
          drag = null;
          lpick(d.x, d.y);
        }
      }, 550);
    }
  } else {
    if (drag) clearTimeout(drag.lp);
    drag = null;
    pinch = null;
  }
});

c.addEventListener("pointermove", (e) => {
  if (!READY) return;
  // self heal: a mouse move with no button down while we think one is down
  // means we missed the pointerup (lost capture, odd platform, devtools...).
  if (e.pointerType == "mouse" && e.buttons == 0 && ptr.size) {
    ptr.clear();
    pinch = null;
    endDrag(e, true);
  }
  if (e.pointerType == "mouse") {
    mouse = { x: e.offsetX, y: e.offsetY };
    const [u, v] = s2u(mouse.x, mouse.y);
    $("co").textContent = CRSUI.text(LAT(v), LON(u));
    if (!ptr.size) hover(e);
  }
  const p = ptr.get(e.pointerId);
  if (!p) return;
  const nx = e.offsetX,
    ny = e.offsetY;
  if (ptr.size == 2) {
    p.x = nx;
    p.y = ny;
    const [a, b] = [...ptr.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y),
      mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2;
    if (pinch && pinch.d > 0) {
      const S = SC();
      V.x -= (mx - pinch.mx) / S;
      V.y -= (my - pinch.my) / S;
      zoomAt(mx, my, V.z + Math.log2(d / pinch.d));
    }
    pinch = { d, mx, my };
    return;
  }
  if (!drag) return;
  drag.px = nx;
  drag.py = ny;
  // fingers jitter: a tap that wanders 6px is still a tap
  if (!drag.mv && Math.hypot(nx - drag.x, ny - drag.y) < (TOUCH ? 10 : 6))
    return;
  drag.mv = 1;
  clearTimeout(drag.lp);
  const dx = nx - p.x,
    dy = ny - p.y;
  p.x = nx;
  p.y = ny;
  const S = SC();
  if (drag.move) {
    if (!drag.sn) {
      const ids = moveIds();
      drag.ids = [...ids];
      snap(drag.ids.map((i) => ["n", i]));
      drag.sn = 1;
      drag.ws = waysWithNodes(ids).filter((w) => w.n.some((i) => ids.has(i)));
    }
    for (const i of drag.ids) {
      const n = nodes.get(i);
      if (!n) continue;
      n.x += dx / S;
      n.y += dy / S;
      setLL(n);
      touch(n);
      giTouchNode(n);
    }
    drag.ws.forEach((w) => {
      w.bv = -1;
      giTouchWay(w);
    });
    draw();
    return;
  }
  if (drag.node) {
    const n = drag.node;
    if (!drag.sn) {
      if (!(sel && sel.t == "n" && sel.id == n.id)) select("n", n.id);
      snap([["n", n.id]]);
      drag.sn = 1;
      drag.ws = waysWithNodes([n.id]).filter((w) => w.n.includes(n.id));
    }
    n.x += dx / S;
    n.y += dy / S;
    setPos(n, LAT(n.y), LON(n.x));
    touch(n);
    giTouchNode(n);
    drag.ws.forEach((w) => {
      w.bv = -1;
      giTouchWay(w);
    });
    draw();
    return;
  }
  V.x -= dx / S;
  V.y -= dy / S;
  clampV();
  draw();
  refresh();
});

c.addEventListener("pointerleave", (e) => {
  if (!READY) return;
  if (e.pointerType == "mouse") {
    mouse = null;
    hov = null;
    hk = "";
    // do not leave the measure rubber band hanging where the cursor left
    if (MEAS.on && !MEAS.done) MEAS.cur = null;
    draw();
  }
});

// finish whatever the primary pointer was doing. cancelled=true skips the click.
function endDrag(e, cancelled) {
  const d = drag;
  drag = null;
  if (!d) return;
  clearTimeout(d.lp);
  if (d.move) {
    moveObj = null;
    c.style.cursor = tool == "sel" ? "" : "crosshair";
    if (d.mv) {
      BV++;
      changed();
    } else msg(t("edit.move_cancelled"));
    return;
  }
  if (d.node && d.mv) {
    connectDrop(d.node, e.offsetX, e.offsetY);
    BV++;
    changed();
    return;
  }
  if (!cancelled && !d.mv && (d.pt == "mouse" || Date.now() - d.t < 600))
    click(d.x, d.y, d.alt, d.shift);
}

function pup(e) {
  if (!READY) return;
  // aww, so cute! a pup!
  const had = ptr.delete(e.pointerId);
  pinch = null;
  if (!had) return;
  if (ptr.size) {
    // one finger of a pinch lifted: let the other one keep panning
    if (!drag && ptr.size == 1) {
      const p = [...ptr.values()][0];
      drag = { x: p.x, y: p.y, t: 0, mv: 1, node: null, pt: "touch", lp: 0 };
    }
    return;
  }
  endDrag(e, e.type == "pointercancel");
}

c.addEventListener("pointerup", pup);

c.addEventListener("pointercancel", pup);

c.addEventListener("lostpointercapture", pup);

// alt-tab or a system dialog mid drag: forget everything
addEventListener("blur", () => {
  if (drag) clearTimeout(drag.lp);
  // the drag itself already moved nodes, it just never got its pointerup.
  // commit it here so the counters, diffs and the draft see the new positions
  if (drag && drag.mv && drag.sn) {
    BV++;
    changed();
  }
  drag = null;
  pinch = null;
  ptr.clear();
  // a blur can also land in the middle of "drag anywhere to move": without
  // this the editor stayed in move mode, so every later drag moved the
  // selection instead of panning until the page was reloaded.
  if (moveObj) {
    moveObj = null;
    c.style.cursor = tool == "sel" ? "" : "crosshair";
    msg(t("edit.move_cancelled"));
  }
});

c.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    if (!READY) return;
    const d = e.deltaMode == 1 ? e.deltaY * 16 : e.deltaY;
    zoomAt(e.offsetX, e.offsetY, V.z - d * 0.005);
  },
  { passive: false },
);

c.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (!READY || MOB()) return;
  const h = hit(e.offsetX, e.offsetY, 1);
  if (h) {
    if (h.k == "n") select("n", h.o.id);
    else if (h.k == "s") select("w", h.o.id, null, [h.x, h.y]);
    else select("o", h.o.id, h.o);
  }
  const it = ops();
  if (it.length) popup(it, e.offsetX, e.offsetY);
});
