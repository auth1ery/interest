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

const CRS = (() => {
  const R = Math.PI / 180;
  const MAS = R / 3600000;

  const ELL = {
    wgs84: { a: 6378137, f: 1 / 298.257223563 },
    grs80: { a: 6378137, f: 1 / 298.257222101 },
  };

  const epoch = (d) => {
    d = d || new Date();
    const y = d.getUTCFullYear();
    const a = Date.UTC(y, 0, 1);
    return y + (d - a) / (Date.UTC(y + 1, 0, 1) - a);
  };

  const ecef = (e, lat, lon, h) => {
    const e2 = e.f * (2 - e.f);
    const s = Math.sin(lat * R);
    const c = Math.cos(lat * R);
    const n = e.a / Math.sqrt(1 - e2 * s * s);
    return [
      (n + h) * c * Math.cos(lon * R),
      (n + h) * c * Math.sin(lon * R),
      (n * (1 - e2) + h) * s,
    ];
  };

  const geod = (e, x, y, z) => {
    const e2 = e.f * (2 - e.f);
    const p = Math.hypot(x, y);
    let lat = Math.atan2(z, p * (1 - e2));
    for (let i = 0; i < 12; i++) {
      const s = Math.sin(lat);
      const n = e.a / Math.sqrt(1 - e2 * s * s);
      const nl = Math.atan2(z + e2 * n * s, p);
      const done = Math.abs(nl - lat) < 1e-14;
      lat = nl;
      if (done) break;
    }
    const s = Math.sin(lat);
    const h = p * Math.cos(lat) + z * s - e.a * Math.sqrt(1 - e2 * s * s);
    return [lat / R, Math.atan2(y, x) / R, h];
  };

  const hp = (p, t) => {
    const d = t - p.t0;
    const g = p.conv == "cf" ? -1 : 1;
    const v = (k) => (p[k] || 0) + (p["d" + k] || 0) * d;
    return {
      T: [v("tx"), v("ty"), v("tz")],
      r: [v("rx") * MAS * g, v("ry") * MAS * g, v("rz") * MAS * g],
      s: 1 + v("s") * 1e-9,
    };
  };

  const mat = (q) => {
    const [x, y, z] = q.r;
    const s = q.s;
    return [
      [s, -s * z, s * y],
      [s * z, s, -s * x],
      [-s * y, s * x, s],
    ];
  };

  const inv3 = (m) => {
    const [[a, b, c], [d, e, f], [g, h, i]] = m;
    const A = e * i - f * h;
    const B = c * h - b * i;
    const C = b * f - c * e;
    const D = f * g - d * i;
    const E = a * i - c * g;
    const F = c * d - a * f;
    const G = d * h - e * g;
    const H = b * g - a * h;
    const I = a * e - b * d;
    const k = 1 / (a * A + b * D + c * G);
    return [
      [A * k, B * k, C * k],
      [D * k, E * k, F * k],
      [G * k, H * k, I * k],
    ];
  };

  const helm = (p, v, t, back) => {
    const q = hp(p, t);
    const m = mat(q);
    if (!back)
      return [0, 1, 2].map(
        (i) => q.T[i] + m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2],
      );
    const w = [v[0] - q.T[0], v[1] - q.T[1], v[2] - q.T[2]];
    const n = inv3(m);
    return [0, 1, 2].map(
      (i) => n[i][0] * w[0] + n[i][1] * w[1] + n[i][2] * w[2],
    );
  };

  const tm = (e, k0, lat0, lon0, fe, fn) => {
    const n = e.f / (2 - e.f);
    const n2 = n * n;
    const n3 = n2 * n;
    const n4 = n2 * n2;
    const n5 = n4 * n;
    const n6 = n3 * n3;
    const es = Math.sqrt(e.f * (2 - e.f));
    const e2 = es * es;
    const A = (e.a / (1 + n)) * (1 + n2 / 4 + n4 / 64 + n6 / 256);
    const al = [
      n / 2 -
        (2 / 3) * n2 +
        (5 / 16) * n3 +
        (41 / 180) * n4 -
        (127 / 288) * n5 +
        (7891 / 37800) * n6,
      (13 / 48) * n2 -
        (3 / 5) * n3 +
        (557 / 1440) * n4 +
        (281 / 630) * n5 -
        (1983433 / 1935360) * n6,
      (61 / 240) * n3 -
        (103 / 140) * n4 +
        (15061 / 26880) * n5 +
        (167603 / 181440) * n6,
      (49561 / 161280) * n4 - (179 / 168) * n5 + (6601661 / 7257600) * n6,
      (34729 / 80640) * n5 - (3418889 / 1995840) * n6,
      (212378941 / 319334400) * n6,
    ];
    const be = [
      n / 2 -
        (2 / 3) * n2 +
        (37 / 96) * n3 -
        (1 / 360) * n4 -
        (81 / 512) * n5 +
        (96199 / 604800) * n6,
      (1 / 48) * n2 +
        (1 / 15) * n3 -
        (437 / 1440) * n4 +
        (46 / 105) * n5 -
        (1118711 / 3870720) * n6,
      (17 / 480) * n3 -
        (37 / 840) * n4 -
        (209 / 4480) * n5 +
        (5569 / 90720) * n6,
      (4397 / 161280) * n4 - (11 / 504) * n5 - (830251 / 7257600) * n6,
      (4583 / 161280) * n5 - (108847 / 3991680) * n6,
      (20648693 / 638668800) * n6,
    ]; // i love mathing!

    const sig = (t) =>
      Math.sinh(es * Math.atanh((es * t) / Math.sqrt(1 + t * t)));

    const tp = (t) => {
      const s = sig(t);
      return t * Math.sqrt(1 + s * s) - s * Math.sqrt(1 + t * t);
    };

    const fw = (lat, dl) => {
      const t = tp(Math.tan(lat));
      const cl = Math.cos(dl);
      const xp = Math.atan2(t, cl);
      const ep = Math.asinh(Math.sin(dl) / Math.hypot(t, cl));
      let xi = xp;
      let eta = ep;
      for (let j = 1; j <= 6; j++) {
        xi += al[j - 1] * Math.sin(2 * j * xp) * Math.cosh(2 * j * ep);
        eta += al[j - 1] * Math.cos(2 * j * xp) * Math.sinh(2 * j * ep);
      }
      return [xi, eta];
    };

    const xi0 =
      Math.abs(lat0) >= 90
        ? (Math.sign(lat0) * Math.PI) / 2
        : fw(lat0 * R, 0)[0];

    const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

    return {
      fwd: (lat, lon) => {
        const [xi, eta] = fw(lat * R, wrap(lon - lon0) * R);
        return [fe + k0 * A * eta, fn + k0 * A * (xi - xi0)];
      },
      inv: (x, y) => {
        const xi = (y - fn) / (k0 * A) + xi0;
        const eta = (x - fe) / (k0 * A);
        let xp = xi;
        let ep = eta;
        for (let j = 1; j <= 6; j++) {
          xp -= be[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
          ep -= be[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
        }
        const chi = Math.asin(Math.sin(xp) / Math.cosh(ep));
        const target = Math.tan(chi);
        let t = target;
        for (let i = 0; i < 8; i++) {
          const ti = tp(t);
          const d =
            ((target - ti) / Math.sqrt(1 + ti * ti)) *
            ((1 + (1 - e2) * t * t) / ((1 - e2) * Math.sqrt(1 + t * t)));
          t += d;
          if (Math.abs(d) < 1e-14) break;
        }
        const lam = Math.atan2(Math.sinh(ep), Math.cos(xp));
        return [Math.atan(t) / R, wrap(lon0 + lam / R)];
      },
    };
  };

  return { R, ELL, epoch, ecef, geod, helm, tm };
})();
