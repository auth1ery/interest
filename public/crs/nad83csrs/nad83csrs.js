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
  id: "nad83csrs",
  name: "nad83(csrs) v7",
  ell: "grs80",
  area: [38.21, -141.01, 86.46, -40.73],
  src: "epsg 8265, itrf2014 to nad83(csrs)v7, natural resources canada",
  note: "plate-fixed at epoch 2010.0. offset from wgs 84 grows about 2 cm per year",
  tf: {
    conv: "pv",
    t0: 2010,
    tx: 1.0053,
    ty: -1.90921,
    tz: -0.54157,
    rx: -26.78138,
    ry: 0.42027,
    rz: -10.93206,
    s: 0.36891,
    dtx: 0.00079,
    dty: -0.0006,
    dtz: -0.00144,
    drx: -0.06667,
    dry: 0.75744,
    drz: 0.05133,
    ds: -0.07201,
  },
  proj: [
    {
      id: "utm",
      tag: "utm",
      name: "utm zone (7 to 22 n)",
      o: -183,
      w: 6,
      z: [7, 22],
      k0: 0.9996,
      fe: 500000,
      fn: 0,
    },
  ],
});
