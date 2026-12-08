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

// tutorial.js - a guided walkthrough that edits real objects, then puts them back

const TUT = {
  on: 0,
  ch: 0,
  i: 0,
  mem: {},
  done: new Set(),
  orig: null,
  saved: null,
  timer: 0,
  hintT: 0,
  box: null,
  panel: null,
  veil: [],
  menu: null,
  marks: {},
  at: 0,
  starting: 0,
  cancel: 0,
};

const TUTKEY = "tut:done",
  TUTDONE = 8000;

let tutMoveAt = null;

// compare live nodes with the positions stored before a move: two metres
// counts as moved, and an exact match means undo put them back.
const tutMoved = (ids, at) =>
  !!at &&
  ids.some((i) => {
    const n = nodes.get(i),
      p = at[i];
    return n && p && Math.hypot((n.x - p[0]) * SC(), (n.y - p[1]) * SC()) > 2;
  });

const tutRestored = (ids, at) =>
  !!at &&
  ids.every((i) => {
    const n = nodes.get(i),
      p = at[i];
    return n && p && n.x == p[0] && n.y == p[1];
  });

const tte = (w, f) => [...w.values()].filter(f);

// the walkthrough removes real objects and puts them back on quit. these
// count what is marked deleted right now, so a step can tell delete from undo.
const tutGoneW = () => tte(ways, (w) => w.st == 3).length;

const tutSel = (t, id) => !!(sel && sel.t == t && sel.id == id);

// steps that only make sense on a phone or only on a desktop are skipped
// instead of stalling on a target that is not on screen
const tutVis = (st) => !st.only || (st.only == "m" ? MOB() : !MOB());

const tutDoneLoad = () => {
  try {
    const r = JSON.parse(localStorage.getItem(TUTKEY) || "[]");
    if (Array.isArray(r))
      TUT.done = new Set(r.filter((x) => typeof x == "string"));
  } catch (e) {}
};

const tutDoneSave = () => {
  try {
    localStorage.setItem(TUTKEY, JSON.stringify([...TUT.done]));
  } catch (e) {}
};

