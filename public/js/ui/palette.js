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

// palette.js - command palette (ctrl+k)

const PAL = { box: null, inp: null, list: null, items: [], i: 0, on: 0 };

const palRecent = () => {
  try {
    const r = JSON.parse(localStorage.getItem("pr") || "[]");
    return Array.isArray(r) ? r : [];
  } catch (e) {
    return [];
  }
};

function palFz(q, s) {
  s = s.toLowerCase();
  let sc = 0,
    p = -1,
    run = 0;
  for (const ch of q) {
    const j = s.indexOf(ch, p + 1);
    if (j < 0) return null;
    run = j == p + 1 ? run + 1 : 0;
    sc +=
      1 +
      run * 2 +
      (j == 0 || " :/".includes(s[j - 1]) ? 3 : 0) -
      (j - p - 1) * 0.1;
    p = j;
  }
  return sc - s.length * 0.02;
}

function palScore(q, cmd) {
  let t = 0;
  for (const w of q.toLowerCase().split(/\s+/).filter(Boolean)) {
    const s = palFz(w, cmd.n + " " + cmd.h);
    if (s === null) return null;
    t += s;
  }
  return t + cmd.w;
}

function palCmds() {
  const r = [],
    add = (n, h, f, w = 0) => r.push({ n, h, f, w });
  ops().forEach(([l, f]) => add(l, "selection", f, 5));
  [
    ["point", "1", "node"],
    ["line", "2", "way"],
    ["area", "3", "area"],
    ["rectangle", "4", "rect"],
    ["circle", "5", "circle"],
    ["note", "n", "note"],
  ].forEach(([l, h, t]) => add("tool: " + l, h, () => toolToggle(t)));
  add("tool: select", "esc", () => setTool("sel"));
  add("measure", "k", measToggle);
  add("undo", "ctrl+z", undo);
  add("redo", "ctrl+shift+z", redo);
  add("save and review changes", "ctrl+s", acts.save);
  add("choose preset", "p", openPick);
  add("zoom to selection", "z", zoomSel);
  add("my location", "", locate);
  add("copy link to this view", "", acts.link);
  add("toggle units (metric, imperial)", "", acts.units);
  add("show changes on map", "", () => {
    DIFF.on ^= 1;
    draw();
  });
  add("issues: check my edits", "", () => {
    vrun(0);
    openPane("vl");
  });
  add("issues: check all loaded data", "", () => {
    vrun(1);
    openPane("vl");
  });
  add("dataScript: editor", "", () => {
    DSUI.tab = "edit";
    openPane("sc");
  });
  add("dataScript: documentation", "", () => {
    DSUI.tab = "docs";
    openPane("sc");
    rscript();
  });
  add("imagery panel", "b", () => openPane("bg"));
  add("data panel", "f", () => openPane("dt"));
  add("help", "h", () => openPane("hl"));
  add("tutorial: guided walkthrough", "", tutOpen);
  add("menu", "", () => openPane("st"));
  add("mailman: inbox", "", () => openPane("ml"));
  add("cycle theme (auto, light, dark)", "", acts.theme);
  add("settings: colours, keys, layout", "", () => openPane("set"));
  add(tok ? "logout" : "login", "", acts.login);
  add("imagery: reload tiles", "", tilesRetry);
  add("gpx: load file", "", () => $("gf").click());
  add("gpx: clear all", "", () => $("gc").click());
  add("find in loaded data", "", () => openPane("fd"));
  add("copy geometry", "", copyGeom);
  add("paste geometry at cursor", "", pasteGeom);
  add("paste tags (only missing)", "", () => pasteTags(1));
  add("export changes as .osc", "", exportOsc);
  add("import .osc file", "", pickOsc);
  add("imagery: browse catalogue", "", () => openPane("bg"));
  add("toggle closed notes", "", () => $("lc").click());
  add("toggle sharp tiles (hi-dpi)", "", () => $("rt").click());
  add("loupe: toggle", "", lpToggle);
  Object.keys(SRC).forEach((k) =>
    add("imagery: " + SRC[k].n, "", () => {
      src = k;
      bgInit();
    }),
  );
  [
    ["labels", "ll"],
    ["oneway arrows", "la"],
    ["osm data", "ld"],
    ["notes", "ln"],
    ["public gps traces", "lt"],
    ["wireframe", "wf"],
  ].forEach(([n, id]) => add("toggle " + n, "", () => $(id).click()));
  dsSaved().forEach((s) => add("script: " + s.n, "run", () => dsRunUI(s.c)));
  return r;
}

