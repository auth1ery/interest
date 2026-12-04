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
  id: "ch1903plus",
  name: "ch1903+ (lv95)",
  base: "etrs89",
  ell: "bessel",
  epsg: 4150,
  area: [45.81, 5.95, 47.81, 10.5],
  acc: "about 10 cm per epsg, three parameters and no grid",
  src: "epsg 1647, ch1903+ to etrs89, via etrs89 from wgs 84",
  note: "swiss national frame, e and n carry the 2600000 and 1200000 offsets",
  tf: { rev: true, conv: "pv", tx: 674.374, ty: 15.056, tz: 405.346 },
  proj: [
    {
      id: "lv95",
      kind: "somerc",
      tag: "lv95",
      name: "lv95 (epsg 2056)",
      lat0: 46.9524055555556,
      lon0: 7.43958333333333,
      k0: 1,
      fe: 2600000,
      fn: 1200000,
    },
  ],
});