const TUTCH = [
  {
    id: "welcome",
    n: "tut.ch_welcome",
    s: [
      {
        id: "hello",
        t: {
          d: "tut.welcome_hello",
        },
        target: { id: "mw" },
        manual: 1,
        hint: "tut.hint_press_next",
      },
      {
        id: "layout",
        t: {
          d: "tut.welcome_layout",
          m: "tut.welcome_layout_m",
        },
        target: { id: "sb" },
        manual: 1,
        hint: "tut.hint_card_never_covers",
      },
      {
        id: "escape",
        t: {
          d: "tut.welcome_escape",
        },
        manual: 1,
      },
    ],
  },
  {
    id: "navigation",
    n: "tut.ch_navigation",
    s: [
      {
        id: "pan",
        t: {
          d: "tut.navigation_pan",
          m: "tut.navigation_pan_m",
        },
        target: { id: "mw" },
        enter: () => ({ x: V.x, y: V.y }),
        done: (m) => Math.hypot((V.x - m.x) * SC(), (V.y - m.y) * SC()) > 30,
        hint: "tut.hint_drag_anywhere",
      },
      {
        id: "in",
        t: {
          d: "tut.navigation_in",
          m: "tut.navigation_in_m",
        },
        target: { sel: "[data-a=zi]" },
        enter: () => ({ z: V.z }),
        done: (m) => V.z > m.z + 0.4,
        hint: "tut.hint_zoom_buttons",
      },
      {
        id: "out",
        t: {
          d: "tut.navigation_out",
          m: "tut.navigation_out_m",
        },
        target: { sel: "[data-a=zo]" },
        enter: () => ({ z: V.z }),
        done: (m) => V.z < m.z - 0.4,
        hint: "tut.hint_one_notch",
      },
      {
        id: "select",
        t: {
          d: "tut.navigation_select",
          m: "tut.navigation_select_m",
        },
        target: { mp: "road" },
        enter: () => {
          // come back over the park every time, however far the pan went:
          // the marks and the street must be on screen to be clickable
          jump(TUTAT.lat, TUTAT.lon, 19);
          tutPlace();
          return {};
        },
        done: () => tutSel("w", TUTID.road),
        hint: "tut.hint_click_street_on",
      },
      {
        id: "read",
        only: "d",
        t: {
          d: "tut.navigation_read",
          m: "tut.navigation_read_m",
        },
        target: { id: "sb" },
        targetM: { id: "ab" },
        done: () => !sel,
        hint: "tut.hint_changed_panel",
      },
      {
        id: "tags",
        only: "m",
        t: {
          m: "tut.navigation_tags_m",
        },
        target: { id: "abt" },
        done: () => !!sheetOn,
        hint: "tut.hint_bar_tags",
      },
      {
        id: "close",
        only: "m",
        t: {
          m: "tut.navigation_close_m",
        },
        target: { id: "sb" },
        done: () => !sheetOn,
        hint: "tut.hint_sheet_crosshair",
      },
    ],
  },
  {
    id: "points",
    n: "tut.ch_points",
    s: [
      {
        id: "select",
        t: {
          d: "tut.points_select",
          m: "tut.points_select_m",
        },
        target: { mp: "tree" },
        done: () => tutSel("n", TUTID.tree),
        hint: "tut.hint_click_dot",
      },
      {
        id: "read",
        t: {
          d: "tut.points_read",
          m: "tut.points_read_m",
        },
        target: { id: "sb" },
        targetM: { id: "abt" },
        manual: 1,
        hint: "tut.hint_tags_sheet",
      },
      {
        id: "move",
        t: {
          d: "tut.points_move",
          m: "tut.points_move_m",
        },
        target: { id: "sb" },
        enter: () => {
          const n = nodes.get(TUTID.tree);
          tutMoveAt = n ? { [n.id]: [n.x, n.y] } : null;
          return {};
        },
        done: () => tutMoved([TUTID.tree], tutMoveAt),
        hint: "tut.hint_move_bottom",
      },
      {
        id: "undo",
        t: {
          d: "tut.points_undo",
          m: "tut.points_undo_m",
        },
        target: { sel: "[data-a=undo]" },
        done: () => tutRestored([TUTID.tree], tutMoveAt),
        hint: "tut.hint_undo_redo",
      },
    ],
  },
  {
    id: "lines",
    n: "tut.ch_lines",
    s: [
      {
        id: "select",
        t: {
          d: "tut.lines_select",
          m: "tut.lines_select_m",
        },
        target: { mp: "road" },
        done: () => tutSel("w", TUTID.road),
        hint: "tut.hint_click_street",
      },
      {
        id: "delete",
        t: {
          d: "tut.lines_delete",
          m: "tut.lines_delete_m",
        },
        target: { id: "mw" },
        targetM: { id: "ab" },
        enter: () => ({ k: tutGoneW() }),
        done: (m) => tutGoneW() > m.k,
        hint: "tut.hint_whole_street",
      },
      {
        id: "undo",
        t: {
          d: "tut.lines_undo",
          m: "tut.lines_undo_m",
        },
        target: { sel: "[data-a=undo]" },
        enter: () => ({ k: tutGoneW() }),
        done: (m) => tutGoneW() < m.k,
        hint: "tut.hint_undo_redo",
      },
    ],
  },
  {
    id: "areas",
    n: "tut.ch_areas",
    s: [
      {
        id: "select",
        t: {
          d: "tut.areas_select",
          m: "tut.areas_select_m",
        },
        target: { mp: "area" },
        done: () => tutSel("w", TUTID.area),
        hint: "tut.hint_click_fence",
      },
      {
        id: "delete",
        t: {
          d: "tut.areas_delete",
          m: "tut.areas_delete_m",
        },
        target: { id: "mw" },
        targetM: { id: "ab" },
        enter: () => ({ k: tutGoneW() }),
        done: (m) => tutGoneW() > m.k,
        hint: "tut.hint_area_closed",
      },
      {
        id: "undo",
        t: {
          d: "tut.areas_undo",
          m: "tut.areas_undo_m",
        },
        target: { sel: "[data-a=undo]" },
        enter: () => ({ k: tutGoneW() }),
        done: (m) => tutGoneW() < m.k,
        hint: "tut.hint_undo_redo",
      },
    ],
  },
  {
    id: "footpath",
    n: "tut.ch_footpath",
    s: [
      {
        id: "tool",
        only: "d",
        t: {
          d: "tut.footpath_tool",
        },
        target: { sel: '[data-a="mode:way"]' },
        done: () => tool == "way",
        hint: "tut.hint_line_button",
      },
      {
        id: "draw",
        only: "d",
        t: {
          d: "tut.footpath_draw",
        },
        target: { id: "mw" },
        done: () => {
          const o = selo();
          return !!(o && sel && sel.t == "w" && o.st == 2);
        },
        hint: "tut.hint_two_spots",
      },
      {
        id: "preset",
        only: "d",
        t: {
          d: "tut.footpath_preset",
        },
        target: { id: "sb" },
        done: () => {
          const o = selo();
          return !!(o && o.st == 2 && has(o.t));
        },
        hint: "tut.hint_presets_fill",
      },
      {
        id: "select",
        only: "d",
        t: {
          d: "tut.footpath_select",
        },
        target: { sel: '[data-a="mode:way"]' },
        done: () => tool == "sel",
        hint: "tut.hint_escape_tool",
      },
      {
        id: "undo",
        only: "d",
        t: {
          d: "tut.footpath_undo",
        },
        target: { sel: "[data-a=undo]" },
        enter: () => {
          let id = 0;
          ways.forEach((w) => {
            if (w.st == 2 && w.id < 0 && has(w.t) && (!id || w.id > id))
              id = w.id;
          });
          return { id };
        },
        done: (m) => !m.id || !ways.get(m.id),
        hint: "tut.hint_two_undos",
      },
    ],
  },
  {
    id: "buildings",
    n: "tut.ch_buildings",
    s: [
      {
        id: "select",
        t: {
          d: "tut.buildings_select",
          m: "tut.buildings_select_m",
        },
        target: { mp: "building" },
        done: () => tutSel("w", TUTID.building),
        hint: "tut.hint_click_wall",
      },
      {
        id: "move",
        t: {
          d: "tut.buildings_move",
          m: "tut.buildings_move_m",
        },
        target: { id: "sb" },
        targetM: { id: "ab" },
        enter: () => {
          const w = ways.get(TUTID.building);
          tutMoveAt = {};
          if (w)
            w.n.forEach((i) => {
              const n = nodes.get(i);
              if (n) tutMoveAt[i] = [n.x, n.y];
            });
          return {};
        },
        done: () => {
          const w = ways.get(TUTID.building);
          return !!(w && tutMoved(w.n, tutMoveAt));
        },
        hint: "tut.hint_outline_moves",
      },
      {
        id: "undo",
        t: {
          d: "tut.buildings_undo",
          m: "tut.buildings_undo_m",
        },
        target: { sel: "[data-a=undo]" },
        done: () => {
          const w = ways.get(TUTID.building);
          return !!(w && tutRestored(w.n, tutMoveAt));
        },
        hint: "tut.hint_undo_redo",
      },
    ],
  },
  {
    id: "finish",
    n: "tut.ch_finish",
    s: [
      {
        id: "save",
        t: {
          d: "tut.finish_save",
        },
        target: { sel: "[data-a=save]" },
        manual: 1,
        hint: "tut.hint_open_real_map",
      },
      {
        id: "palette",
        t: {
          d: "tut.finish_palette",
          m: "tut.finish_palette_m",
        },
        manual: 1,
      },
      {
        id: "etiquette",
        t: {
          d: "tut.finish_etiquette",
        },
        manual: 1,
      },
    ],
  },
];