function palRender() {
  const q = PAL.inp.value.trim(),
    rc = palRecent(),
    ri = (c) => (rc.indexOf(c.n) < 0 ? 99 : rc.indexOf(c.n));
  let items = palCmds();
  if (q) {
    items = items
      .map((c) => [c, palScore(q, c)])
      .filter((x) => x[1] !== null)
      .sort((a, b) => b[1] - a[1])
      .map((x) => x[0]);
    const m = q.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
    if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180)
      items.unshift({
        n: "go to " + m[1] + ", " + m[2],
        h: "",
        w: 0,
        f: () => jump(+m[1], +m[2], Math.max(V.z, 17)),
      });
    const o = q.match(
      /^(?:https?:\/\/(?:www\.)?openstreetmap\.org\/)?(node|way|relation|n|w|r)\/?\s*(\d+)/i,
    );
    if (o) {
      const ty = { n: "node", w: "way", r: "relation" }[o[1][0].toLowerCase()];
      items.unshift({
        n: "go to " + ty + " " + o[2],
        h: "",
        w: 0,
        f: () => goObj(ty, +o[2], el("div"), true),
      });
    }
  } else items.sort((a, b) => b.w - a.w || ri(a) - ri(b));
  PAL.items = items.slice(0, 14);
  PAL.i = 0;
  PAL.list.textContent = "";
  PAL.items.forEach((cmd, i) =>
    PAL.list.append(
      el(
        "div",
        { className: i ? "" : "on", onclick: () => palRun(cmd) },
        cmd.n,
        cmd.h ? el("small", { textContent: "  " + cmd.h }) : "",
      ),
    ),
  );
}

function palMark() {
  [...PAL.list.children].forEach((e, i) => {
    e.className = i == PAL.i ? "on" : "";
    if (i == PAL.i) e.scrollIntoView({ block: "nearest" });
  });
}

function palClose() {
  PAL.on = 0;
  PAL.box.hidden = true;
}

function palOpen() {
  PAL.on = 1;
  PAL.box.hidden = false;
  PAL.inp.value = "";
  palRender();
  PAL.inp.focus();
}

function palRun(cmd) {
  if (!cmd) return;
  const rc = palRecent().filter((n) => n != cmd.n);
  rc.unshift(cmd.n);
  // never let remembering a command stop the command itself
  try {
    localStorage.setItem("pr", JSON.stringify(rc.slice(0, 8)));
  } catch (e) {}
  palClose();
  setTimeout(cmd.f, 0);
}

PAL.inp = el("input", {
  id: "pali",
  placeholder: "type a command, or lat, lon",
  autocomplete: "off",
  spellcheck: false,
});

PAL.list = el("div", { id: "pall" });

PAL.box = el("div", { id: "pal", hidden: true }, PAL.inp, PAL.list);

document.body.append(PAL.box);

PAL.inp.oninput = palRender;

PAL.inp.onkeydown = (e) => {
  if (e.key == "ArrowDown") {
    e.preventDefault();
    PAL.i = Math.min(PAL.i + 1, PAL.items.length - 1);
    palMark();
  } else if (e.key == "ArrowUp") {
    e.preventDefault();
    PAL.i = Math.max(PAL.i - 1, 0);
    palMark();
  } else if (e.key == "Enter") {
    e.preventDefault();
    palRun(PAL.items[PAL.i]);
  } else if (e.key == "Escape") {
    e.preventDefault();
    palClose();
  }
};

addEventListener(
  "keydown",
  (e) => {
    if (!READY) return;
    // the palette shortcut is bindable, so ask the settings key map. a plain
    // key binding must not swallow normal typing in a field; chords still do.
    if (typeof kbMatch == "function" && kbMatch(e) == "palette") {
      if (
        !PAL.on &&
        /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) &&
        !(e.ctrlKey || e.metaKey || e.altKey)
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      if (PAL.on) palClose();
      else palOpen();
    }
  },
  true,
);

document.addEventListener(
  "pointerdown",
  (e) => {
    if (PAL.on && !PAL.box.contains(e.target)) palClose();
  },
  true,
);
