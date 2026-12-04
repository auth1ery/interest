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
  id: "mgi",
  name: "mgi (austria)",
  base: "etrs89",
  ell: "bessel",
  epsg: 4312,
  area: [46.4, 9.53, 49.02, 17.17],
  acc: "about 1.5 m per epsg, seven parameters and no grid. the official grid gets to about 15 cm",
  src: "epsg 1619, mgi to etrs89, via etrs89 from wgs 84",
  note: "old austrian datum, still seen on cadastre and older maps.. so use at risk!",
  tf: {
    rev: true,
    conv: "pv",
    tx: 577.326,
    ty: 90.129,
    tz: 463.919,
    rx: 5137,
    ry: 1474,
    rz: 5297,
    s: 2423.2,
  },
  proj: [
    {
      id: "gk",
      tag: "gk",
      name: "austria gk zone (1 west, 2 central, 3 east)",
      o: 22 / 3,
      w: 3,
      z: [1, 3],
      k0: 1,
      fe: 0,
      fn: -5000000,
    },
    {
      id: "gkm",
      tag: "gkm",
      name: "austria gk m28, m31, m34 (zone 1, 2, 3)",
      o: 22 / 3,
      w: 3,
      z: [1, 3],
      k0: 1,
      fe: -150000,
      fz: 300000,
      fn: -5000000,
    },
  ],
});
