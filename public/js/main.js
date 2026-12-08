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

// main.js - actions, key bindings, startup

addEventListener("resize", size);

if (window.ResizeObserver) new ResizeObserver(size).observe(c);

// the map buttons grow with their labels, so measure them instead of guessing
// a fixed width for the pane's offset.
const rcEl = $("rc");
const fitPane = () =>
  document.documentElement.style.setProperty(
    "--rc-w",
    rcEl.getBoundingClientRect().width + "px",
  );
addEventListener("resize", fitPane);
if (window.ResizeObserver) new ResizeObserver(fitPane).observe(rcEl);
fitPane();

const acts = {
  mode: (a) => toolToggle(a),
  undo,
  redo,
  plus,
  install: pwaInstall,
  save: () => {
    if (!pending()) {
      msg(t("msg.no_changes"));
      return;
    }
    if (MOB() && pcur) pane("");
    view = "save";
    sheet(1);
    rsel();
  },
  zi: () => zoomAt(CW / 2, CH / 2, Math.round(V.z) + 1),
  zo: () => zoomAt(CW / 2, CH / 2, Math.round(V.z) - 1),
  gps: locate,
  pane: (a) => pane(a || ""),
  theme: () => {
    let s = null;
    try {
      s = localStorage.getItem("th");
      const sys = mq.matches ? "d" : "l",
        opp = sys == "d" ? "l" : "d";
      if (!s) localStorage.setItem("th", opp);
      else if (s == opp) localStorage.setItem("th", sys);
      else localStorage.removeItem("th");
      s = localStorage.getItem("th");
    } catch (e) {}
    theme();
    msg(
      t("msg.theme", {
        name: t(s ? (s == "d" ? "theme.dark" : "theme.light") : "theme.auto"),
      }),
      true,
    );
  },
  units: () => {
    UNITS = UNITS == "m" ? "i" : "m";
    try {
      localStorage.setItem("ut", UNITS);
    } catch (e) {}
    msg(
      t("msg.units", {
        name: t(UNITS == "m" ? "units.metric" : "units.imperial"),
      }),
      true,
    );
    draw();
    rsel();
  },
  link: () => copyText(location.href),
  login: () => {
    if (tok) logout();
    else login();
  },
  tags: () => {
    if (MOB() && pcur) pane("");
    sheet(1);
    rsel();
  },
  copy: copyTags,
  paste: pasteTags,
  del,
  more: () => {
    const it = ops();
    if (it.length) popup(it, 0, 0);
  },
  close: () => {
    if (view == "save") {
      view = "sel";
      rsel();
      if (MOB()) sheet(0);
      return;
    }
    if (pnote) {
      pnote = null;
      sheet(0);
      rsel();
      draw();
      return;
    }
    if (MOB()) {
      sheet(0);
      rsel();
    } else select(null);
  },
  reload: () => {
    if (pending()) {
      msg(t("msg.save_first"));
      return;
    }
    reset();
  },
  note: () => {
    pane("");
    setTool("note");
  },
  palette: () => palOpen(),
  measure: measToggle,
  mpt: mpToggle,
};

document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-a]");
  if (!b) return;
  const i = b.dataset.a.indexOf(":"),
    a = i < 0 ? b.dataset.a : b.dataset.a.slice(0, i),
    arg = i < 0 ? "" : b.dataset.a.slice(i + 1);
  if (acts[a]) acts[a](arg);
});

$("ld").onchange = (e) => {
  L.d = e.target.checked ? 1 : 0;
  draw();
  refresh();
};

$("ln").onchange = (e) => {
  L.n = e.target.checked ? 1 : 0;
  if (!L.n) {
    notes.clear();
    // a request that started before the layer was turned off must not put
    // its notes back when it finally answers
    nt++;
  }
  draw();
  refresh();
};

$("lt").onchange = (e) => {
  L.t = e.target.checked ? 1 : 0;
  draw();
  refresh();
};

$("br").oninput = (e) => {
  BR = e.target.value / 100;
  try {
    localStorage.setItem("brt", BR);
  } catch (x) {}
  draw();
};

$("co").onclick = (e) =>
  copyText(e.shiftKey ? location.href : $("co").textContent.trim());

$("mw").addEventListener(
  "pointerdown",
  (e) => {
    if (e.target !== c || !SW.on || SW.src == src) return;
    if (Math.abs(e.offsetX - SW.x * CW) > 10) return;
    e.stopImmediatePropagation();
    c.setPointerCapture(e.pointerId);
    SW.drag = e.pointerId;
  },
  true,
);

$("mw").addEventListener(
  "pointermove",
  (e) => {
    if (SW.drag < 0 || e.pointerId !== SW.drag) return;
    e.stopImmediatePropagation();
    SW.x = Math.max(0.02, Math.min(0.98, e.offsetX / CW));
    draw();
  },
  true,
);

