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

CRS.add({
  id: "etrs89",
  name: "etrs89 / rgf93 / sweref99 / euref-fin",
  aka: "euref89 (norway), rgf93 (france), sweref99 (sweden), euref-fin (finland), rdn2008 (italy), pl-etrf2000 (poland), etrs89 (spain, portugal, austria)",
  ell: "grs80",
  epsg: 4258,
  area: [33.26, -16.1, 84.73, 38.01],
  acc: "national realizations agree with etrs89 to about 1 to 2 cm",
  src: "epsg 8405, itrf2014 to etrf2000, euref",
  note: "fixed to the eurasian plate, so the offset from wgs 84 grows about 2.5 cm per year",
  tf: {
    conv: "pv",
    t0: 2010,
    tx: 0.0547,
    ty: 0.0522,
    tz: -0.0741,
    rx: 1.701,
    ry: 10.29,
    rz: -16.632,
    s: 2.12,
    dtx: 0.0001,
    dty: 0.0001,
    dtz: -0.0019,
    drx: 0.081,
    dry: 0.49,
    drz: -0.792,
    ds: 0.11,
  },
  proj: [
    {
      id: "utm",
      tag: "utm",
      name: "utm zone (26 to 38 n)",
      o: -183,
      w: 6,
      z: [26, 38],
      k0: 0.9996,
      fe: 500000,
      fn: 0,
    },
    {
      id: "l93",
      kind: "lcc",
      tag: "lambert93",
      name: "lambert-93, france (epsg 2154)",
      lat1: 49,
      lat2: 44,
      lat0: 46.5,
      lon0: 3,
      fe: 700000,
      fn: 6600000,
    },
    {
      id: "sweref",
      tag: "sweref99tm",
      name: "sweref 99 tm, sweden (epsg 3006)",
      lon0: 15,
      k0: 0.9996,
      fe: 500000,
      fn: 0,
    },
    {
      id: "fin",
      tag: "tm35fin",
      name: "etrs-tm35fin, finland (epsg 3067)",
      lon0: 27,
      k0: 0.9996,
      fe: 500000,
      fn: 0,
    },
    {
      id: "pl92",
      tag: "pl1992",
      name: "pl-1992, poland (epsg 2180)",
      lon0: 19,
      k0: 0.9993,
      fe: 500000,
      fn: -5300000,
    },
    {
      id: "pl00",
      tag: "pl2000",
      name: "pl-2000 zone (5 to 8), poland",
      o: 0,
      w: 3,
      z: [5, 8],
      k0: 0.999923,
      fe: 500000,
      fz: 1000000,
      fn: 0,
    },
    {
      id: "pt",
      tag: "pttm06",
      name: "pt-tm06, portugal (epsg 3763)",
      lat0: 39.6682583333333,
      lon0: -8.13310833333333,
      k0: 1,
      fe: 0,
      fn: 0,
    },
    {
      id: "atl",
      kind: "lcc",
      tag: "atlambert",
      name: "austria lambert (epsg 3416)",
      lat1: 49,
      lat2: 46,
      lat0: 47.5,
      lon0: 40 / 3,
      fe: 400000,
      fn: 400000,
    },
  ],
});