const tutStep = () => TUTCH[TUT.ch].s[TUT.i];

function tutBuild() {
  if (TUT.box) return;
  const box = el("div", { id: "tut", hidden: true });
  TUT.veil = [0, 1, 2, 3].map(() => {
    const v = el("div", { className: "tv" });
    box.append(v);
    return v;
  });
  const panel = el(
    "div",
    { id: "tutp", role: "dialog" },
    el("div", { id: "tuth" }),
    el("p", { id: "tuttxt" }),
    el("div", { id: "tuthint", hidden: true }),
    el("div", { id: "tutb" }),
  );
  const menu = el("div", { id: "tutm", hidden: true });
  panel.setAttribute("aria-live", "polite");
  box.append(panel, menu);
  document.body.append(box);
  TUT.box = box;
  TUT.panel = panel;
  TUT.menu = menu;
}

function tutRender() {
  const ch = TUTCH[TUT.ch],
    st = ch.s[TUT.i],
    last = TUT.ch == TUTCH.length - 1 && TUT.i == ch.s.length - 1;
  $("tuth").textContent = t("tut.step", {
    name: t(ch.n),
    n: TUT.i + 1,
    total: ch.s.length,
  });
  $("tuttxt").textContent = MOB() && st.t.m ? t(st.t.m) : t(st.t.d);
  const b = $("tutb"),
    btn = (t, f, off) =>
      el("button", { textContent: t, disabled: !!off, onclick: f });
  b.textContent = "";
  b.append(
    btn(t("app.back"), tutBack, TUT.ch == 0 && TUT.i == 0),
    btn(t("tut.skip"), tutSkip),
    btn(t("tut.chapters"), tutChart),
    btn(t("tut.quit"), tutQuit),
  );
  if (st.manual || last) {
    const n = btn(last ? t("app.finish") : t("app.next"), () => tutNext());
    n.className = "tutnext";
    b.append(n);
  }
}

