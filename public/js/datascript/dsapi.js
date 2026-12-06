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

// dsapi.js - dataScript editor bindings: objects, queries, edits, transactions

const DSX = { tx: 0, cache: new Map() };

function dsWrap(k, id) {
  const key = k + id;
  let w = DSX.cache.get(key);
  if (!w) DSX.cache.set(key, (w = new DSObj(k, id)));
  return w;
}

function dsTx() {
  if (DSX.tx) return;
  if (!need()) throw new DSError("login to edit");
  begin();
  DSX.tx = 1;
}

function dsRef(d, k) {
  if (!(d instanceof DSObj))
    throw new DSError("expected an object, call methods with a colon");
  const o = d.o;
  if (!o || o.st == 3) throw new DSError(d.toString() + " no longer exists");
  if (k && d.k != k)
    throw new DSError("this needs a " + KIND[k] + ", got a " + KIND[d.k]);
  return o;
}

function dsRec(d) {
  dsTx();
  rec(d.k, d.id);
}

function dsNum(v, n, f) {
  if (typeof v != "number" || Number.isNaN(v))
    throw new DSError(
      "bad argument #" + n + " to '" + f + "' (number expected)",
    );
  return v;
}

function dsSetTag(d, key, val) {
  const o = dsRef(d);
  let s = null;
  if (val !== null && val !== undefined) {
    if (val === true) s = "yes";
    else if (val === false) s = "no";
    else if (typeof val == "number" || typeof val == "string") s = dsStr(val);
    else throw new DSError("tag values must be strings, numbers or booleans");
  }
  if (s === "") s = null;
  if (key.length > 255 || (s !== null && s.length > 255))
    throw new DSError("tag key or value is longer than 255 characters");
  const had = ownp(o.t, key);
  if (s === null) {
    if (!had) return;
    dsRec(d);
    delete o.t[key];
  } else {
    if (had && o.t[key] === s) return;
    dsRec(d);
    o.t[key] = s;
  }
  touch(o);
}

function dsTagsFrom(o, t) {
  if (t === null || t === undefined) return;
  if (!(t instanceof DSTable)) throw new DSError("tags must be a table");
  for (const [k, v] of t.m) {
    const s =
      v === true
        ? "yes"
        : v === false
          ? "no"
          : typeof v == "number" || typeof v == "string"
            ? dsStr(v)
            : null;
    if (s === null)
      throw new DSError("tag values must be strings, numbers or booleans");
    if (s !== "") o.t[String(k)] = s;
  }
}

function dsDelete(d) {
  const o = dsRef(d),
    sl = [[d.k, d.id]],
    keys = new Set([KIND[d.k] + d.id]);
  if (d.k == "n") {
    for (const w of ways.values())
      if (w.st != 3 && w.n.includes(d.id)) {
        keys.add("way" + w.id);
        sl.push(["w", w.id]);
        w.n.forEach((i) => sl.push(["n", i]));
      }
  } else if (d.k == "w") o.n.forEach((i) => sl.push(["n", i]));
  rels.forEach((r) => {
    if (r.st != 3 && r.m.some((m) => keys.has(m.type + m.ref)))
      sl.push(["r", r.id]);
  });
  dsTx();
  sl.forEach(([k, id]) => rec(k, id));
  if (d.k == "r") rmRel(o);
  else if (d.k == "n") rmNode(o);
  else rmWay(o);
}

function dsZoom(d) {
  const o = dsRef(d);
  if (d.k == "n") jump(o.lat, o.lon, Math.max(V.z, 19));
  else {
    const b = bboxOf(d.k, o);
    if (b) fit(b[0], b[1], b[2], b[3]);
  }
}

function dsPred(key, op, val) {
  const get = (o) => (ownp(o.t, key) ? o.t[key] : null),
    alts = val.split("|");
  if (op == "=")
    return (k, o) => {
      const v = get(o);
      return v !== null && (val == "*" || alts.includes(v));
    };
  if (op == "!=")
    return (k, o) => {
      const v = get(o);
      return val == "*" ? v === null : v === null || !alts.includes(v);
    };
  if (op == "~" || op == "!~") {
    let r;
    try {
      r = new RegExp(val, "i");
    } catch (e) {
      throw new DSError("bad regular expression in query: " + val);
    }
    return (k, o) => {
      const v = get(o);
      return op == "~" ? v !== null && r.test(v) : v === null || !r.test(v);
    };
  }
  const n = parseFloat(val);
  return (k, o) => {
    const v = parseFloat(get(o));
    if (Number.isNaN(v)) return false;
    return op == ">" ? v > n : op == "<" ? v < n : op == ">=" ? v >= n : v <= n;
  };
}

