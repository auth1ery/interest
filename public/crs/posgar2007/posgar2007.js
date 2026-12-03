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
  id: "posgar2007",
  name: "posgar 2007",
  ell: "wgs84",
  epsg: 5340,
  area: [-58.41, -73.59, -21.78, -52.63],
  src: "epsg 5340, itrf2005 at epoch 2006.632, treated as equal to wgs 84",
  note: "no datum shift applied, plate drift since 2006 is roughly 25 cm at most. only the projected fajas matter here",
  tf: null,
  proj: [
    {
      id: "gk",
      tag: "faja",
      name: "gauss-kruger faja (1 to 7)",
      o: -75,
      w: 3,
      z: [1, 7],
      k0: 1,
      fe: 500000,
      fz: 1000000,
      fn: 0,
      lat0: -90,
    },
  ],
});