function tutHole() {
  const st = tutStep(),
    t = MOB() && st.targetM ? st.targetM : st.target;
  let b = null,
    e = null;
  if (!t) return null;
  let hits = null;
  if (t.id) e = $(t.id);
  else if (t.sel) hits = document.querySelectorAll(t.sel);
  if (hits)
    // the same button can exist in the toolbar and the mobile bar
    for (const h of hits) {
      const r = h.getBoundingClientRect();
      if (r.width && r.height) {
        e = h;
        break;
      }
    }
  if (e) {
    const r = e.getBoundingClientRect();
    if (r.width && r.height)
      b = { x: r.left, y: r.top, w: r.width, h: r.height };
  } else if (t.mp && TUT.marks[t.mp]) {
    const p = TUT.marks[t.mp],
      [x, y] = u2s(p.u, p.v),
      r = c.getBoundingClientRect();
    b = { x: r.left + x - 18, y: r.top + y - 18, w: 36, h: 36 };
  }
  return b;
}

function tutVeil(b, strict) {
  const W = innerWidth || document.documentElement.clientWidth,
    H = innerHeight || document.documentElement.clientHeight,
    p = 6;
  let x = 0,
    y = 0,
    w = W,
    h = H;
  if (b) {
    x = Math.max(0, b.x - p);
    y = Math.max(0, b.y - p);
    w = Math.max(0, Math.min(W, b.x + b.w + p) - x);
    h = Math.max(0, Math.min(H, b.y + b.h + p) - y);
  }
  const r = [
    [0, 0, W, y],
    [0, y + h, W, H - y - h],
    [0, y, x, h],
    [x + w, y, W - x - w, h],
  ];
  r.forEach((a, i) => {
    const e = TUT.veil[i];
    e.style.left = a[0] + "px";
    e.style.top = a[1] + "px";
    e.style.width = Math.max(0, a[2]) + "px";
    e.style.height = Math.max(0, a[3]) + "px";
    e.style.pointerEvents = strict ? "auto" : "none";
  });
}

function tutPlace() {
  if (!TUT.on || !TUT.panel) return;
  const st = tutStep(),
    hole = tutHole(),
    mw = $("mw").getBoundingClientRect(),
    r = TUT.panel.getBoundingClientRect();
  tutVeil(hole, st.strict);
  TUT.panel.classList.toggle("dk", dark);
  TUT.menu.classList.toggle("dk", dark);
  if (MOB()) {
    let sb = 8;
    for (const id of ["sb", "ab", "bb"]) {
      const e = $(id);
      if (!e || e.hidden || !e.offsetParent) continue;
      const b = e.getBoundingClientRect();
      if (b.height) sb = Math.max(sb, innerHeight - b.top + 8);
    }
    let top = innerHeight - sb - r.height;
    if (top < mw.top + CH / 2) top = mw.top + 8;
    TUT.panel.style.left = Math.max(8, (innerWidth - r.width) / 2) + "px";
    TUT.panel.style.top = Math.max(0, top) + "px";
    TUT.panel.style.right = "auto";
    TUT.panel.style.bottom = "auto";
    return;
  }
  let x = mw.left + 12,
    y = mw.bottom - 12 - r.height;
  const tight = hole && hole.w * hole.h < mw.width * mw.height * 0.6;
  if (
    tight &&
    hole.x < x + r.width &&
    hole.x + hole.w > x &&
    hole.y < y + r.height &&
    hole.y + hole.h > y
  )
    y = mw.top + 12;
  TUT.panel.style.left = Math.max(0, x) + "px";
  TUT.panel.style.top = Math.max(0, y) + "px";
  TUT.panel.style.right = "auto";
  TUT.panel.style.bottom = "auto";
}

function tutShow(ch, i) {
  TUT.ch = ch;
  TUT.i = i;
  const s = TUTCH[ch];
  while (!tutVis(s.s[TUT.i]) && TUT.i < s.s.length - 1) TUT.i++;
  // a chapter that only exists on one device is skipped whole on the other
  if (!tutVis(s.s[TUT.i])) {
    if (ch < TUTCH.length - 1) return tutShow(ch + 1, 0);
    return tutQuit();
  }
  const st = tutStep();
  TUT.mem = st.enter ? st.enter() : {};
  TUT.at = Date.now();
  clearTimeout(TUT.hintT);
  TUT.hintT = 0;
  $("tuthint").hidden = true;
  tutRender();
  tutPlace();
}