function dsQuery(q) {
  const ps = [];
  for (const tok of String(q).match(/(?:[^\s"]|"[^"]*")+/g) || []) {
    let m;
    if ((m = tok.match(/^type:(node|way|relation)$/)))
      ps.push((k) => KIND[k] == m[1]);
    else if ((m = tok.match(/^is:(new|modified)$/)))
      ps.push((k, o) => (m[1] == "new" ? o.st == 2 : o.st == 1));
    else if ((m = tok.match(/^([^=~!<>"]+)(!=|!~|>=|<=|=|~|<|>)(.*)$/)))
      ps.push(dsPred(m[1], m[2], m[3].replace(/^"(.*)"$/, "$1")));
    else if (tok[0] == "!") ps.push((k, o) => !ownp(o.t, tok.slice(1)));
    else ps.push((k, o) => ownp(o.t, tok.replace(/"/g, "")));
  }
  return ps;
}

function dsFind(q) {
  const ps = dsQuery(q),
    r = [];
  for (const k of ["n", "w", "r"])
    store(k).forEach((o) => {
      if (o.st != 3 && ps.every((p) => p(k, o))) r.push(dsWrap(k, o.id));
    });
  return DSTable.from(r);
}

class DSTags {
  constructor(d) {
    this.d = d;
  }
  dsGet(k) {
    const t = dsRef(this.d).t;
    return ownp(t, String(k)) ? t[String(k)] : null;
  }
  dsSet(k, v) {
    dsSetTag(this.d, String(k), v);
  }
  dsPairs() {
    return Object.entries(dsRef(this.d).t);
  }
}

const DSM = Object.assign(Object.create(null), {
  tag: (d, k) => {
    const t = dsRef(d).t;
    return ownp(t, String(k)) ? t[String(k)] : null;
  },
  set: (d, k, v) => {
    dsSetTag(d, String(k), v);
    return d;
  },
  remove: (d, k) => {
    dsSetTag(d, String(k), null);
    return d;
  },
  has: (d, k) => ownp(dsRef(d).t, String(k)),
  is: (d, q) => {
    const o = dsRef(d);
    return dsQuery(q).every((p) => p(d.k, o));
  },
  delete: (d) => {
    dsDelete(d);
  },
  select: (d) => {
    const o = dsRef(d);
    select(d.k, d.id, d.k == "r" ? o : undefined);
  },
  zoom: (d) => {
    dsZoom(d);
  },
  relations: (d) => {
    dsRef(d);
    const T = KIND[d.k],
      r = [];
    rels.forEach((x) => {
      if (x.st != 3 && x.m.some((m) => m.type == T && m.ref == d.id))
        r.push(dsWrap("r", x.id));
    });
    return DSTable.from(r);
  },
  move: (d, lat, lon) => {
    const o = dsRef(d, "n");
    dsNum(lat, 2, "move");
    dsNum(lon, 3, "move");
    if (Math.abs(lat) > 85 || Math.abs(lon) > 180)
      throw new DSError("coordinates out of range");
    dsRec(d);
    o.lat = +lat.toFixed(7);
    o.lon = +lon.toFixed(7);
    o.x = X(o.lon);
    o.y = Y(o.lat);
    touch(o);
    giDirtyWays();
    return d;
  },
  shift: (d, east, north) => {
    const o = dsRef(d, "n");
    dsNum(east, 2, "shift");
    dsNum(north, 3, "shift");
    return DSM.move(
      d,
      o.lat + north / 111320,
      o.lon + east / (111320 * Math.cos((o.lat * Math.PI) / 180)),
    );
  },
  ways: (d) => {
    const o = dsRef(d, "n");
    return DSTable.from(inWaysList(o.id).map((w) => dsWrap("w", w.id)));
  },
  distance: (d, e) => mdist(dsRef(d, "n"), dsRef(e, "n")),
  nodes: (d) => {
    const o = dsRef(d, "w");
    return DSTable.from(
      o.n.filter((i) => nodes.has(i)).map((i) => dsWrap("n", i)),
    );
  },
  first: (d) => {
    const o = dsRef(d, "w");
    return nodes.has(o.n[0]) ? dsWrap("n", o.n[0]) : null;
  },
  last: (d) => {
    const o = dsRef(d, "w"),
      i = o.n[o.n.length - 1];
    return nodes.has(i) ? dsWrap("n", i) : null;
  },
  closed: (d) => {
    const o = dsRef(d, "w");
    return o.n.length > 1 && o.n[0] == o.n[o.n.length - 1];
  },
  length: (d) => wlen(dsRef(d, "w")),
  area: (d) => {
    const o = dsRef(d, "w");
    return o.n.length > 3 && o.n[0] == o.n[o.n.length - 1] ? warea(o) : 0;
  },
  reverse: (d) => {
    const o = dsRef(d, "w");
    dsRec(d);
    o.n = o.n.slice().reverse();
    o.t = revTags(o.t);
    touch(o);
    return d;
  },
  members: (d) => {
    const o = dsRef(d, "r");
    return DSTable.from(
      o.m.map((m) => {
        const t = new DSTable(),
          k = m.type[0],
          x = store(k).get(m.ref);
        t.set("type", m.type);
        t.set("ref", m.ref);
        t.set("role", m.role || "");
        if (x && x.st != 3) t.set("object", dsWrap(k, m.ref));
        return t;
      }),
    );
  },
});

class DSObj {
  constructor(k, id) {
    this.k = k;
    this.id = id;
  }
  get o() {
    return store(this.k).get(this.id);
  }
  toString() {
    return KIND[this.k] + " " + this.id;
  }
  dsGet(key) {
    const o = this.o;
    switch (key) {
      case "id":
        return this.id;
      case "type":
        return KIND[this.k];
      case "version":
        return o ? o.v : null;
      case "isnew":
        return this.id < 0;
      case "tags":
        return new DSTags(this);
      case "lat":
        return this.k == "n" && o ? o.lat : null;
      case "lon":
        return this.k == "n" && o ? o.lon : null;
    }
    return typeof key == "string" ? DSM[key] : undefined;
  }
}

function dsInstall(I) {
  const G = I.G.v,
    live = (k) => {
      const r = [];
      store(k).forEach((o) => {
        if (o.st != 3) r.push(dsWrap(k, o.id));
      });
      return DSTable.from(r);
    };
  G.set("nodes", () => live("n"));
  G.set("ways", () => live("w"));
  G.set("relations", () => live("r"));
  G.set("find", (q) => dsFind(q == null ? "" : q));
  G.set("selection", () => {
    const o = selo();
    return DSTable.from(o && sel.t != "o" ? [dsWrap(sel.t, o.id)] : []);
  });
  G.set("select", (d) => DSM.select(d));
  G.set("zoom", (d) => dsZoom(d));
  G.set("view", () => new DSMulti([LAT(V.y), LON(V.x), V.z]));
  G.set("status", (m) => msg(dsStr(m)));
  G.set("confirm", (m) => confirm(dsStr(m)));
  G.set("prompt", (m, d) => {
    const r = prompt(dsStr(m), d == null ? "" : dsStr(d));
    return r === null ? null : r;
  });
  G.set("distance", (a, b, c, d) => {
    if (a instanceof DSObj) return mdist(dsRef(a, "n"), dsRef(b, "n"));
    return mdist(
      { lat: dsNum(a, 1, "distance"), lon: dsNum(b, 2, "distance") },
      { lat: dsNum(c, 3, "distance"), lon: dsNum(d, 4, "distance") },
    );
  });
  G.set("create_node", (lat, lon, tags) => {
    dsNum(lat, 1, "create_node");
    dsNum(lon, 2, "create_node");
    if (Math.abs(lat) > 85 || Math.abs(lon) > 180)
      throw new DSError("coordinates out of range");
    dsTx();
    const n = mk(X(lon), Y(lat));
    rec("n", n.id);
    nodes.set(n.id, n);
    dsTagsFrom(n, tags);
    return dsWrap("n", n.id);
  });
  G.set("create_way", (list, tags) => {
    if (!(list instanceof DSTable))
      throw new DSError("create_way needs a table of nodes");
    const ids = [];
    for (let i = 1; i <= list.n; i++) {
      const d = list.get(i);
      dsRef(d, "n");
      ids.push(d.id);
    }
    if (ids.length < 2) throw new DSError("a way needs at least 2 nodes");
    dsTx();
    const id = nid--;
    rec("w", id);
    const w = { id, v: 0, n: ids, t: {}, st: 2 };
    ways.set(id, w);
    dsTagsFrom(w, tags);
    return dsWrap("w", id);
  });
}

const dsSame = (a, b) =>
  JSON.stringify([a.t, a.n, a.m, a.lat, a.lon]) ==
  JSON.stringify([b.t, b.n, b.m, b.lat, b.lon]);

function dsExec(code) {
  DSX.cache.clear();
  DSX.tx = 0;
  const logs = [],
    t0 = performance.now();
  let err = "";
  try {
    new DSInterp({ log: (s) => logs.push(s) }).run(code);
  } catch (e) {
    err = e instanceof DSError ? e.message : "internal error: " + e.message;
  }
  const n = [0, 0, 0],
    tx = DSX.tx;
  if (tx) {
    const e = hist[hist.length - 1] || [];
    if (err) {
      const a = hist.pop();
      if (a) swapState(a);
      redoS.length = 0;
    } else if (!e.length) hist.pop();
    else
      e.forEach(([k, id, old]) => {
        const o = store(k).get(id);
        if (!old) {
          if (o) n[0]++;
        } else if (!o || o.st == 3) n[2]++;
        else if (!dsSame(old, o)) n[1]++;
      });
    BV++;
    changed();
  }
  DSX.cache.clear();
  return {
    err,
    logs,
    n,
    tx: err ? 0 : tx,
    ms: Math.round(performance.now() - t0),
  };
}
