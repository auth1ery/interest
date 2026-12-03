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
  id: "wgs84",
  name: "wgs 84 (osm)",
  ell: "wgs84",
  epsg: 4326,
  src: "the datum osm stores, nothing is converted",
  note: "utm zones here are plain wgs 84 utm, handy for matching gps devices",
  tf: null,
  proj: [
    {
      id: "utmn",
      tag: "utm",
      name: "utm zone n",
      o: -183,
      w: 6,
      z: [1, 60],
      k0: 0.9996,
      fe: 500000,
      fn: 0,
    },
    {
      id: "utms",
      tag: "utm",
      name: "utm zone s",
      o: -183,
      w: 6,
      z: [1, 60],
      k0: 0.9996,
      fe: 500000,
      fn: 10000000,
    },
  ],
});
