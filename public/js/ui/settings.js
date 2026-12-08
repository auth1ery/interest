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

// settings.js - user preferences: colours, key bindings and layout.
// everything here is optional: an unset colour falls back to the theme, an
// unset key falls back to the default binding, and an unset layout option
// falls back to the stock layout. so the editor works untouched.

const SET_KEY = "prefs";

// ---- key bindings ------------------------------------------------------
// keys are stored as "ctrl+shift+z", "1", "arrowup"... a plain binding
// ignores shift (shift+z and z are the same key) so existing habits keep
// working; chords keep shift, which is how undo and redo stay apart.

const KB_DEF = [
  { id: "point", n: "point tool", g: "tools", keys: ["1"] },
  { id: "line", n: "line tool", g: "tools", keys: ["2"] },
  { id: "area", n: "area tool", g: "tools", keys: ["3"] },
  { id: "rect", n: "rectangle tool", g: "tools", keys: ["4"] },
  { id: "circle", n: "circle tool", g: "tools", keys: ["5"] },
  { id: "note", n: "note tool", g: "tools", keys: ["n"] },
  { id: "undo", n: "undo", g: "editing", keys: ["ctrl+z"] },
  { id: "redo", n: "redo", g: "editing", keys: ["ctrl+shift+z", "ctrl+y"] },
  { id: "save", n: "save", g: "editing", keys: ["ctrl+s", "ctrl+shift+s"] },
  { id: "copy", n: "copy tags", g: "editing", keys: ["ctrl+c", "ctrl+shift+c"] },
  { id: "paste", n: "paste tags", g: "editing", keys: ["ctrl+v", "ctrl+shift+v"] },
  { id: "presets", n: "choose preset", g: "editing", keys: ["p"] },
  { id: "zoomsel", n: "zoom to selection", g: "editing", keys: ["z"] },
  { id: "continue", n: "continue line", g: "editing", keys: ["a"] },
  { id: "split", n: "split line", g: "editing", keys: ["x"] },
  { id: "disconnect", n: "disconnect", g: "editing", keys: ["d"] },
  { id: "reverse", n: "reverse line", g: "editing", keys: ["v"] },
  { id: "straighten", n: "straighten", g: "editing", keys: ["s"] },
  { id: "circularize", n: "circularize", g: "editing", keys: ["o"] },
  { id: "square", n: "square", g: "editing", keys: ["q"] },
  { id: "move", n: "move", g: "editing", keys: ["m"] },
  { id: "join", n: "join", g: "editing", keys: ["j"] },
  { id: "merge", n: "merge nodes", g: "editing", keys: ["c"] },
  { id: "extract", n: "extract", g: "editing", keys: ["e"] },
  { id: "rotate", n: "rotate", g: "editing", keys: ["r"] },
  { id: "multiselect", n: "multi select", g: "editing", keys: ["l"] },
  { id: "search", n: "search data", g: "map", keys: ["/"] },
  { id: "measure", n: "measure", g: "map", keys: ["k"] },
  { id: "autocomplete", n: "line autocomplete", g: "map", keys: ["t"] },
  { id: "wireframe", n: "wireframe", g: "map", keys: ["w"] },
  { id: "imagery", n: "imagery panel", g: "map", keys: ["b"] },
  { id: "data", n: "data panel", g: "map", keys: ["f"] },
  { id: "help", n: "help", g: "map", keys: ["h"] },
  { id: "zoomin", n: "zoom in", g: "map", keys: ["=", "+"] },
  { id: "zoomout", n: "zoom out", g: "map", keys: ["-", "_"] },
  { id: "palette", n: "command palette", g: "map", keys: ["ctrl+k"] },
];

const KB_BY_ID = {};
KB_DEF.forEach((a) => (KB_BY_ID[a.id] = a));