function tutNext() {
  const ch = TUTCH[TUT.ch];
  for (let i = TUT.i + 1; i < ch.s.length; i++)
    if (tutVis(ch.s[i])) {
      tutShow(TUT.ch, i);
      return;
    }
  TUT.done.add(ch.id);
  tutDoneSave();
  if (TUT.ch < TUTCH.length - 1) tutShow(TUT.ch + 1, 0);
  else tutQuit();
}

function tutSkip() {
  tutNext();
}

function tutBack() {
  let ch = TUT.ch,
    i = TUT.i;
  for (;;) {
    if (i > 0) i--;
    else if (ch > 0) {
      ch--;
      i = TUTCH[ch].s.length - 1;
    } else return;
    if (tutVis(TUTCH[ch].s[i])) {
      tutShow(ch, i);
      return;
    }
  }
}

function tutChart() {
  const d = TUT.menu;
  d.textContent = "";
  d.append(el("b", { textContent: t("tut.chapters") }));
  TUTCH.forEach((ch, i) =>
    d.append(
      el(
        "div",
        null,
        el("button", {
          textContent: (TUT.done.has(ch.id) ? "* " : "") + t(ch.n),
          onclick: () => {
            d.hidden = true;
            tutShow(i, 0);
          },
        }),
      ),
    ),
  );
  d.hidden = !d.hidden;
}

function tutPoll() {
  if (!TUT.on || !TUT.panel) return;
  const st = tutStep();
  tutPlace();
  if (!TUT.menu.hidden) return;
  if (st.manual) return;
  let ok = 0;
  try {
    ok = st.done && st.done(TUT.mem);
  } catch (e) {}
  if (ok) {
    tutNext();
    return;
  }
  if (!TUT.hintT && Date.now() - TUT.at > TUTDONE) {
    TUT.hintT = 1;
    const h = $("tuthint");
    h.textContent = st.hint ? t(st.hint) : "";
    h.hidden = !st.hint;
  }
}

// every function below reaches openstreetmap or writes something that must
// survive this walkthrough. they are swapped for quiet stand ins while the
// tutorial runs and put back exactly as they were on quit.
function tutInstall() {
  const g = (TUT.orig = {});
  g.refresh = refresh;
  g.doRefresh = doRefresh;
  g.merge = merge;
  g.reset = reset;
  g.upload = upload;
  g.saveDraft = saveDraft;
  g.saveDraftNow = saveDraftNow;
  g.hashSync = hashSync;
  g.call = call;
  g.loadNotes = loadNotes;
  g.postNote = postNote;
  g.nact = nact;
  g.locate = locate;
  g.mlLoad = mlLoad;
  g.mlStart = mlStart;
  g.mlReply = mlReply;
  g.ovRun = ovRun;
  g.svLoad = svLoad;
  g.svHere = svHere;
  g.svStep = svStep;
  g.loadTrace = loadTrace;
  g.goObj = goObj;
  g.fetchBase = fetchBase;
  g.setSrc = setSrc;
  g.eliLoad = eliLoad;
  g.dsRunUI = dsRunUI;
  g.actsSave = acts.save;
  g.actsReload = acts.reload;
  g.actsLogin = acts.login;
  g.setItem = Storage.prototype.setItem;
  g.removeItem = Storage.prototype.removeItem;

  const off = (s) => () => msg(t(s));
  refresh = () => {};
  doRefresh = () => {};
  merge = () => {};
  saveDraft = () => {};
  saveDraftNow = () => {};
  hashSync = () => {};
  reset = off("tut.off_reload");
  upload = off("tut.off_upload");
  loadNotes = off("tut.off_notes");
  postNote = off("tut.off_notes");
  nact = off("tut.off_notes");
  locate = off("tut.off_gps");
  mlLoad = off("tut.off_mail");
  mlStart = off("tut.off_mail");
  mlReply = off("tut.off_mail");
  ovRun = off("tut.off_overpass");
  svLoad = off("tut.off_street");
  svHere = off("tut.off_street");
  svStep = off("tut.off_street");
  loadTrace = off("tut.off_traces");
  goObj = off("tut.off_load_objects");
  fetchBase = off("tut.off_load_originals");
  setSrc = off("tut.off_imagery");
  eliLoad = off("tut.off_catalogue");
  dsRunUI = off("tut.off_scripts");
  call = () => new Promise(() => {});
  acts.save = off("tut.off_saving");
  acts.reload = off("tut.off_reload");
  acts.login = off("tut.off_login");
  Storage.prototype.setItem = function (k, v) {
    if (String(k).startsWith("tut:")) return g.setItem.call(this, k, v);
  };
  Storage.prototype.removeItem = function (k) {
    if (String(k).startsWith("tut:")) return g.removeItem.call(this, k);
  };
  clearInterval(ML.iv);
  ML.iv = 0;
  // a refresh timer scheduled before this point holds the original doRefresh,
  // which would still load the real map
  clearTimeout(rt);
  rt = 0;
  clearTimeout(retryT);
  retryT = 0;
}

