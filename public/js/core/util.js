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

// a fetch that never settles holds one of the browser's few connections to a
// host for the rest of the session. use this for one-shot reads; requests that
// may legitimately take a long time (uploads) must keep their own policy.
const fetchTimeout = (ms) =>
  typeof AbortSignal != "undefined" && AbortSignal.timeout
    ? { signal: AbortSignal.timeout(ms) }
    : {};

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

const BAD = /fail|error|required|too long|bad tag|conflict|first/i;

const msg = (s, quiet) => {
  $("st").textContent = s;
  if (quiet || !s || typeof toast != "function") return;
  if (MOB()) toast(s);
  else if (BAD.test(s)) toast(s, 6000);
};

const ago = (iso) => {
  const t = Date.parse(iso);
  if (!isFinite(t)) return "";
  const s = Math.max(0, (Date.now() - t) / 1000),
    u = (n, w) => n + " " + w + (n == 1 ? "" : "s") + " ago";
  if (s < 90) return "just now";
  const m = s / 60;
  if (m < 90) return Math.round(m) + " min ago";
  const h = m / 60;
  if (h < 36) return u(Math.round(h), "hour");
  const d = h / 24;
  if (d < 45) return u(Math.round(d), "day");
  const mo = d / 30.44;
  if (mo < 24) return u(Math.round(mo), "month");
  return u(Math.round(d / 365.25), "year");
};

const copyText = async (s) => {
  try {
    await navigator.clipboard.writeText(s);
    msg("copied " + (s.length > 60 ? s.slice(0, 57) + "..." : s), true);
    return true;
  } catch (e) {
    msg("copy failed");
    return false;
  }
};

function askNum(label, key, def) {
  return new Promise((res) => {
    const old = $("ask");
    if (old) old.remove();
    const last = localStorage.getItem("ak:" + key),
      inp = el("input", {
        size: 8,
        value: last != null ? last : def,
        inputMode: "decimal",
      }),
      done = (v) => {
        box.remove();
        res(v);
      },
      go = () => {
        const n = parseFloat(inp.value);
        if (!isFinite(n)) {
          done(null);
          return;
        }
        try {
          localStorage.setItem("ak:" + key, inp.value);
        } catch (e) {}
        done(n);
      },
      box = el(
        "div",
        { id: "ask" },
        label + " ",
        inp,
        el("button", { textContent: "ok", onclick: go }),
        el("button", { textContent: "cancel", onclick: () => done(null) }),
      );
    inp.onkeydown = (e) => {
      if (e.key == "Enter") {
        e.preventDefault();
        go();
      } else if (e.key == "Escape") {
        e.preventDefault();
        done(null);
      }
    };
    document.body.append(box);
    inp.focus();
    inp.select();
  });
}

// "2025-06-01 12:00 utc"
const stamp = (iso) =>
  isFinite(Date.parse(iso))
    ? new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " utc"
    : "";
