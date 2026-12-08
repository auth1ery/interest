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

// state.js - global app state, canvas, view, projection math (ew, math?!)

// drag is the pointerId of the swipe handle being dragged, or -1 when idle.
// do not use 0 for idle: firefox gives the mouse pointerId 0.
const SW = { on: false, src: "esri", x: 0.5, drag: -1 };

const okTms = (v) =>
  /^https:\/\/\S+$/.test(v) &&
  v.includes("{z}") &&
  v.includes("{x}") &&
  (v.includes("{y}") || v.includes("{-y}"));

const bgc = (s) =>
  s == "none" ? (dark ? "#000" : "#fff") : s == "osm" ? "#f2efe9" : "#222";

const c = $("m"),
  g = c.getContext("2d", { alpha: false });

let CW = 0,
  CH = 0,
  raf = 0,
  dark = false,
  dm = false;

let DPR = 1;

const V = { x: 0.5, y: 0.5, z: 2 };

const nodes = new Map(),
  ways = new Map(),
  rel = new Set(),
  notes = new Map(),
  trk = new Map(),
  lines = [];

const done = new Set(),
  jq = [],
  hist = [],
  redoS = [],
  P = { c: 0, m: 0, d: 0 },
  L = { d: 1, n: 1, t: 0 };

let act = 0,
  hold = 0,
  dcount = 0,
  rt = 0,
  nt = 0,
  sel = null,
  tool = "sel",
  draft = [],
  pnote = null,
  nid = -1,
  BV = 0,
  cs = 0,
  upBusy = 0,
  view = "sel",
  clip = null,
  mouse = null,
  lastClick = null,
  cmt = localStorage.getItem("cm") || "",
  srcv = localStorage.getItem("sv") || "",
  BR = 1,
  WF = false,
  moveObj = null,
  OFFS = {};

let tok = localStorage.getItem("tk") || "",
  user = localStorage.getItem("un") || "",
  src = localStorage.getItem("bg") || "osm";

let ppick = 0,
  hov = null,
  hk = "",
  // tag editor layout, kept in its own key. older builds wrote it to "tm",
  // which telemetry also uses for the error report opt out, so switching to
  // the text editor silently turned reports back on.
  tmode = (() => {
    try {
      const v = localStorage.getItem("tgm");
      if (v == "rows" || v == "text") return v;
      const old = localStorage.getItem("tm");
      if (old == "rows" || old == "text") {
        localStorage.setItem("tgm", old);
        return old;
      }
    } catch (e) {}
    return "rows";
  })();

let RV = 0,
  batching = 0,
  READY = 0;

const imgUsed = new Set();

const rels = new Map(),
  store = (k) => (k == "n" ? nodes : k == "w" ? ways : rels);

const X = (lon) => (lon + 180) / 360;

const Y = (lat) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};

const LON = (x) => x * 360 - 180;

const LAT = (y) =>
  (180 / Math.PI) * Math.atan(Math.sinh(Math.PI - 2 * Math.PI * y));

const SC = () => 256 * Math.pow(2, V.z);

const clampV = () => {
  // z arrives from the url hash as well, and a nonsense zoom there (z99) would
  // leave the tile loop with astronomical sizes
  V.z = Math.min(21, Math.max(2, V.z));
  V.y = Math.min(0.999, Math.max(0.001, V.y));
  V.x = Math.min(1, Math.max(0, V.x));
};

const s2u = (x, y) => {
  const S = SC();
  return [V.x + (x - CW / 2) / S, V.y + (y - CH / 2) / S];
};

const u2s = (u, v) => {
  const S = SC();
  return [(u - V.x) * S + CW / 2, (v - V.y) * S + CH / 2];
};
