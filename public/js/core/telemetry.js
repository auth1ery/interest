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

// telemetry.js - telemetry and error reports

(function () {
  var KEY = "tm";
  var SRC = "/js/vendor/rollbar.min.js";
  var cfg = {};
  try {
    cfg = JSON.parse(document.getElementById("cfg").textContent);
  } catch (e) {}
  var box = document.getElementById("tc");
  var loaded = false;

  function get() {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }

  function set(v) {
    try {
      localStorage.setItem(KEY, v);
    } catch (e) {}
  }

  function enabled() {
    return get() !== "off";
  }

  function ready() {
    return window.Rollbar && typeof window.Rollbar.configure === "function";
  }

  function load() {
    if (loaded || !cfg.rb) return;
    loaded = true;
    window._rollbarConfig = {
      accessToken: cfg.rb,
      captureUncaught: true,
      captureUnhandledRejections: true,
      captureIp: false,
      captureEmail: false,
      captureUsername: false,
      autoInstrument: false,
      itemsPerMinute: 5,
      maxItems: 50,
      scrubFields: ["token", "access_token", "authorization", "code"],
      payload: {
        environment: location.hostname,
        client: { javascript: { code_version: cfg.ver || "unknown" } },
      },
      transform: function (data) {
        if (data.request) {
          // the oauth callback puts a one time authorization code in the query
          // string. errors can be reported before oauthReturn() removes it, so
          // only the path may leave the page.
          if (typeof data.request.url == "string")
            data.request.url = data.request.url.split(/[?#]/)[0];
          delete data.request.query_string;
        }
        if (data.client && data.client.javascript) {
          delete data.client.javascript.plugins;
        }
      },
    };
    var s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.onload = function () {
      if (!enabled() && ready()) window.Rollbar.configure({ enabled: false });
    };
    document.head.appendChild(s);
  }

  function apply() {
    var on = enabled();
    if (box) box.checked = on;
    if (on) {
      if (ready()) window.Rollbar.configure({ enabled: true });
      else load();
    } else if (ready()) {
      window.Rollbar.configure({ enabled: false });
    }
  }

  function choose(v) {
    set(v);
    apply();
    var n = document.getElementById("tm");
    if (n) n.remove();
  }

  function notice() {
    if (get() !== null || !cfg.rb) return;
    var d = document.createElement("div");
    d.id = "tm";
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-label", t("telemetry.aria"));
    var b = document.createElement("b");
    b.textContent = t("telemetry.title");
    var p = document.createElement("p");
    p.textContent = t("telemetry.body");
    var on = document.createElement("button");
    on.setAttribute("data-c", "on");
    on.textContent = t("telemetry.yes");
    var off = document.createElement("button");
    off.setAttribute("data-c", "off");
    off.textContent = t("telemetry.no");
    d.append(b, p, on, " ", off);
    d.addEventListener("click", function (e) {
      var c = e.target.getAttribute && e.target.getAttribute("data-c");
      if (c) choose(c);
    });
    document.body.appendChild(d);
  }

  if (box) {
    box.addEventListener("change", function () {
      choose(box.checked ? "on" : "off");
    });
  }

  apply();
  i18nWhenReady(notice);
})();
