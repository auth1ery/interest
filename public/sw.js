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

const CACHE = "interest-shell-v3";
const TILES = "interest-tiles-v1";
const MAX_TILES = 700;
const TILE_HOSTS = [
  "tile.openstreetmap.org",
  "services.arcgisonline.com",
  "clarity.maptiles.arcgis.com",
];

// the install step reads the page itself and caches every local file
self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const res = await fetch("/", { cache: "reload" });
      const html = await res.clone().text();
      await cache.put("/", res);
      const urls = new Set([
        "/locales/en.json",
        "/locales/es.json",
        "/locales/fr.json",
        "/locales/ja.json",
        "/locales/ru.json",
        "/js/core/i18n.js",
        "/manifest.webmanifest",
        "/icons/icon-192.png",
        "/icons/icon-512.png",
        "/crs/nad83csrs/nad83csrs.js",
        "/crs/gda2020/gda2020.js",
        "/crs/cgcs2000/cgcs2000.js",
        "/crs/posgar2007/posgar2007.js",
        "/crs/wgs84/wgs84.js",
        "/crs/etrs89/etrs89.js",
        "/crs/ch1903plus/ch1903plus.js",
        "/crs/mgi/mgi.js",
        "/crs/arc1960/arc1960.js",
      ]);
      for (const m of html.matchAll(/(?:src|href)="(\/[^"?#]+)"/g))
        urls.add(m[1]);
      await Promise.all(
        [...urls].map((u) =>
          cache.add(new Request(u, { cache: "reload" })).catch(() => {}),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith("interest-") && k != CACHE && k != TILES)
          await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

// try the network, but give up after ms and use the cache
function networkFirst(req, key, ms) {
  return new Promise((resolve) => {
    let settled = false;
    const fromCache = async () => {
      const hit = await caches.match(key || req, { ignoreSearch: false });
      if (hit) return hit;
      return null;
    };
    const timer = setTimeout(async () => {
      const hit = await fromCache();
      if (hit && !settled) {
        settled = true;
        resolve(hit);
      }
    }, ms);
    fetch(req)
      .then(async (res) => {
        clearTimeout(timer);
        // 200 only: a 206 range response cannot be stored, and put() would
        // reject on it
        if (res.status == 200 && req.method == "GET") {
          const copy = res.clone();
          caches
            .open(CACHE)
            .then((c) => c.put(key || req, copy))
            .catch(() => {});
        }
        if (!settled) {
          settled = true;
          resolve(res);
        }
      })
      .catch(async () => {
        clearTimeout(timer);
        const hit = await fromCache();
        if (!settled) {
          settled = true;
          resolve(hit || Response.error());
        }
      });
  });
}

let trimming = false;

async function trimTiles(cache) {
  if (trimming) return;
  trimming = true;
  try {
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - MAX_TILES; i++)
      await cache.delete(keys[i]);
  } finally {
    trimming = false;
  }
}

async function tile(req) {
  const cache = await caches.open(TILES);
  const hit = await cache.match(req);
  if (hit) {
    const dt = Date.parse(hit.headers.get("date") || "");
    if (!dt || Date.now() - dt < 86400000) return hit;
  }
  const net = fetch(req)
    .then((res) => {
      // only keep real, readable tiles: opaque responses cost a lot of quota!!
      if (res.status == 200 && res.type == "cors") {
        cache.put(req, res.clone()).then(() => trimTiles(cache));
      }
      return res;
    })
    .catch(() => null);
  if (hit) {
    net.catch(() => {});
    return hit;
  }
  return (await net) || Response.error();
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method != "GET") return;
  const u = new URL(req.url);
  // blob: urls (mapillary images, camera photos, mp3 radio) cannot be cached
  // by the cache api and are not requests for this origin's files
  if (u.protocol != "https:" && u.protocol != "http:") return;

  if (TILE_HOSTS.includes(u.hostname)) {
    e.respondWith(tile(req));
    return;
  }
  if (u.origin != self.location.origin) return;

  if (req.mode == "navigate") {
    e.respondWith(
      u.search
        ? fetch(req).catch(() => caches.match("/"))
        : networkFirst(req, "/", 4000),
    );
    return;
  }
  e.respondWith(networkFirst(req, null, 3000));
});