// what a binding does. functions are called at key time, so later scripts
// (undo, acts, the palette...) are already on the page by then.
const KB_FN = {
  point: () => toolToggle("node"),
  line: () => toolToggle("way"),
  area: () => toolToggle("area"),
  rect: () => toolToggle("rect"),
  circle: () => toolToggle("circle"),
  note: () => toolToggle("note"),
  undo: () => undo(),
  redo: () => redo(),
  save: () => acts.save(),
  copy: () => {
    // ctrl+c must still copy selected text
    if (!sel || String(getSelection())) return false;
    copyTags();
  },
  paste: (e) => {
    if (!((sel || MS.size > 1) && clip)) return false;
    pasteTags(e.shiftKey);
  },
  presets: () => openPick(),
  zoomsel: () => zoomSel(),
  continue: () => cont(),
  split: () => split(),
  disconnect: () => disconnect(),
  reverse: () => reverse(),
  straighten: () => straighten(),
  circularize: () => circularize(),
  square: () => square(),
  move: () => startMove(),
  join: () => join(),
  merge: () => msMerge(),
  extract: () => extract(),
  rotate: () => xform("rot"),
  multiselect: () => {
    MSMODE = !MSMODE;
    msg(
      "multi select " +
        (MSMODE ? "on, drag to lasso, click to toggle" : "off, use shift"),
    );
  },
  search: () => focusSearch(),
  measure: () => measToggle(),
  autocomplete: () => autoToggle(),
  wireframe: () => $("wf").click(),
  imagery: () => pane("bg"),
  data: () => pane("dt"),
  help: () => pane("hl"),
  zoomin: () => zoomAt(CW / 2, CH / 2, V.z + 1),
  zoomout: () => zoomAt(CW / 2, CH / 2, V.z - 1),
  palette: () => (PAL.on ? palClose() : palOpen()),
};

// a key from a keyboard event, in the same form the settings store. uses the
// typed character, not the physical key, so azerty and other layouts keep
// their familiar shortcuts. a shifted letter only counts as shift inside a
// chord (ctrl+shift+z is redo, shift+z is still z), and punctuation already
// carries shift in the character itself ("+" and "=" are separate keys).
function kbCombo(e) {
  const k = e.key;
  if (!k || /^(Control|Shift|Alt|Meta|OS)$/.test(k)) return "";
  const ctl = e.ctrlKey || e.metaKey,
    base = k == " " ? "space" : k.toLowerCase(),
    m = [];
  if (ctl) m.push("ctrl");
  if (e.altKey) m.push("alt");
  if (e.shiftKey && (ctl || e.altKey)) m.push("shift");
  m.push(base);
  return m.join("+");
}

// ---- colour options ----------------------------------------------------

const SET_COL_DEFS = [
  { id: "bg", n: "window background", g: "interface" },
  { id: "fg", n: "text", g: "interface" },
  { id: "panel", n: "panels and popups", g: "interface" },
  { id: "border", n: "borders", g: "interface" },
  { id: "field", n: "buttons and inputs", g: "interface" },
  { id: "accent", n: "links and accents", g: "interface" },
  { id: "sel", n: "selection", g: "map" },
  { id: "draft", n: "drawing geometry", g: "map" },
  { id: "hover", n: "hover highlight", g: "map" },
  { id: "noteOpen", n: "open notes", g: "map" },
  { id: "noteClosed", n: "closed notes", g: "map" },
  { id: "road", n: "roads", g: "map" },
  { id: "building", n: "buildings", g: "map" },
  { id: "water", n: "water", g: "map" },
  { id: "green", n: "landuse and green", g: "map" },
  { id: "rail", n: "railways", g: "map" },
  { id: "wayBorder", n: "administrative borders", g: "map" },
  { id: "other", n: "other ways", g: "map" },
  { id: "node", n: "untagged nodes", g: "map" },
  { id: "nodeTagged", n: "tagged nodes", g: "map" },
];

const SET_IDS = SET_COL_DEFS.map((c) => c.id);

const setCssVal = (sel, prop) => {
  try {
    const e = document.querySelector(sel);
    return e ? getComputedStyle(e)[prop] : "";
  } catch (e) {
    return "";
  }
};

// like setHexCss, but an invisible colour counts as unknown. the light theme
// leaves the page background transparent over the browser's white canvas.
function setOpaqueHex(v) {
  const m = /^rgba?\(([^)]+)\)$/i.exec(String(v || "").trim());
  if (m) {
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    if (p.length > 3 && p[3] === 0) return "";
  }
  return setHexCss(v);
}

