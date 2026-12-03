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

// util.js - tiny shared helpers: config, dom, escaping, time

// the worker puts the config in <script type="application/json" id="cfg">.
const C = (() => {
  try {
    return JSON.parse(document.getElementById("cfg").textContent);
  } catch (e) {
    return {
      cid: "",
      ll: null,
      web: "https://www.openstreetmap.org",
      api: "https://api.openstreetmap.org",
      tiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      ver: "dev",
      built: "",
    };
  }
})();

const $ = (i) => document.getElementById(i);

const el = (t, p, ...k) => {
  const e = document.createElement(t);
  if (p) Object.assign(e, p);
  e.append(...k);
  return e;
};

const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m],
  );

const has = (t) => {
  for (const k in t) return 1;
  return 0;
};

// status line, plus a toast on mobile where the status line is easy to miss.
// pass quiet=true for hints that should not pop up.
const msg = (s, quiet) => {
  $("st").textContent = s;
  if (!quiet && s && typeof toast == "function" && MOB()) toast(s);
};

// "3 days ago" from an iso timestamp ("" if it does not parse, which, hopefully not)
const ago = (iso) => {
  const t = Date.parse(iso);
  if (!isFinite(t)) return "";
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 90) return "just now";
  const m = s / 60;
  if (m < 90) return Math.round(m) + " min ago";
  const h = m / 60;
  if (h < 36) return Math.round(h) + " hours ago";
  const d = h / 24;
  if (d < 45) return Math.round(d) + " days ago";
  const mo = d / 30.44;
  if (mo < 24) return Math.round(mo) + " months ago";
  return Math.round(d / 365.25) + " years ago";
};

// "2025-06-01 12:00 utc"
const stamp = (iso) =>
  isFinite(Date.parse(iso))
    ? new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " utc"
    : "";
