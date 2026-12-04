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
  id: "cgcs2000",
  name: "cgcs2000",
  ell: "grs80",
  epsg: 4490,
  area: [16.7, 73.62, 53.56, 134.77],
  src: "epsg 4490, itrf97 at epoch 2000.0, treated as equal to wgs 84",
  note: "no datum shift applied, difference from wgs 84 is far below mapping accuracy. only the projected zones matter here!",
  tf: null,
  proj: [
    {
      id: "gk3",
      tag: "gk3",
      name: "gauss-kruger 3 degree zone (25 to 45)",
      o: 0,
      w: 3,
      z: [25, 45],
      k0: 1,
      fe: 500000,
      fz: 1000000,
      fn: 0,
    },
    {
      id: "gk6",
      tag: "gk6",
      name: "gauss-kruger 6 degree zone (13 to 23)",
      o: -3,
      w: 6,
      z: [13, 23],
      k0: 1,
      fe: 500000,
      fz: 1000000,
      fn: 0,
    },
  ],
});
