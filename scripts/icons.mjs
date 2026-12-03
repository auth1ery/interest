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

// regenerates the png icons from public/icons/icon.svg
// usage so i dont forget: npm i -D sharp && node scripts/icons.mjs
import sharp from "sharp";
import fs from "fs";
const svg = fs.readFileSync("public/icons/icon.svg");
const bg = { r: 17, g: 17, b: 17, alpha: 1 };
const out = "public/icons/";
await sharp(svg).resize(192, 192).png().toFile(out + "icon-192.png");
await sharp(svg).resize(512, 512).png().toFile(out + "icon-512.png");
// maskable: full-bleed background, art inside the 80% safe zone
const art = await sharp(svg).resize(360, 360).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: bg } })
  .composite([{ input: art, gravity: "center" }]).png().toFile(out + "icon-maskable-512.png");
// ios does not like transparency
const a2 = await sharp(svg).resize(150, 150).png().toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: bg } })
  .composite([{ input: a2, gravity: "center" }]).flatten({ background: bg }).png().toFile(out + "apple-touch-icon.png");
console.log("icons written");
