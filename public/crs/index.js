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

(() => {
  const defs = {};
  const pend = {};
  const cache = {};

  const man = [
    { id: "wgs84", name: "wgs 84 (osm)", path: "wgs84/wgs84.js" },
    { id: "nad83csrs", name: "nad83(csrs) v7", path: "nad83csrs/nad83csrs.js" },
    { id: "gda2020", name: "gda2020", path: "gda2020/gda2020.js" },
    { id: "cgcs2000", name: "cgcs2000", path: "cgcs2000/cgcs2000.js" },
    { id: "posgar2007", name: "posgar 2007", path: "posgar2007/posgar2007.js" },
  ];

  const add = (d) => {
    defs[d.id] = d;
  };

  const load = (id) => {
    if (defs[id]) return Promise.resolve(defs[id]);
    const m = man.find((x) => x.id == id);
    if (!m) return Promise.reject(new Error("unknown crs " + id));
    if (!pend[id])
      pend[id] = new Promise((ok, no) => {
        const s = document.createElement("script");
        s.src = "/crs/" + m.path;
        s.onload = () =>
          defs[id] ? ok(defs[id]) : no(new Error("bad crs file " + id));
        s.onerror = () => {
          delete pend[id];
          no(new Error("could not load " + id));
        };
        document.head.append(s);
      });
    return pend[id];
  };

  const fromWgs = (id, lat, lon, h, t) => {
    h = h || 0;
    const d = defs[id];
    if (!d || !d.tf) return [lat, lon, h];
    t = t || CRS.epoch();
    const w = CRS.ecef(CRS.ELL.wgs84, lat, lon, h);
    const v = CRS.helm(d.tf, w, t, false);
    return CRS.geod(CRS.ELL[d.ell], v[0], v[1], v[2]);
  };

  const toWgs = (id, lat, lon, h, t) => {
    h = h || 0;
    const d = defs[id];
    if (!d || !d.tf) return [lat, lon, h];
    t = t || CRS.epoch();
    const v = CRS.ecef(CRS.ELL[d.ell], lat, lon, h);
    const w = CRS.helm(d.tf, v, t, true);
    return CRS.geod(CRS.ELL.wgs84, w[0], w[1], w[2]);
  };

  const shift = (id, lat, lon, t) => {
    const g = fromWgs(id, lat, lon, 0, t);
    const e = CRS.ELL.wgs84;
    const e2 = e.f * (2 - e.f);
    const s = Math.sin(lat * CRS.R);
    const w = 1 - e2 * s * s;
    const m = (e.a * (1 - e2)) / Math.pow(w, 1.5);
    const n = e.a / Math.sqrt(w);
    const dl = ((((g[1] - lon + 180) % 360) + 360) % 360) - 180;
    return [dl * CRS.R * n * Math.cos(lat * CRS.R), (g[0] - lat) * CRS.R * m];
  };

  const inside = (id, lat, lon) => {
    const d = defs[id];
    if (!d || !d.area) return true;
    const a = d.area;
    return lat >= a[0] && lat <= a[2] && lon >= a[1] && lon <= a[3];
  };

  const projs = (id) => (defs[id] && defs[id].proj) || [];

  const zone = (p, lon) =>
    Math.max(p.z[0], Math.min(p.z[1], Math.round((lon - p.o) / p.w)));

  const mk = (id, p, z) => {
    const k = id + "/" + p.id + "/" + z;
    if (!cache[k])
      cache[k] = CRS.tm(
        CRS.ELL[defs[id].ell],
        p.k0,
        p.lat0 || 0,
        p.o + p.w * z,
        p.fe + (p.fz || 0) * z,
        p.fn || 0,
      );
    return cache[k];
  };

  const show = (sel, lat, lon, t) => {
    const g = fromWgs(sel.d, lat, lon, 0, t);
    if (sel.p == "geo")
      return { text: g[0].toFixed(7) + ", " + g[1].toFixed(7) };
    const p = projs(sel.d).find((x) => x.id == sel.p);
    if (!p) return { text: g[0].toFixed(7) + ", " + g[1].toFixed(7) };
    const z = zone(p, g[1]);
    const r = mk(sel.d, p, z).fwd(g[0], g[1]);
    return {
      zone: z,
      text:
        p.tag + " " + z + "  e " + r[0].toFixed(2) + "  n " + r[1].toFixed(2),
    };
  };

  const dms = (s) => {
    const parts = /[NSEW]/i.test(s)
      ? s.match(/[^NSEW]*[NSEW]/gi)
      : s.split(/[,;]/);
    if (!parts || parts.length != 2) return null;
    const v = parts.map((x) => {
      const k = x.match(/\d+(?:\.\d+)?/g);
      if (!k || k.length > 3) return null;
      const a = k.reduce((q, z, i) => q + Number(z) / Math.pow(60, i), 0);
      const neg = /^\s*-/.test(x) || /[SW]\s*$/i.test(x);
      const ax = /[NS]\s*$/i.test(x) ? 0 : /[EW]\s*$/i.test(x) ? 1 : -1;
      return { a: neg ? -a : a, ax };
    });
    if (!v[0] || !v[1]) return null;
    if (v[0].ax == 1 && v[1].ax == 0) v.reverse();
    else if (v[0].ax == v[1].ax && v[0].ax >= 0) return null;
    return [v[0].a, v[1].a];
  };

  const read = (sel, s, t, zhint) => {
    const sym = sel.p == "geo" && /[°'"′″NSEW]/i.test(s);
    const q = sym ? dms(String(s)) : null;
    if (sym && !q) return { err: "could not read coordinates" };
    const n =
      q ||
      (
        String(s)
          .replace(/^\s*[a-z]+\d*/i, " ")
          .match(/[-+]?\d+(?:\.\d+)?/g) || []
      ).map(Number);
    if (sel.p == "geo") {
      if (n.length < 2) return { err: "need lat, lon" };
      if (Math.abs(n[0]) > 90 || Math.abs(n[1]) > 180)
        return { err: "lat, lon out of range" };
      const w = toWgs(sel.d, n[0], n[1], 0, t);
      return { lat: w[0], lon: w[1] };
    }
    const p = projs(sel.d).find((x) => x.id == sel.p);
    if (!p) return { err: "no projection selected" };
    let z = zhint;
    let e;
    let nn;
    if (n.length >= 3) {
      z = n[0];
      e = n[1];
      nn = n[2];
    } else if (n.length == 2) {
      e = n[0];
      nn = n[1];
    } else return { err: "need zone, e, n" };
    if (!z || z < p.z[0] || z > p.z[1] || z != Math.round(z))
      return { err: "zone must be " + p.z[0] + " to " + p.z[1] };
    const g = mk(sel.d, p, z).inv(e, nn);
    const w = toWgs(sel.d, g[0], g[1], 0, t);
    return { lat: w[0], lon: w[1] };
  };

  Object.assign(CRS, {
    defs,
    man,
    add,
    load,
    fromWgs,
    toWgs,
    shift,
    inside,
    projs,
    zone,
    show,
    read,
  });
})();
