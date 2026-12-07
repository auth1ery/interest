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

import template from "./index.html";

const WEB = "https://www.openstreetmap.org";
const API = "https://api.openstreetmap.org";
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const VER = typeof APP_VERSION !== "undefined" ? APP_VERSION : "dev";
const BUILT = typeof BUILD_TIME !== "undefined" ? BUILD_TIME : "";

// one mistyped env var must not take the page down: fall back to the built in
// host when an override does not parse as a url
const org = (v, d) => {
  try {
    return new URL(v).origin;
  } catch (e) {
    return new URL(d).origin;
  }
};

async function makeEtag(input) {
  const buf = await crypto.subtle.digest(
    "SHA-1",
    new TextEncoder().encode(input),
  );
  const hex = [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `"${hex}"`;
}

export default {
  async fetch(req, env) {
    const start = performance.now();
    const u = new URL(req.url);

    // wrangler.toml has run_worker_first = ["/"], so normally only "/" lands
    // here and css/js/icons/sw.js are served straight from public/. this is
    // the safety net for older wrangler versions or run_worker_first = true.
    if (u.pathname !== "/") {
      if (env.ASSETS) return env.ASSETS.fetch(req);
      return new Response("not found", { status: 404 });
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      return new Response("method not allowed", { status: 405 });
    }

    const web = env.OSM_WEB || WEB;
    const api = env.OSM_API || API;
    const tiles = env.OSM_TILES || TILES;
    const ovu = env.OVERPASS_URL || "https://overpass-api.de/api/interpreter";
    const cf = req.cf || {};
    // 0 is a real coordinate (the equator, greenwich), so check presence
    const ll =
      cf.latitude != null && cf.longitude != null
        ? [+cf.latitude, +cf.longitude]
        : null;

    // the page reads this with JSON.parse (see util.js). a json script block
    // is data, not code, so the csp does not need a nonce for it.
    // "<" is escaped so nothing in here can close the script tag.
    const cfg = JSON.stringify({
      cid: env.OSM_CLIENT_ID || "",
      ll,
      web,
      api,
      tiles,
      ver: VER,
      built: BUILT,
      rb: env.ROLLBAR_TOKEN || "",
      mt: env.MAPILLARY_TOKEN || "",
      op: ovu,
    }).replace(/</g, "\\u003c");
    const body = template.replace("__CFG__", () => cfg);

    const etag = await makeEtag(body);
    const timing = () => `edge;dur=${(performance.now() - start).toFixed(2)}`;

    if (req.headers.get("if-none-match") === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          etag,
          "cache-control": "no-cache",
          "server-timing": timing(),
        },
      });
    }

    const csp = [
      "default-src 'none'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' https: data:",
      "media-src 'self' blob: https:",
      `connect-src 'self' ${org(api, API)} ${org(web, WEB)} ${org(ovu, "https://overpass-api.de/api/interpreter")} https://graph.mapillary.com https://nominatim.openstreetmap.org https://taginfo.openstreetmap.org https://api.rollbar.com https://osmlab.github.io https://tiles.versatiles.org`,
      "manifest-src 'self'",
      "worker-src 'self'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join("; ");

    return new Response(body, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy": csp,
        "cache-control": "no-cache",
        etag,
        "server-timing": timing(),
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "permissions-policy": "geolocation=(self), camera=(), microphone=()",
      },
    });
  },
};