// fix: this used to compare against SW.drag == 0 when idle. firefox's mouse
// has pointerId 0, so every mouseup was swallowed here and the map stayed
// "stuck" to the cursor. idle is -1 now and we compare strictly.
const swEnd = (e) => {
  if (SW.drag < 0 || e.pointerId !== SW.drag) return;
  e.stopImmediatePropagation();
  SW.drag = -1;
};

$("mw").addEventListener("pointerup", swEnd, true);

$("mw").addEventListener("pointercancel", swEnd, true);

c.addEventListener("lostpointercapture", swEnd);

addEventListener("blur", () => {
  SW.drag = -1;
});

document.addEventListener(
  "pointerdown",
  (e) => {
    if (!$("pk").hidden && !$("pk").contains(e.target)) $("pk").hidden = true;
  },
  true,
);

addEventListener("keydown", (e) => {
  modKey(e);
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const k = e.key.length == 1 ? e.key.toLowerCase() : e.key,
    ctl = e.ctrlKey || e.metaKey;
  if (k == "Tab" && !ctl && AUTO.g) {
    e.preventDefault();
    autoAccept();
    return;
  }
  if (ctl) {
    // ctrl chords are bindable (settings.js). a false return means the
    // action did not apply, so let the browser have the key as before.
    const a = kbMatch(e),
      f = a && KB_FN[a];
    if (f) {
      if (f(e) !== false) e.preventDefault();
    }
    return;
  }
  if (e.altKey && k.startsWith("Arrow")) {
    e.preventDefault();
    // nudge() stores imagery offsets in metres, not world units
    const st = e.shiftKey ? 2 : 0.5;
    nudge(
      k == "ArrowRight" ? st : k == "ArrowLeft" ? -st : 0,
      k == "ArrowUp" ? st : k == "ArrowDown" ? -st : 0,
    );
    return;
  }
  if (k == "Escape") {
    // Run. Escape. There is no happiness.
    // girl what are you doing ivy
    // uhhhhhhhhhhhhhh
    if (!$("pk").hidden) {
      $("pk").hidden = true;
      return;
    }
    if (MEAS.on) {
      if (MEAS.pts.length) measClear();
      else measOff();
      return;
    }
    if (moveObj) {
      moveObj = null;
      c.style.cursor = tool == "sel" ? "" : "crosshair";
      msg(t("edit.move_cancelled"));
      return;
    }
    if (AUTO.g) {
      autoDismiss();
      return;
    }
    if (SHP.length) {
      SHP = [];
      draw();
      return;
    }
    if (draft.length) {
      draft = [];
      draw();
    } else if (pcur) pane("");
    else if (tool != "sel") setTool("sel");
    else select(null);
  } else if (k == "Enter" && MEAS.on) {
    e.preventDefault();
    measDone();
  } else if (k == "Enter" && draft.length) {
    e.preventDefault();
    finish(tool == "area");
  } else if (k == " " && (tool == "way" || tool == "area") && mouse) {
    e.preventDefault();
    click(mouse.x, mouse.y, e.altKey, e.shiftKey);
  } else if (k == "Delete" || k == "Backspace") {
    if (draft.length || MS.size > 1 || sel) e.preventDefault();
    if (draft.length) {
      draft.pop();
      // keep the draft and its "continue this line" anchor in sync
      if (!draft.length) draft.cont = null;
      draw();
    } else if (MS.size > 1) delAll();
    else del();
  } else {
    // everything below is a bindable action. the defaults in settings.js are
    // the shortcuts this editor always had, so nothing changes until a key
    // is actually remapped.
    const a = kbMatch(e),
      f = a && KB_FN[a];
    if (f) {
      if (f(e) !== false) e.preventDefault();
      return;
    }
    if (k.startsWith("Arrow")) {
      e.preventDefault();
      const st = 120 / SC();
      V.x += k == "ArrowRight" ? st : k == "ArrowLeft" ? -st : 0;
      V.y += k == "ArrowDown" ? st : k == "ArrowUp" ? -st : 0;
      clampV();
      draw();
      refresh();
    }
  }
});

(async () => {
  await initI18n();

  const hm =
    location.hash.match(HR) || (localStorage.getItem("v") || "").match(HR);

  if (hm) {
    V.z = +hm[1];
    V.x = X(+hm[3]);
    V.y = Y(+hm[2]);
  } else if (C.ll) {
    V.z = 12;
    V.x = X(C.ll[1]);
    V.y = Y(C.ll[0]);
  }

  clampV();

  theme();

  showUser();

  bgInit();

  CRSUI.init();

  setTool("sel");

  loadDraft();

  size();

  changed();

  refresh();

  oauthReturn();

  hashObj();

  if (tok) whoami().then(mlStart, mlStart);

  READY = 1;

  pwaInit();

  applyI18n();
})();
