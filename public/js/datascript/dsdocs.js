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

// dsdocs.js - dataScript documentation and starter script (hardcoded data)

const DSDEFAULT = `--@for any
for _, w in ipairs(find("type:way highway=residential")) do
  if not w.tags.name then
    print("unnamed road", w.id)
  end
end
`;

const DSDOCS = [
  {
    t: "start here",
    b: `dataScript is a small scripting language for editing many objects at once. it looks like lua.

write a script in the editor tab and press run, or ctrl+enter.

a script only changes your local edits, exactly like editing by hand. nothing is uploaded until you save. each run is one undo step, and if a script fails halfway, everything it did is rolled back.

scripts that change data need you to be logged in. scripts that only look (find, print) work logged out.

the console shows print output and a summary: + created, ~ modified, - deleted.`,
    ex: [DSDEFAULT],
  },
  {
    t: "language basics",
    b: `comments start with -- and run to the end of the line. --[[ like this ]] spans lines.

values: nil, true, false, numbers, strings, tables, functions and editor objects. only nil and false are false, so 0 and "" count as true.

variables are global unless declared with local.

operators: + - * / % ^  .. (join strings)  == ~= < <= > >=  and or not  # (length)

/ always gives a decimal result. there is no // operator.

strings use "double" or 'single' quotes with \\n \\t \\\\ escapes. [[long strings]] span lines.

semicolons are optional.`,
    ex: [
      `local name = "Main Street"
local n = #name
print(name, n, name .. "!", 7 % 3, 2 ^ 10)`,
    ],
  },
  {
    t: "control flow",
    b: `if cond then ... elseif cond then ... else ... end
while cond do ... end
repeat ... until cond
for i = 1, 10 do ... end          (optional step: for i = 10, 1, -1)
for k, v in pairs(t) do ... end   (any key order)
for i, v in ipairs(t) do ... end  (1, 2, 3 ... in order)
break leaves a loop. return leaves a function or the script.`,
    ex: [
      `for i = 1, 3 do
  if i == 2 then
    print("two")
  else
    print(i)
  end
end`,
    ],
  },
  {
    t: "functions",
    b: `function name(a, b) ... end
local function name(a, b) ... end
local f = function(a) return a * 2 end

functions can return several values and are closures. there is no ... (varargs).

error("message") stops the script and rolls back. pcall(f, args) runs f and returns true plus results, or false plus the message. assert(cond, message) errors when cond is false.`,
    ex: [
      `local function area(w, h) return w * h, 2 * (w + h) end
local a, p = area(3, 4)
print(a, p)
print(pcall(function() error("oops") end))`,
    ],
  },
  {
    t: "tables",
    b: `tables are the only container. t = {1, 2, 3}  or  {name = "x", [5] = true}

indexes start at 1. #t is the length of the 1, 2, 3 ... part. assigning nil removes a key.

table.insert(t, v)        append
table.insert(t, pos, v)   insert at pos
table.remove(t [, pos])   remove and return, default last
table.concat(t [, sep])   join strings and numbers
table.sort(t [, less])    in place, less(a, b) returns true if a goes first

pairs(t) walks every key. ipairs(t) walks 1, 2, 3 ...`,
    ex: [
      `local t = {"b", "c", "a"}
table.sort(t)
print(table.concat(t, ", "))
local seen = {}
seen["x"] = true
print(seen["x"], seen["y"])`,
    ],
  },
  {
    t: "strings",
    b: `string functions work as s:upper() or string.upper(s).

len upper lower reverse trim title
sub(s, i, j)        1-based, negative counts from the end
rep(s, n [, sep])
split(s [, sep])    plain separator, default whitespace
starts(s, p)  ends(s, p)
format(fmt, ...)    %s %d %f %.2f %x %q %5d %-5s %05d
find(s, p [, init [, plain]])   returns start, end, captures
match(s, p)         returns captures, or the whole match
gmatch(s, p)        for loops: for a, b in s:gmatch("(%w+)=(%w+)") do
gsub(s, p, repl [, n])   returns the new string and a count

important: patterns are JavaScript regular expressions, not lua patterns. use \\d, \\s, [a-z], (...) groups. in a gsub replacement string, $1 .. $9 are captures and $& is the whole match. repl can also be a function or a table.`,
    ex: [
      `print(("  Hello World "):trim():upper())
print(string.format("%.2f km", 1.2345))
print(("12 St"):gsub(" St$", " Street"))`,
    ],
  },
  {
    t: "math",
    b: `math.pi  math.huge
floor ceil abs sqrt sin cos tan asin acos atan(y [, x]) exp log(x [, base])
max(...) min(...)
round(x [, decimals])   added: not in standard lua
clamp(x, lo, hi)        added
random()  random(n)  random(m, n)`,
    ex: [
      `print(math.round(3.14159, 2), math.max(1, 5, 3), math.clamp(12, 0, 10))`,
    ],
  },
  {
    t: "objects",
    b: `nodes, ways and relations are objects. you get them from find(), selection(), nodes(), ways(), relations() and from other objects. type(o) says "object".

fields (read only):
o.id  o.type ("node", "way", "relation")  o.version  o.isnew
o.lat  o.lon  (nodes only)
o.tags   a live view of the tags

reading and writing tags:
o.tags.name              read, nil if missing
o.tags.name = "Oak St"   write
o.tags.name = nil        remove
o.tags["addr:street"]    keys with odd characters
pairs(o.tags)            every key and value
tag values are stored as text: numbers are converted, true becomes "yes" and false becomes "no".

methods, for any object:
o:tag(k)  o:set(k, v)  o:remove(k)  o:has(k)
o:is(query)        true if the object matches a find() query
o:delete()  o:select()  o:zoom()
o:relations()      parent relations
set and remove return o so calls can chain.

nodes:
o:move(lat, lon)   o:shift(east_m, north_m)
o:ways()           ways that use this node
o:distance(other)  meters

ways:
o:nodes()  o:first()  o:last()  o:closed()
o:length()  o:area()   meters, square meters
o:reverse()            also swaps left/right style tags

relations:
o:members()   table of {type, ref, role, object}. object is nil if not loaded.

objects that are deleted by a script, or removed by undo, raise an error if you use them afterwards.`,
    ex: [
      `local w = selection()[1]
if w and w.type == "way" then
  print(w.tags.highway, w:length(), w:closed())
end`,
    ],
  },
  {
    t: "finding objects",
    b: `find(query) returns a table of matching objects among loaded data. words are joined with AND.

highway             has the key
!highway            does not have the key
highway=primary     equals. use a|b for either: highway=primary|secondary
highway=*           has the key, any value
highway!=service    missing or different
name~oak            matches a regular expression, ignoring case
name!~oak           missing or does not match
maxspeed>=50        numeric: > < >= <=
type:way            type:node  type:relation
is:new              created in this session
is:modified         modified in this session

put quotes around values with spaces: name="Main Street" or 'name~"main st"'

nodes() ways() relations() return everything loaded. selection() returns what is selected, at most one object for now. deleted objects are never returned.`,
    ex: [
      `local roads = find("type:way highway=residential|service")
print(#roads, "roads")
for _, w in ipairs(find('type:way name~"^Old "')) do
  print(w.id, w.tags.name)
end`,
    ],
  },
  {
    t: "creating and deleting",
    b: `create_node(lat, lon [, tags]) returns the new node
create_way(nodes [, tags]) nodes is a table of node objects. repeat the first node at the end for a closed way.
o:delete() deletes like the delete key does: unused vertices go with a way, and relations are updated.

new untagged nodes that are not part of a way are rejected when you save, like in the normal editor.

view() returns lat, lon, zoom of the map center.`,
    ex: [
      `local lat, lon = view()
local d = 0.0002
local corners = { {-d, -d}, {-d, d}, {d, d}, {d, -d} }
local pts = {}
for i, c in ipairs(corners) do
  pts[i] = create_node(lat + c[1], lon + c[2])
end
pts[5] = pts[1]
create_way(pts, { building = "yes" })`,
    ],
  },
  {
    t: "output and dialogs",
    b: `print(...) and log(...) write to the console. status(text) writes to the status line.
confirm(text) asks ok or cancel and returns true or false.
prompt(text [, default]) asks for text, nil if cancelled.
select(o) selects an object. zoom(o) zooms to it.
distance(a, b) between two nodes, or distance(lat1, lon1, lat2, lon2), in meters.`,
    ex: [
      `local n = #find("type:way highway")
if confirm("count " .. n .. " roads?") then
  status(n .. " roads")
end`,
    ],
  },
  {
    t: "scripts that follow your selection",
    b: `save a script, and put this on its first line:
--@for way
the script then shows up as a button in the sidebar whenever a way is selected, and in the command palette.

--@for node, way or relation: when that kind of object is selected
--@for any: whenever something is selected
--@for none: when nothing is selected

inside, use selection() to get the selected object.`,
    ex: [
      `--@for way
for _, w in ipairs(selection()) do
  w:set("surface", "asphalt")
end`,
    ],
  },
  {
    t: "limits",
    b: `a script stops after 3,000,000 steps, and recursion is limited to 200 calls.
there is no file, network or clock access, no os library and no require.
no varargs (...), goto, integer division (//), or metatables.
the editor runs scripts on loaded data only. zoom and pan first to load the area you need.
changes made by a script are checked when you save, the same as hand edits.`,
  },
  {
    t: "examples",
    b: `click load to put one in the editor. examples that change data only have a load button.`,
    ex: [
      `local counts = {}
for _, w in ipairs(find("type:way highway")) do
  local h = w.tags.highway
  counts[h] = (counts[h] or 0) + 1
end
for h, n in pairs(counts) do
  print(h, n)
end`,
      `for _, w in ipairs(find('type:way highway name~" St$"')) do
  w:set("name", (w.tags.name:gsub(" St$", " Street")))
end`,
      `for _, o in ipairs(find("is:modified source")) do
  o:remove("source")
end`,
      `for _, w in ipairs(find("type:way building !height building:levels")) do
  w:set("height", tonumber(w.tags["building:levels"]) * 3)
end`,
    ],
  },
];