// "#rrggbb" for an <input type=color>, from whatever getComputedStyle gave us
function setHexCss(v) {
  v = String(v || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  const m = /^rgba?\(([^)]+)\)$/i.exec(v);
  if (!m) return "";
  const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  if (p.length < 3 || !p.slice(0, 3).every(isFinite)) return "";
  return (
    "#" +
    p
      .slice(0, 3)
      .map((x) =>
        Math.max(0, Math.min(255, Math.round(x)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

// true when the ui is following a dark theme right now (not the map tiles)
const setUiDark = () => {
  const s = localStorage.getItem("th");
  return s ? s == "d" : matchMedia("(prefers-color-scheme: dark)").matches;
};

// the colour a setting falls back to, shown in the picker. ui colours are
// read from the live theme so the picker starts on what you already see.
const SET_AUTO = {
  bg: () =>
    setOpaqueHex(setCssVal("body", "backgroundColor")) ||
    (setUiDark() ? "#000000" : "#ffffff"),
  fg: () => setCssVal("body", "color"),
  panel: () => setCssVal("#pane", "backgroundColor"),
  border:
    () =>
      setCssVal("#pane", "borderTopColor") ||
      setCssVal("#tb", "borderBottomColor"),
  field: () => (setUiDark() ? "#003333" : "#ffffff"),
  accent: () => (setUiDark() ? "#6699ff" : "#0000ee"),
  sel: () => "#f0f",
  draft: () => (dm ? "#0ff" : "#00c"),
  hover: () => (dm ? "#ff0" : "#d60"),
  noteOpen: () => (dm ? "#0c0" : "#070"),
  noteClosed: () => (dm ? "#f30" : "#c00"),
  road: () => (dm ? "#fc3" : "#a60"),
  building: () => (dm ? "#f30" : "#c00"),
  water: () => (dm ? "#09f" : "#06c"),
  green: () => (dm ? "#0c0" : "#070"),
  rail: () => (dm ? "#c9c" : "#909"),
  wayBorder: () => (dm ? "#c9f" : "#839"),
  other: () => (dm ? "#999" : "#666"),
  node: () => (dm ? "#999" : "#666"),
  nodeTagged: () => (dm ? "#0ff" : "#06c"),
};

const setAutoColor = (id) => {
  try {
    return setHexCss(SET_AUTO[id]()) || "#000000";
  } catch (e) {
    return "#000000";
  }
};

// canvas colours. one user value works in both light and dark map modes.
const ccol = (id, def) => SET.colors[id] || def;

// which way style (see CL in render.js) a colour setting belongs to
const SET_WAY = {
  h: "road",
  b: "building",
  w: "water",
  g: "green",
  r: "rail",
  d: "wayBorder",
  o: "other",
  m: "other",
};

const SET_LAYOUT_DEF = {
  sidebar: "left",
  width: 24,
  panel: "right",
  topbar: true,
  footer: true,
};

// ---- loading and saving ------------------------------------------------

const SET = (() => {
  const out = { colors: {}, keys: {}, layout: Object.assign({}, SET_LAYOUT_DEF) };
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(SET_KEY) || "null");
  } catch (e) {
    raw = null;
  }
  if (!raw || typeof raw != "object") return out;
  if (raw.colors && typeof raw.colors == "object")
    for (const id of SET_IDS) {
      const v = raw.colors[id];
      if (typeof v == "string" && /^#[0-9a-f]{6}$/i.test(v))
        out.colors[id] = v.toLowerCase();
    }
  if (raw.keys && typeof raw.keys == "object")
    for (const a of KB_DEF) {
      const v = raw.keys[a.id];
      // a binding is a short string, not a novel. keep the page predictable
      // if the stored blob was hand edited or corrupted.
      if (typeof v == "string" && v && v.length <= 32) out.keys[a.id] = v;
    }
  const L = raw.layout;
  if (L && typeof L == "object") {
    if (L.sidebar == "left" || L.sidebar == "right" || L.sidebar == "hidden")
      out.layout.sidebar = L.sidebar;
    if (L.panel == "left" || L.panel == "right") out.layout.panel = L.panel;
    const w = +L.width;
    if (isFinite(w)) out.layout.width = Math.max(16, Math.min(48, w));
    if (typeof L.topbar == "boolean") out.layout.topbar = L.topbar;
    if (typeof L.footer == "boolean") out.layout.footer = L.footer;
  }
  return out;
})();

function setSave() {
  try {
    localStorage.setItem(SET_KEY, JSON.stringify(SET));
  } catch (e) {}
}

// ---- applying ----------------------------------------------------------

let KB_MAP = {};

function kbEffective() {
  const m = {};
  for (const a of KB_DEF) {
    // a custom binding replaces the whole default list
    const list = SET.keys[a.id] ? [SET.keys[a.id]] : a.keys;
    for (const k of list) if (!(k in m)) m[k] = a.id;
  }
  return m;
}

const kbBuild = () => (KB_MAP = kbEffective());

const kbMatch = (e) => {
  const c = kbCombo(e);
  return c ? KB_MAP[c] || "" : "";
};

// keys the editor itself always handles. binding an action to one of these
// would look like it worked but never fire, so refuse them instead.
const KB_FIXED = new Set([
  "escape",
  "enter",
  "tab",
  "space",
  "delete",
  "backspace",
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
]);

// rebinding a key that is already taken swaps the two actions instead of
// silently leaving one of them unreachable.
function kbSet(id, combo) {
  if (!KB_BY_ID[id] || !combo) return false;
  if (KB_FIXED.has(combo)) {
    msg(combo + " is always used by the editor, pick another key");
    return false;
  }
  const eff = kbEffective(),
    other = eff[combo],
    prev = SET.keys[id] || KB_BY_ID[id].keys[0];
  if (other && other != id) SET.keys[other] = prev;
  SET.keys[id] = combo;
  setSave();
  kbBuild();
  return true;
}

// back to the default key. if another action has taken that key over, it
// gets the key this action was using, so resetting one row never strands
// another action without a key.
function kbReset(id) {
  if (!SET.keys[id]) return;
  const prev = SET.keys[id],
    def = KB_BY_ID[id].keys[0];
  delete SET.keys[id];
  const user = KB_DEF.find(
    (a) =>
      a.id != id &&
      (SET.keys[a.id] ? [SET.keys[a.id]] : a.keys).includes(def),
  );
  if (user) SET.keys[user.id] = prev;
  setSave();
  kbBuild();
}

// the worker sends style-src 'self', which blocks a <style> element made at
// runtime. so the rules live in app.css and only switch on through classes on
// <html>; the values arrive as css custom properties, which cssom allows.
const SET_COLOR_CLASS = {
  bg: "set-bg",
  fg: "set-fg",
  panel: "set-panel",
  border: "set-border",
  field: "set-field",
  accent: "set-accent",
};

function setApplyColors() {
  const c = SET.colors,
    root = document.documentElement;
  for (const id in SET_COLOR_CLASS) {
    const on = !!c[id],
      v = "--set-" + id;
    root.classList.toggle(SET_COLOR_CLASS[id], on);
    if (on) root.style.setProperty(v, c[id]);
    else root.style.removeProperty(v);
  }
}

function setApplyLayout() {
  const L = SET.layout,
    root = document.documentElement;
  root.classList.toggle("set-sb-right", L.sidebar == "right");
  root.classList.toggle("set-sb-hidden", L.sidebar == "hidden");
  root.classList.toggle("set-no-top", !L.topbar);
  root.classList.toggle("set-no-foot", !L.footer);
  root.classList.toggle("set-pane-left", L.panel == "left");
  root.style.setProperty("--set-sbw", L.width + "em");
}

function setApply() {
  kbBuild();
  setApplyColors();
  setApplyLayout();
}

// ---- settings pane -----------------------------------------------------

let KCAP = "",
  KCAP_BTN = null;

const setRedraw = () => {
  if (typeof draw == "function" && READY) draw();
};

const setResize = () => {
  if (typeof size == "function" && READY) size();
};

function setCapture(id, btn) {
  // moving to another row while a capture is armed: put the old button back
  if (KCAP_BTN && KCAP_BTN !== btn) {
    KCAP_BTN.textContent = "change";
    KCAP_BTN.classList.remove("cap");
  }
  KCAP = id;
  KCAP_BTN = btn;
  btn.textContent = "press a key...";
  btn.classList.add("cap");
}

addEventListener(
  "keydown",
  (e) => {
    if (!KCAP) return;
    // the pane can close (or be rebuilt) while a capture is armed. if that
    // happened, drop the capture and let the key through: otherwise the next
    // keypress anywhere was swallowed and silently rebound an action.
    if (!KCAP_BTN || !KCAP_BTN.isConnected || $("pset").hidden) {
      KCAP = "";
      KCAP_BTN = null;
      return;
    }
    // this capture listener is registered before the command palette's, and
    // stopImmediatePropagation keeps the editor from acting on the very key
    // that is being assigned.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key == "Escape") {
      KCAP = "";
      KCAP_BTN = null;
      rsettings();
      return;
    }
    const c = kbCombo(e);
    if (!c) return;
    const id = KCAP;
    KCAP = "";
    KCAP_BTN = null;
    if (kbSet(id, c)) msg("key set: " + c, true);
    rsettings();
  },
  true,
);

function setColorRow(c) {
  const val = SET.colors[c.id] || setAutoColor(c.id),
    sw = el("input", { type: "color", className: "sw", value: val }),
    hx = el("input", {
      type: "text",
      size: 8,
      className: "hx",
      value: val,
      spellcheck: false,
      autocomplete: "off",
    }),
    auto = el("button", {
      textContent: "auto",
      title: "follow the theme",
      onclick: () => {
        delete SET.colors[c.id];
        setSave();
        setApplyColors();
        setRedraw();
        rsettings();
      },
    });
  sw.oninput = () => {
    SET.colors[c.id] = sw.value;
    hx.value = sw.value;
    setSave();
    setApplyColors();
    setRedraw();
  };
  hx.onchange = () => {
    const v = hx.value.trim().toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(v)) {
      hx.value = SET.colors[c.id] || setAutoColor(c.id);
      msg("colours look like #00ff88");
      return;
    }
    SET.colors[c.id] = v;
    sw.value = v;
    setSave();
    setApplyColors();
    setRedraw();
  };
  return el(
    "div",
    { className: "setrow" },
    el("span", { className: "setlbl", textContent: c.n }),
    sw,
    hx,
    auto,
  );
}

function setKeyRow(a) {
  const list = SET.keys[a.id] ? [SET.keys[a.id]] : a.keys,
    btn = el("button", {
      textContent: "change",
      onclick: () => setCapture(a.id, btn),
    });
  const row = el(
    "div",
    { className: "setrow" },
    el("span", { className: "setlbl", textContent: a.n }),
    el("kbd", { textContent: list.join(" / ") }),
    btn,
  );
  if (SET.keys[a.id])
    row.append(
      el("button", {
        textContent: "×",
        title: "back to the default key",
        onclick: () => {
          kbReset(a.id);
          rsettings();
        },
      }),
    );
  return row;
}

function setChoice(label, value, options, onpick) {
  const s = el(
    "select",
    { onchange: () => onpick(s.value) },
    ...options.map(([v, t]) =>
      el("option", { value: v, textContent: t, selected: v == value }),
    ),
  );
  return el(
    "div",
    { className: "setrow" },
    el("span", { className: "setlbl", textContent: label }),
    s,
  );
}

function setCheck(label, checked, onpick) {
  const i = el("input", {
    type: "checkbox",
    checked: !!checked,
    onchange: () => onpick(i.checked),
  });
  return el(
    "div",
    { className: "setrow" },
    el("span", { className: "setlbl", textContent: label }),
    i,
  );
}

const setChanged = () => {
  setSave();
  setApply();
  setResize();
};

function rsettings() {
  const d = $("pset");
  if (!d) return;
  // this rebuilds on every key capture; keep the reader where they were
  const sc = $("pane").scrollTop;
  d.textContent = "";

  // appearance
  const ui = el("div"),
    mp = el("div"),
    themeBtn = el("button", { textContent: "cycle theme" });
  themeBtn.setAttribute("data-a", "theme");
  SET_COL_DEFS.filter((c) => c.g == "interface").forEach((c) =>
    ui.append(setColorRow(c)),
  );
  SET_COL_DEFS.filter((c) => c.g == "map").forEach((c) =>
    mp.append(setColorRow(c)),
  );
  d.append(
    el(
      "details",
      { open: true },
      el("summary", { textContent: "colours" }),
      el("div", null, el("small", {
        className: "setnote",
        textContent:
          "leave a colour on auto to follow the theme. map colours paint the canvas.",
      })),
      el("b", { textContent: "interface" }),
      ui,
      el("b", { textContent: "map" }),
      mp,
      el("br"),
      themeBtn,
      el("button", {
        textContent: "reset all colours",
        onclick: () => {
          SET.colors = {};
          setSave();
          setApplyColors();
          setRedraw();
          rsettings();
        },
      }),
    ),
  );

  // key bindings
  const kb = el("div");
  ["tools", "editing", "map"].forEach((g) => {
    kb.append(el("b", { textContent: g }));
    KB_DEF.filter((a) => a.g == g).forEach((a) => kb.append(setKeyRow(a)));
  });
  d.append(
    el(
      "details",
      { open: true },
      el("summary", { textContent: "key bindings" }),
      el("div", null, el("small", {
        className: "setnote",
        textContent:
          "click change, then press the new key. escape cancels. a key already in use is swapped with the other action.",
      })),
      kb,
      el("button", {
        textContent: "reset all keys",
        onclick: () => {
          SET.keys = {};
          setSave();
          kbBuild();
          rsettings();
        },
      }),
      el("small", {
        className: "setnote",
        textContent:
          "fixed keys: escape cancel, enter finish, tab accept, space add point, delete remove, arrows pan.",
      }),
    ),
  );

  // layout
  const wlab = el("small", { textContent: SET.layout.width + " em" }),
    wr = el("input", {
      type: "range",
      min: 16,
      max: 48,
      step: 1,
      value: SET.layout.width,
      oninput: (e) => {
        SET.layout.width = +e.target.value;
        wlab.textContent = SET.layout.width + " em";
        setChanged();
      },
    });
  d.append(
    el(
      "details",
      { open: true },
      el("summary", { textContent: "layout" }),
      el("div", null,
        el("small", {
          className: "setnote",
          textContent:
            "sidebar, toolbar and panel layout apply on wide screens. the phone layout stays as it is.",
        }),
        setChoice(
          "sidebar",
          SET.layout.sidebar,
          [
            ["left", "left"],
            ["right", "right"],
            ["hidden", "hidden"],
          ],
          (v) => {
            SET.layout.sidebar = v;
            setChanged();
          },
        ),
        el(
          "div",
          { className: "setrow" },
          el("span", { className: "setlbl", textContent: "sidebar width" }),
          wr,
          wlab,
        ),
        setChoice(
          "panel side",
          SET.layout.panel,
          [
            ["right", "right"],
            ["left", "left"],
          ],
          (v) => {
            SET.layout.panel = v;
            setChanged();
          },
        ),
        setCheck("top toolbar", SET.layout.topbar, (v) => {
          SET.layout.topbar = v;
          setChanged();
        }),
        setCheck("status footer", SET.layout.footer, (v) => {
          SET.layout.footer = v;
          setChanged();
        }),
        el("button", {
          textContent: "reset layout",
          onclick: () => {
            SET.layout = Object.assign({}, SET_LAYOUT_DEF);
            setChanged();
            rsettings();
          },
        }),
      ),
    ),
  );

  d.append(
    el(
      "div",
      { className: "setrow" },
      el("small", {
        className: "setnote",
        textContent: "settings are saved on this device.",
      }),
      el("button", {
        textContent: "reset everything",
        onclick: () => {
          if (!confirm("reset every colour, key and layout setting?")) return;
          SET.colors = {};
          SET.keys = {};
          SET.layout = Object.assign({}, SET_LAYOUT_DEF);
          setSave();
          setApply();
          setResize();
          rsettings();
        },
      }),
    ),
  );
  $("pane").scrollTop = sc;
}

// apply saved preferences before the first map frame
kbBuild();
setApplyColors();
setApplyLayout();