function tutRestore() {
  const g = TUT.orig;
  if (!g) return;
  refresh = g.refresh;
  doRefresh = g.doRefresh;
  merge = g.merge;
  reset = g.reset;
  upload = g.upload;
  saveDraft = g.saveDraft;
  saveDraftNow = g.saveDraftNow;
  hashSync = g.hashSync;
  call = g.call;
  loadNotes = g.loadNotes;
  postNote = g.postNote;
  nact = g.nact;
  locate = g.locate;
  mlLoad = g.mlLoad;
  mlStart = g.mlStart;
  mlReply = g.mlReply;
  ovRun = g.ovRun;
  svLoad = g.svLoad;
  svHere = g.svHere;
  svStep = g.svStep;
  loadTrace = g.loadTrace;
  goObj = g.goObj;
  fetchBase = g.fetchBase;
  setSrc = g.setSrc;
  eliLoad = g.eliLoad;
  dsRunUI = g.dsRunUI;
  acts.save = g.actsSave;
  acts.reload = g.actsReload;
  acts.login = g.actsLogin;
  Storage.prototype.setItem = g.setItem;
  Storage.prototype.removeItem = g.removeItem;
  TUT.orig = null;
}

function tutSnapshot() {
  const s = (TUT.saved = {});
  s.nodes = new Map(nodes);
  s.ways = new Map(ways);
  s.rels = new Map(rels);
  s.rel = new Set(rel);
  s.notes = new Map(notes);
  s.hist = hist.slice();
  s.redo = redoS.slice();
  s.done = new Set(done);
  s.jq = jq.slice();
  s.diff = new Map(DIFF.base);
  s.sel = sel;
  s.tool = tool;
  s.draft = draft.slice();
  s.draftCont = draft.cont;
  s.view = view;
  s.pnote = pnote;
  s.moveObj = moveObj;
  s.hov = hov;
  s.hk = hk;
  s.clip = clip;
  s.ms = new Set(MS);
  s.shp = SHP.slice();
  s.nid = nid;
  s.bv = BV;
  s.rv = RV;
  s.p = Object.assign({}, P);
  s.img = new Set(imgUsed);
  s.V = { x: V.x, y: V.y, z: V.z };
  s.src = src;
  s.swSrc = SW.src;
  s.swOn = SW.on;
  s.L = { d: L.d, n: L.n, t: L.t };
  s.offs = JSON.stringify(OFFS);
  s.br = BR;
  s.wf = WF;
  s.units = UNITS;
  s.tmode = tmode;
  s.ret = RET;
  s.lsz = LSZ;
  s.lwm = LWM;
  s.hash = location.hash;
  s.gpsFollow = GPS.follow;
  s.draftDirty = draftDirty;
  s.lastClick = lastClick;
  s.ppick = ppick;
  s.tok = tok;
  s.user = user;
  s.sv = new Map(SV.imgs);
  s.svCur = SV.cur;
}

function tutPractice() {
  const t = tutTown();
  nodes.clear();
  ways.clear();
  rels.clear();
  rel.clear();
  if (typeof giReset == "function") giReset();
  t.nodes.forEach((n) => nodes.set(n.id, n));
  t.ways.forEach((w) => ways.set(w.id, w));
  hist.length = 0;
  redoS.length = 0;
  done.clear();
  jq.length = 0;
  MS.clear();
  notes.clear();
  SHP.length = 0;
  sel = null;
  draft = [];
  pnote = null;
  moveObj = null;
  hov = null;
  hk = "";
  ppick = 0;
  nid = t.nid;
  view = "sel";
  // need() refuses every edit without a token. this one is never sent
  // anywhere, every request that could carry it is blocked above.
  tok = "practice";
  user = "practice mapper";
  showUser();
  GPS.follow = 0;
  SW.on = 0;
  L.d = 1;
  L.n = 0;
  L.t = 0;
  $("ld").checked = true;
  $("ln").checked = false;
  $("lt").checked = false;
  jump(TUTAT.lat, TUTAT.lon, 19);
  TUT.marks = tutMarks();
}

