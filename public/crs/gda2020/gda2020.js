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
  id: "gda2020",
  name: "gda2020",
  ell: "grs80",
  epsg: 7844,
  area: [-60.55, 93.41, -8.47, 173.35],
  src: "epsg 8049 and 8448, gda2020 technical manual, icsm",
  note: "plate-fixed at epoch 2020.0, wgs 84 treated as itrf2014. offset grows about 7 cm per year",
  tf: {
    conv: "cf",
    t0: 2020,
    drx: 1.50379,
    dry: 1.18346,
    drz: 1.20716,
  },
  proj: [
    {
      id: "mga",
      tag: "mga",
      name: "mga2020 zone (46 to 59 s)",
      o: -183,
      w: 6,
      z: [46, 59],
      k0: 0.9996,
      fe: 500000,
      fn: 10000000,
    },
  ],
});
