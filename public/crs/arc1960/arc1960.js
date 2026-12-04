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
  id: "arc1960",
  name: "arc 1960 (east africa)",
  ell: "clarke1880",
  epsg: 4210,
  area: [-11.75, 28.85, 4.63, 41.91],
  acc: "6 to 35 m depending on country, three parameters and no grid. not good enough to map from..!",
  src: "epsg 1284 kenya, 1285 tanzania, 3998 burundi, 1122 elsewhere",
  note: "old survey datum. the shift is picked by location, and near borders it can be wrong by tens of metres",
  tfv: [
    {
      rev: true,
      conv: "pv",
      tx: -157,
      ty: -2,
      tz: -299,
      area: [-4.72, 33.9, 4.63, 41.91],
    },
    {
      rev: true,
      conv: "pv",
      tx: -153,
      ty: -5,
      tz: -292,
      area: [-4.45, 28.98, -2.3, 30.86],
    },
    {
      rev: true,
      conv: "pv",
      tx: -175,
      ty: -23,
      tz: -303,
      area: [-11.75, 29.34, -0.99, 40.48],
    },
    { rev: true, conv: "pv", tx: -160, ty: -6, tz: -302 },
  ],
  proj: [
    {
      id: "utmn",
      tag: "utm",
      name: "utm zone n (35 to 37)",
      o: -183,
      w: 6,
      z: [35, 37],
      k0: 0.9996,
      fe: 500000,
      fn: 0,
    },
    {
      id: "utms",
      tag: "utm",
      name: "utm zone s (35 to 37)",
      o: -183,
      w: 6,
      z: [35, 37],
      k0: 0.9996,
      fe: 500000,
      fn: 10000000,
    },
  ],
});