// put the hole on a part of the real object that a click will actually pick:
// a spot on a line, far enough from every node and from every other line.
// when the map is live, hit() has the final word.
function tutMarks() {
  const r = {},
    sd2 = (p, a, b) => {
      const dx = b.x - a.x,
        dy = b.y - a.y,
        l = dx * dx + dy * dy;
      let t = 0;
      if (l > 0)
        t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
      return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    },
    pick = (w) => {
      const ns = w.n.map((i) => nodes.get(i)).filter((n) => n && n.st != 3);
      let best = null,
        bd = -1;
      for (let i = 0; i < ns.length - 1; i++) {
        const p = {
          x: (ns[i].x + ns[i + 1].x) / 2,
          y: (ns[i].y + ns[i + 1].y) / 2,
        };
        let d = Infinity;
        nodes.forEach((n) => {
          if (n.st == 3) return;
          const e = Math.hypot(n.x - p.x, n.y - p.y);
          if (e < d) d = e;
        });
        ways.forEach((o) => {
          if (o == w || o.st == 3) return;
          for (let j = 0; j < o.n.length - 1; j++) {
            const a = nodes.get(o.n[j]),
              b = nodes.get(o.n[j + 1]);
            if (!a || !b || a.st == 3 || b.st == 3) continue;
            const e = sd2(p, a, b);
            if (e < d) d = e;
          }
        });
        d *= SC();
        if (best && d <= bd) continue;
        if (typeof hit == "function") {
          const [x, y] = u2s(p.x, p.y),
            h = hit(x, y);
          if (!h || h.o !== w) continue;
        }
        best = p;
        bd = d;
      }
      return best;
    },
    putW = (k, id) => {
      const w = ways.get(id),
        p = w && pick(w);
      if (p) r[k] = { u: p.x, v: p.y };
    },
    putN = (k, id) => {
      const n = nodes.get(id);
      if (n) r[k] = { u: n.x, v: n.y };
    };
  putW("road", TUTID.road);
  putW("area", TUTID.area);
  putW("building", TUTID.building);
  putN("tree", TUTID.tree);
  return r;
}

function tutPutBack() {
  const s = TUT.saved;
  if (!s) return;
  nodes.clear();
  s.nodes.forEach((v, k) => nodes.set(k, v));
  ways.clear();
  s.ways.forEach((v, k) => ways.set(k, v));
  rels.clear();
  s.rels.forEach((v, k) => rels.set(k, v));
  rel.clear();
  s.rel.forEach((k) => rel.add(k));
  if (typeof giReset == "function") giReset();
  notes.clear();
  s.notes.forEach((v, k) => notes.set(k, v));
  DIFF.base.clear();
  s.diff.forEach((v, k) => DIFF.base.set(k, v));
  hist.length = 0;
  hist.push(...s.hist);
  redoS.length = 0;
  redoS.push(...s.redo);
  done.clear();
  s.done.forEach((k) => done.add(k));
  jq.length = 0;
  jq.push(...s.jq);
  sel = s.sel;
  tool = s.tool;
  draft = s.draft;
  if (s.draftCont) draft.cont = s.draftCont;
  else delete draft.cont;
  view = s.view;
  pnote = s.pnote;
  moveObj = s.moveObj;
  hov = s.hov;
  hk = s.hk;
  clip = s.clip;
  lastClick = s.lastClick;
  ppick = s.ppick;
  MS.clear();
  s.ms.forEach((k) => MS.add(k));
  SHP.length = 0;
  SHP.push(...s.shp);
  nid = s.nid;
  BV = s.bv;
  RV = s.rv;
  P.c = s.p.c;
  P.m = s.p.m;
  P.d = s.p.d;
  imgUsed.clear();
  s.img.forEach((k) => imgUsed.add(k));
  V.x = s.V.x;
  V.y = s.V.y;
  V.z = s.V.z;
  src = s.src;
  SW.src = s.swSrc;
  SW.on = s.swOn;
  L.d = s.L.d;
  L.n = s.L.n;
  L.t = s.L.t;
  BR = s.br;
  WF = s.wf;
  UNITS = s.units;
  tmode = s.tmode;
  RET = s.ret;
  LSZ = s.lsz;
  LWM = s.lwm;
  GPS.follow = s.gpsFollow;
  draftDirty = s.draftDirty;
  tok = s.tok;
  user = s.user;
  SV.imgs.clear();
  s.sv.forEach((v, k) => SV.imgs.set(k, v));
  SV.cur = s.svCur;
  showUser();
  try {
    OFFS = JSON.parse(s.offs);
  } catch (e) {}
  if (s.hash != location.hash)
    try {
      history.replaceState(history.state, "", s.hash || location.pathname);
    } catch (e) {}
  $("ld").checked = !!L.d;
  $("ln").checked = !!L.n;
  $("lt").checked = !!L.t;
  $("rt").checked = RET;
  $("lsz").value = LSZ;
  $("lwm").value = Math.round(LWM * 100);
  $("br").value = Math.round(BR * 100);
  document.querySelectorAll('[data-a^="mode:"]').forEach((b) => {
    b.textContent =
      b.dataset.a.slice(5) == tool ? "[" + b.dataset.l + "]" : b.dataset.l;
  });
  c.style.cursor = tool == "sel" ? "" : "crosshair";
}

