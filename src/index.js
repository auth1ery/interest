import html from "../dist/index.html";

const WEB = "https://www.openstreetmap.org";
const API = "https://api.openstreetmap.org";
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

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

    if (u.pathname === "/favicon.ico")
      return new Response(null, { status: 204 });
    if (u.pathname !== "/") return new Response("not found", { status: 404 });
    if (req.method !== "GET" && req.method !== "HEAD") {
      return new Response("method not allowed", { status: 405 });
    }

    const web = env.OSM_WEB || WEB;
    const api = env.OSM_API || API;
    const tiles = env.OSM_TILES || TILES;
    const cf = req.cf || {};
    const ll =
      cf.latitude && cf.longitude ? [+cf.latitude, +cf.longitude] : null;

    const baseBody = html
      .replace("__CID__", () => JSON.stringify(env.OSM_CLIENT_ID || ""))
      .replace("__LL__", () => JSON.stringify(ll))
      .replace("__WEB__", () => JSON.stringify(web))
      .replace("__API__", () => JSON.stringify(api))
      .replace("__TILES__", () => JSON.stringify(tiles));

    const etag = await makeEtag(baseBody);

    if (req.headers.get("if-none-match") === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          etag,
          "cache-control": "no-cache",
          "server-timing": `edge;dur=${(performance.now() - start).toFixed(2)}`,
        },
      });
    }

    const nonce = crypto.randomUUID().replaceAll("-", "");
    const body = baseBody.replaceAll("__NONCE__", nonce);

    const csp = [
      "default-src 'none'",
      `script-src 'nonce-${nonce}'`,
      `style-src 'nonce-${nonce}'`,
      `img-src ${new URL(tiles).origin} https://services.arcgisonline.com`,
      `connect-src ${new URL(api).origin} ${new URL(web).origin} https://nominatim.openstreetmap.org`,
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
      `connect-src ${new URL(api).origin} ${new URL(web).origin} https://nominatim.openstreetmap.org https://taginfo.openstreetmap.org`,
    ].join("; ");

    return new Response(body, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy": csp,
        "cache-control": "no-cache",
        etag,
        "server-timing": `edge;dur=${(performance.now() - start).toFixed(2)}`,
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "permissions-policy": "geolocation=(self), camera=(), microphone=()",
      },
    });
  },
};