// nothing has been installed or snapshotted yet, so standing down is just a
// matter of dropping the flag and the box tutBuild made
function tutAbort() {
  TUT.starting = 0;
  TUT.cancel = 0;
  if (TUT.box) TUT.box.hidden = true;
}

async function tutStart(ch, i) {
  if (TUT.on || TUT.starting) return;
  TUT.starting = 1;
  TUT.cancel = 0;
  tutBuild();
  tutDoneLoad();
  if (!draftLoaded) {
    try {
      await loadDraft();
    } catch (e) {}
  }
  if (TUT.cancel) return tutAbort();
  if (pending()) {
    try {
      await saveDraftNow();
    } catch (e) {}
  }
  if (TUT.cancel) return tutAbort();
  tutInstall();
  tutSnapshot();
  tutPractice();
  TUT.on = 1;
  TUT.starting = 0;
  clearTimeout(TUT.timer);
  TUT.timer = setInterval(tutPoll, 150);
  TUT.box.hidden = false;
  pane("");
  sheet(0);
  changed();
  msg(t("tut.start"), true);
  tutShow(ch, i);
}

function tutOpen() {
  if (TUT.on || TUT.starting) return;
  if (TUT.offer) TUT.offer.hidden = true;
  try {
    localStorage.setItem("tut:offered", "1");
  } catch (e) {}
  let ch = TUTCH.findIndex((c) => !TUT.done.has(c.id));
  if (ch < 0) ch = 0;
  tutStart(ch, 0);
}

function tutQuit() {
  if (!TUT.on) {
    // pressed while the draft was still loading: tell tutStart to stand down,
    // otherwise it finished the start and turned the tutorial on anyway
    if (TUT.starting) TUT.cancel = 1;
    if (TUT.offer) TUT.offer.hidden = true;
    return;
  }
  if (TUT.offer) TUT.offer.hidden = true;
  TUT.on = 0;
  clearInterval(TUT.timer);
  TUT.timer = 0;
  clearTimeout(TUT.hintT);
  TUT.hintT = 0;
  TUT.menu.hidden = true;
  TUT.box.hidden = true;
  tutRestore();
  tutPutBack();
  TUT.saved = null;
  // a load that started before the tutorial was dropped on purpose. forget
  // those cells so the restored view asks for them again.
  for (const k of [...done]) if (k[0] == "d") done.delete(k);
  changed(true);
  hashSync();
  doRefresh();
  if (tok) mlStart();
  pane("");
  sheet(0);
  rsel();
  rab();
  draw();
  msg(t("tut.end"), true);
  tutMoveAt = null;
}

function tutOffer() {
  if (TUT.on || TUT.starting) return;
  try {
    if (localStorage.getItem("tut:offered")) return;
    localStorage.setItem("tut:offered", "1");
  } catch (e) {}
  if (!TUT.offer) {
    const o = (TUT.offer = el("div", { id: "tuto", hidden: true }));
    o.append(
      el("b", { textContent: t("tut.new_here") }),
      " " + t("tut.offer_body"),
      el(
        "div",
        { className: "tutorow" },
        el("button", {
          className: "tutogo",
          textContent: t("tut.offer_open"),
          onclick: () => tutOpen(),
        }),
        el("button", {
          className: "tutono",
          textContent: t("tut.offer_later"),
          onclick: () => (o.hidden = true),
        }),
      ),
    );
    document.body.append(o);
  }
  TUT.offer.hidden = false;
}

tutBuild();

tutDoneLoad();

setTimeout(tutOffer, 2500);

document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-a=tutorial]");
  if (!b) return;
  e.preventDefault();
  tutOpen();
});

addEventListener("resize", () => {
  if (TUT.on) tutPlace();
});
