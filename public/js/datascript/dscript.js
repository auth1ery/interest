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

// dscript.js - dataScript, a lua-like language: lexer, parser, interpreter, standard library

class DSError extends Error {}

class DSTable {
  constructor() {
    this.m = new Map();
    this.n = 0;
  }
  get(k) {
    const v = this.m.get(k);
    return v === undefined ? null : v;
  }
  set(k, v) {
    if (typeof k == "number" && Number.isNaN(k))
      throw new DSError("table index is NaN");
    if (v === null || v === undefined) {
      this.m.delete(k);
      if (typeof k == "number" && k >= 1 && k <= this.n) this.n = k - 1;
    } else {
      this.m.set(k, v);
      if (k === this.n + 1) {
        this.n = k;
        while (this.m.has(this.n + 1)) this.n++;
      }
    }
  }
  push(v) {
    this.set(this.n + 1, v);
  }
  static from(a) {
    const t = new DSTable();
    a.forEach((v) => t.push(v));
    return t;
  }
}

class DSFn {
  constructor(ps, body, env, nm) {
    this.ps = ps;
    this.body = body;
    this.env = env;
    this.nm = nm;
  }
}

class DSIter {
  constructor(a) {
    this.a = a;
  }
}

class DSMulti {
  constructor(v) {
    this.v = v;
  }
}

class DSEnv {
  constructor(p) {
    this.v = new Map();
    this.p = p;
  }
  find(k) {
    for (let e = this; e; e = e.p) if (e.v.has(k)) return e;
    return null;
  }
}

function dsStr(v) {
  if (v === null || v === undefined) return "nil";
  if (typeof v == "number")
    return Number.isInteger(v) ? String(v) : String(+v.toPrecision(14));
  if (v instanceof DSTable) return "table";
  if (v instanceof DSFn || typeof v == "function") return "function";
  return String(v);
}

const DSKW = new Set([
  "and",
  "break",
  "do",
  "else",
  "elseif",
  "end",
  "false",
  "for",
  "function",
  "if",
  "in",
  "local",
  "nil",
  "not",
  "or",
  "repeat",
  "return",
  "then",
  "true",
  "until",
  "while",
]);

function dsLex(s) {
  const T = [],
    n = s.length,
    rn = /[A-Za-z_][A-Za-z0-9_]*/y,
    rd = /0[xX][0-9a-fA-F]+|(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/y;
  let i = 0,
    line = 1;
  const bad = (m) => {
    throw new DSError("line " + line + ": " + m);
  };
  while (i < n) {
    const ch = s[i];
    if (ch == "\n") {
      line++;
      i++;
    } else if (ch == " " || ch == "\t" || ch == "\r") i++;
    else if (ch == "-" && s[i + 1] == "-") {
      if (s[i + 2] == "[" && s[i + 3] == "[") {
        const e = s.indexOf("]]", i + 4);
        if (e < 0) bad("unfinished long comment");
        line += (s.slice(i, e).match(/\n/g) || []).length;
        i = e + 2;
      } else while (i < n && s[i] != "\n") i++;
    } else if (
      /[0-9]/.test(ch) ||
      (ch == "." && /[0-9]/.test(s[i + 1] || ""))
    ) {
      rd.lastIndex = i;
      const m = rd.exec(s)[0];
      T.push({ t: "num", v: Number(m), line });
      i += m.length;
    } else if (/[A-Za-z_]/.test(ch)) {
      rn.lastIndex = i;
      const m = rn.exec(s)[0];
      T.push(DSKW.has(m) ? { t: m, line } : { t: "name", v: m, line });
      i += m.length;
    } else if (ch == '"' || ch == "'") {
      let o = "";
      i++;
      for (;;) {
        if (i >= n || s[i] == "\n") bad("unfinished string");
        const k = s[i++];
        if (k == ch) break;
        if (k == "\\") {
          const e = s[i++];
          o +=
            e == "n"
              ? "\n"
              : e == "t"
                ? "\t"
                : e == "r"
                  ? "\r"
                  : e == "0"
                    ? "\0"
                    : e;
        } else o += k;
      }
      T.push({ t: "str", v: o, line });
    } else if (ch == "[" && s[i + 1] == "[") {
      const e = s.indexOf("]]", i + 2);
      if (e < 0) bad("unfinished long string");
      const raw = s.slice(i + 2, e);
      T.push({ t: "str", v: raw.replace(/^\n/, ""), line });
      line += (raw.match(/\n/g) || []).length;
      i = e + 2;
    } else {
      const two = s.slice(i, i + 2);
      if (["==", "~=", "<=", ">=", ".."].includes(two)) {
        T.push({ t: two, line });
        i += 2;
      } else if ("+-*/%^#<>=(){}[];:,.".includes(ch)) {
        T.push({ t: ch, line });
        i++;
      } else bad("unexpected character " + ch);
    }
  }
  T.push({ t: "eof", line });
  return T;
}

const DSPRI = {
  or: [1, 1],
  and: [2, 2],
  "<": [3, 3],
  ">": [3, 3],
  "<=": [3, 3],
  ">=": [3, 3],
  "~=": [3, 3],
  "==": [3, 3],
  "..": [9, 8],
  "+": [10, 10],
  "-": [10, 10],
  "*": [11, 11],
  "/": [11, 11],
  "%": [11, 11],
  "^": [14, 13],
};

const DSEND = ["end", "else", "elseif", "until", "eof"];

class DSParser {
  constructor(T) {
    this.T = T;
    this.p = 0;
  }
  get tk() {
    return this.T[this.p];
  }
  show() {
    const t = this.tk;
    return t.t == "eof"
      ? "end of script"
      : t.t == "name" || t.t == "str" || t.t == "num"
        ? String(t.v)
        : t.t;
  }
  bad(m) {
    throw new DSError("line " + this.tk.line + ": " + m);
  }
  is(t) {
    return this.tk.t == t;
  }
  eat(t) {
    if (this.is(t)) {
      this.p++;
      return true;
    }
    return false;
  }
  need(t) {
    if (!this.is(t)) this.bad("expected " + t + " near " + this.show());
    return this.T[this.p++];
  }
  name() {
    return this.need("name").v;
  }
  chunk() {
    const b = this.block();
    if (!this.is("eof")) this.bad("unexpected " + this.show());
    return b;
  }
  block() {
    const b = [];
    while (!DSEND.includes(this.tk.t)) {
      if (this.is("return")) {
        b.push(this.ret());
        break;
      }
      const s = this.stmt();
      if (s) b.push(s);
    }
    return b;
  }
  ret() {
    const line = this.tk.line;
    this.p++;
    const e = DSEND.includes(this.tk.t) || this.is(";") ? [] : this.exprs();
    this.eat(";");
    return { t: "ret", e, line };
  }
  stmt() {
    const t = this.tk,
      line = t.line;
    switch (t.t) {
      case ";":
        this.p++;
        return null;
      case "if":
        return this.ifs();
      case "for":
        return this.fors();
      case "while": {
        this.p++;
        const c = this.expr();
        this.need("do");
        const b = this.block();
        this.need("end");
        return { t: "while", c, b, line };
      }
      case "do": {
        this.p++;
        const b = this.block();
        this.need("end");
        return { t: "do", b, line };
      }
      case "repeat": {
        this.p++;
        const b = this.block();
        this.need("until");
        return { t: "repeat", b, c: this.expr(), line };
      }
      case "function": {
        this.p++;
        let tgt = { t: "name", v: this.name(), line },
          meth = 0;
        while (this.is(".") || this.is(":")) {
          const m = this.tk.t == ":";
          this.p++;
          tgt = { t: "index", o: tgt, k: { t: "str", v: this.name() }, line };
          if (m) {
            meth = 1;
            break;
          }
        }
        return {
          t: "assign",
          targets: [tgt],
          exprs: [this.fbody(meth, line)],
          line,
        };
      }
      case "local": {
        this.p++;
        if (this.eat("function")) {
          const n = this.name();
          return { t: "localfn", n, f: this.fbody(0, line, n), line };
        }
        const names = [this.name()];
        while (this.eat(",")) names.push(this.name());
        return {
          t: "local",
          names,
          exprs: this.eat("=") ? this.exprs() : [],
          line,
        };
      }
      case "break":
        this.p++;
        return { t: "break", line };
      default:
        return this.exprstmt();
    }
  }
  ifs() {
    const line = this.tk.line,
      cl = [];
    this.p++;
    let c = this.expr();
    this.need("then");
    cl.push([c, this.block()]);
    while (this.is("elseif")) {
      this.p++;
      c = this.expr();
      this.need("then");
      cl.push([c, this.block()]);
    }
    const els = this.eat("else") ? this.block() : null;
    this.need("end");
    return { t: "if", cl, els, line };
  }
  fors() {
    const line = this.tk.line;
    this.p++;
    const n1 = this.name();
    if (this.eat("=")) {
      const a = this.expr();
      this.need(",");
      const b = this.expr(),
        s = this.eat(",") ? this.expr() : null;
      this.need("do");
      const body = this.block();
      this.need("end");
      return { t: "fornum", v: n1, a, b, s, body, line };
    }
    const names = [n1];
    while (this.eat(",")) names.push(this.name());
    this.need("in");
    const e = this.exprs();
    this.need("do");
    const body = this.block();
    this.need("end");
    return { t: "forin", names, e, body, line };
  }
  exprstmt() {
    const line = this.tk.line,
      e = this.suffixed();
    if (this.is("=") || this.is(",")) {
      const targets = [e];
      while (this.eat(",")) targets.push(this.suffixed());
      this.need("=");
      for (const t of targets)
        if (t.t != "name" && t.t != "index")
          this.bad("cannot assign to this expression");
      return { t: "assign", targets, exprs: this.exprs(), line };
    }
    if (e.t != "call" && e.t != "mcall")
      this.bad("syntax error near " + this.show());
    return { t: "expr", e, line };
  }
  fbody(meth, line, nm) {
    this.need("(");
    const ps = meth ? ["self"] : [];
    if (!this.is(")")) {
      do ps.push(this.name());
      while (this.eat(","));
    }
    this.need(")");
    const body = this.block();
    this.need("end");
    return { t: "fn", ps, body, line, nm };
  }
  exprs() {
    const r = [this.expr()];
    while (this.eat(",")) r.push(this.expr());
    return r;
  }
  primary() {
    const t = this.tk;
    if (t.t == "name") {
      this.p++;
      return { t: "name", v: t.v, line: t.line };
    }
    if (t.t == "(") {
      this.p++;
      const e = this.expr();
      this.need(")");
      return { t: "paren", e, line: t.line };
    }
    return this.bad("unexpected symbol near " + this.show());
  }
  suffixed() {
    let e = this.primary();
    for (;;) {
      const t = this.tk,
        line = t.line;
      if (t.t == ".") {
        this.p++;
        e = { t: "index", o: e, k: { t: "str", v: this.name() }, line };
      } else if (t.t == "[") {
        this.p++;
        const k = this.expr();
        this.need("]");
        e = { t: "index", o: e, k, line };
      } else if (t.t == ":") {
        this.p++;
        const nm = this.name();
        e = { t: "mcall", o: e, nm, args: this.args(), line };
      } else if (t.t == "(" || t.t == "str" || t.t == "{")
        e = { t: "call", f: e, args: this.args(), line };
      else return e;
    }
  }
  args() {
    const t = this.tk;
    if (t.t == "str") {
      this.p++;
      return [{ t: "str", v: t.v }];
    }
    if (t.t == "{") return [this.table()];
    this.need("(");
    const a = this.is(")") ? [] : this.exprs();
    this.need(")");
    return a;
  }
  table() {
    const line = this.need("{").line,
      items = [];
    while (!this.is("}")) {
      if (this.is("[")) {
        this.p++;
        const k = this.expr();
        this.need("]");
        this.need("=");
        items.push({ k, v: this.expr() });
      } else if (this.is("name") && this.T[this.p + 1].t == "=") {
        const k = this.name();
        this.p++;
        items.push({ k: { t: "str", v: k }, v: this.expr() });
      } else items.push({ k: null, v: this.expr() });
      if (!this.eat(",") && !this.eat(";")) break;
    }
    this.need("}");
    return { t: "table", items, line };
  }
  simple() {
    const t = this.tk,
      line = t.line;
    switch (t.t) {
      case "num":
      case "str":
        this.p++;
        return { t: t.t, v: t.v };
      case "nil":
      case "true":
      case "false":
        this.p++;
        return { t: t.t };
      case "function":
        this.p++;
        return this.fbody(0, line);
      case "{":
        return this.table();
      default:
        return this.suffixed();
    }
  }
  expr(lim = 0) {
    let a;
    const t = this.tk;
    if (t.t == "not" || t.t == "-" || t.t == "#") {
      this.p++;
      a = { t: "un", op: t.t, a: this.expr(12), line: t.line };
    } else a = this.simple();
    for (;;) {
      const o = this.tk,
        pr = DSPRI[o.t];
      if (!pr || pr[0] <= lim) return a;
      this.p++;
      a = { t: "bin", op: o.t, a, b: this.expr(pr[1]), line: o.line };
    }
  }
}

class DSInterp {
  constructor(host) {
    this.host = host;
    this.steps = 0;
    this.depth = 0;
    this.G = new DSEnv(null);
    this.strt = null;
    dsLibs(this);
  }
  err(line, m) {
    return new DSError("line " + line + ": " + m);
  }
  tick(line) {
    if (++this.steps > 3e6) throw this.err(line, "script ran too long");
  }
  truthy(v) {
    return v !== null && v !== undefined && v !== false;
  }
  tn(v) {
    if (v === null || v === undefined) return "nil";
    if (v instanceof DSTable) return "table";
    if (v instanceof DSFn || typeof v == "function") return "function";
    if (v instanceof DSIter) return "iterator";
    if (typeof v == "object") return "object";
    return typeof v;
  }
  run(code) {
    const ast = new DSParser(dsLex(code)).chunk();
    this.block(ast, new DSEnv(this.G));
  }
  num(v, L, what) {
    if (typeof v == "number") return v;
    if (typeof v == "string" && v.trim() && !Number.isNaN(Number(v)))
      return Number(v);
    throw this.err(L, "attempt to " + what + " a " + this.tn(v) + " value");
  }
  block(b, env) {
    for (const s of b) {
      const r = this.exec(s, env);
      if (r) return r;
    }
    return null;
  }
  loop(body, env, bind) {
    const e2 = new DSEnv(env);
    bind(e2);
    return this.block(body, e2);
  }
  exec(s, env) {
    this.tick(s.line);
    switch (s.t) {
      case "local": {
        const v = this.multi(s.exprs, env);
        s.names.forEach((n, i) => env.v.set(n, i < v.length ? v[i] : null));
        return null;
      }
      case "localfn":
        env.v.set(s.n, new DSFn(s.f.ps, s.f.body, env, s.n));
        return null;
      case "assign": {
        const v = this.multi(s.exprs, env);
        s.targets.forEach((t, i) =>
          this.store(t, i < v.length ? v[i] : null, env),
        );
        return null;
      }
      case "expr":
        this.callx(s.e, env);
        return null;
      case "if":
        for (const [c, b] of s.cl)
          if (this.truthy(this.ev(c, env)))
            return this.block(b, new DSEnv(env));
        return s.els ? this.block(s.els, new DSEnv(env)) : null;
      case "while":
        while (this.truthy(this.ev(s.c, env))) {
          this.tick(s.line);
          const r = this.block(s.b, new DSEnv(env));
          if (r) {
            if (r.brk) break;
            return r;
          }
        }
        return null;
      case "repeat":
        for (;;) {
          this.tick(s.line);
          const e2 = new DSEnv(env),
            r = this.block(s.b, e2);
          if (r) {
            if (r.brk) break;
            return r;
          }
          if (this.truthy(this.ev(s.c, e2))) break;
        }
        return null;
      case "do":
        return this.block(s.b, new DSEnv(env));
      case "fornum": {
        const a = this.num(this.ev(s.a, env), s.line, "use as 'for' start"),
          b = this.num(this.ev(s.b, env), s.line, "use as 'for' limit"),
          st = s.s
            ? this.num(this.ev(s.s, env), s.line, "use as 'for' step")
            : 1;
        if (!st) throw this.err(s.line, "'for' step is zero");
        for (let i = a; st > 0 ? i <= b : i >= b; i += st) {
          this.tick(s.line);
          const r = this.loop(s.body, env, (e2) => e2.v.set(s.v, i));
          if (r) {
            if (r.brk) break;
            return r;
          }
        }
        return null;
      }
      case "forin": {
        const it = this.multi(s.e, env)[0];
        if (!(it instanceof DSIter))
          throw this.err(
            s.line,
            "for loops need pairs(), ipairs() or string.gmatch(), got " +
              this.tn(it),
          );
        for (const item of it.a) {
          this.tick(s.line);
          const r = this.loop(s.body, env, (e2) =>
            s.names.forEach((n, i) =>
              e2.v.set(n, i < item.length ? item[i] : null),
            ),
          );
          if (r) {
            if (r.brk) break;
            return r;
          }
        }
        return null;
      }
      case "ret":
        return { ret: this.multi(s.e, env) };
      case "break":
        return { brk: 1 };
    }
    return null;
  }
  store(t, v, env) {
    if (t.t == "name") (env.find(t.v) || this.G).v.set(t.v, v);
    else this.setidx(this.ev(t.o, env), this.ev(t.k, env), v, t.line);
  }
  multi(es, env) {
    const r = [];
    es.forEach((e, i) => {
      if (i == es.length - 1 && (e.t == "call" || e.t == "mcall"))
        r.push(...this.callx(e, env));
      else r.push(this.ev(e, env));
    });
    return r;
  }
  ev(e, env) {
    switch (e.t) {
      case "num":
      case "str":
        return e.v;
      case "nil":
        return null;
      case "true":
        return true;
      case "false":
        return false;
      case "name": {
        const en = env.find(e.v);
        return en ? en.v.get(e.v) : null;
      }
      case "paren":
        return this.ev(e.e, env);
      case "fn":
        return new DSFn(e.ps, e.body, env, e.nm);
      case "table":
        return this.mktable(e, env);
      case "index":
        return this.idx(this.ev(e.o, env), this.ev(e.k, env), e.line);
      case "call":
      case "mcall": {
        const r = this.callx(e, env)[0];
        return r === undefined ? null : r;
      }
      case "un": {
        const v = this.ev(e.a, env);
        if (e.op == "not") return !this.truthy(v);
        if (e.op == "-") return -this.num(v, e.line, "negate");
        return this.len(v, e.line);
      }
      case "bin":
        return this.bin(e, env);
    }
    return null;
  }
  mktable(e, env) {
    const t = new DSTable();
    e.items.forEach((it, i) => {
      if (it.k) {
        const k = this.ev(it.k, env);
        if (k === null) throw this.err(e.line, "table index is nil");
        t.set(k, this.ev(it.v, env));
      } else if (
        i == e.items.length - 1 &&
        (it.v.t == "call" || it.v.t == "mcall")
      )
        this.callx(it.v, env).forEach((v) => t.push(v));
      else t.push(this.ev(it.v, env));
    });
    return t;
  }
  len(v, L) {
    if (typeof v == "string") return v.length;
    if (v instanceof DSTable) return v.n;
    throw this.err(L, "attempt to get length of a " + this.tn(v) + " value");
  }
  cat(v, L) {
    if (typeof v == "string") return v;
    if (typeof v == "number") return dsStr(v);
    throw this.err(L, "attempt to concatenate a " + this.tn(v) + " value");
  }
  cmp(o, a, b, L) {
    const ok =
      (typeof a == "number" && typeof b == "number") ||
      (typeof a == "string" && typeof b == "string");
    if (!ok)
      throw this.err(
        L,
        "attempt to compare " + this.tn(a) + " with " + this.tn(b),
      );
    return o == "<" ? a < b : o == ">" ? a > b : o == "<=" ? a <= b : a >= b;
  }
  bin(e, env) {
    const o = e.op;
    if (o == "and") {
      const a = this.ev(e.a, env);
      return this.truthy(a) ? this.ev(e.b, env) : a;
    }
    if (o == "or") {
      const a = this.ev(e.a, env);
      return this.truthy(a) ? a : this.ev(e.b, env);
    }
    const a = this.ev(e.a, env),
      b = this.ev(e.b, env),
      L = e.line;
    switch (o) {
      case "==":
        return a === b;
      case "~=":
        return a !== b;
      case "..":
        return this.cat(a, L) + this.cat(b, L);
      case "<":
      case ">":
      case "<=":
      case ">=":
        return this.cmp(o, a, b, L);
    }
    const x = this.num(a, L, "perform arithmetic on"),
      y = this.num(b, L, "perform arithmetic on");
    switch (o) {
      case "+":
        return x + y;
      case "-":
        return x - y;
      case "*":
        return x * y;
      case "/":
        return x / y;
      case "%":
        return x - Math.floor(x / y) * y;
      default:
        return Math.pow(x, y);
    }
  }
  idx(o, k, L) {
    if (o instanceof DSTable) return o.get(k);
    if (typeof o == "string") {
      const f = this.strt.get(k);
      return f === undefined ? null : f;
    }
    if (o && typeof o.dsGet == "function") {
      const v = o.dsGet(k);
      return v === undefined ? null : v;
    }
    throw this.err(L, "attempt to index a " + this.tn(o) + " value");
  }
  setidx(o, k, v, L) {
    if (o instanceof DSTable) {
      if (k === null) throw this.err(L, "table index is nil");
      try {
        o.set(k, v);
      } catch (x) {
        throw this.err(L, x.message);
      }
    } else if (o && typeof o.dsSet == "function") {
      try {
        o.dsSet(k, v);
      } catch (x) {
        if (x instanceof DSError && !/^line /.test(x.message))
          throw this.err(L, x.message);
        throw x;
      }
    } else throw this.err(L, "attempt to index a " + this.tn(o) + " value");
  }
  callx(e, env) {
    this.tick(e.line);
    let f, args;
    if (e.t == "mcall") {
      const o = this.ev(e.o, env);
      f = this.idx(o, e.nm, e.line);
      if (f === null)
        throw this.err(
          e.line,
          "attempt to call method '" + e.nm + "' (a nil value)",
        );
      args = [o, ...this.multi(e.args, env)];
    } else {
      f = this.ev(e.f, env);
      args = this.multi(e.args, env);
    }
    return this.callf(f, args, e.line);
  }
  callf(f, args, L) {
    if (f instanceof DSFn) {
      this.depth++;
      try {
        if (this.depth > 200) throw this.err(L, "stack overflow");
        const env = new DSEnv(f.env);
        f.ps.forEach((p, i) => env.v.set(p, i < args.length ? args[i] : null));
        const r = this.block(f.body, env);
        return r && r.ret ? r.ret : [];
      } finally {
        this.depth--;
      }
    }
    if (typeof f == "function") {
      let r;
      try {
        r = f(...args);
      } catch (x) {
        if (x instanceof DSError && !/^line /.test(x.message))
          throw this.err(L, x.message);
        throw x;
      }
      if (r instanceof DSMulti) return r.v;
      return [r === undefined ? null : r];
    }
    throw this.err(L, "attempt to call a " + this.tn(f) + " value");
  }
}

function dsLibs(I) {
  const G = I.G.v,
    tb = (o) => {
      const t = new DSTable();
      for (const k in o) t.set(k, o[k]);
      return t;
    },
    fail = (n, f, w, v) =>
      new DSError(
        "bad argument #" +
          n +
          " to '" +
          f +
          "' (" +
          w +
          " expected, got " +
          I.tn(v) +
          ")",
      ),
    num = (v, n, f) => {
      if (typeof v == "string" && v.trim() && !Number.isNaN(Number(v)))
        return Number(v);
      if (typeof v != "number") throw fail(n, f, "number", v);
      return v;
    },
    str = (v, n, f) => {
      if (typeof v == "number") return dsStr(v);
      if (typeof v != "string") throw fail(n, f, "string", v);
      return v;
    },
    tbl = (v, n, f) => {
      if (!(v instanceof DSTable)) throw fail(n, f, "table", v);
      return v;
    },
    re = (p, f, fl) => {
      const s = str(p, 2, f);
      try {
        return new RegExp(s, fl);
      } catch (x) {
        throw new DSError("bad pattern in '" + f + "': " + x.message);
      }
    },
    cmpd = (a, b) => {
      const ok =
        (typeof a == "number" && typeof b == "number") ||
        (typeof a == "string" && typeof b == "string");
      if (!ok)
        throw new DSError("attempt to compare " + I.tn(a) + " with " + I.tn(b));
      return a < b ? -1 : a > b ? 1 : 0;
    };
  G.set("print", (...a) => {
    I.host.log(a.map(dsStr).join("\t"));
  });
  G.set("log", G.get("print"));
  G.set("tostring", (v) => dsStr(v));
  G.set("tonumber", (v, b) => {
    if (typeof v == "number") return v;
    if (typeof v != "string" || !v.trim()) return null;
    const n = b ? parseInt(v.trim(), b) : Number(v.trim());
    return Number.isNaN(n) ? null : n;
  });
  G.set("type", (v) => I.tn(v));
  G.set("assert", (c, m) => {
    if (!I.truthy(c))
      throw new DSError(m == null ? "assertion failed" : dsStr(m));
    return c;
  });
  G.set("error", (m) => {
    throw new DSError(dsStr(m));
  });
  G.set("pcall", (f, ...a) => {
    try {
      return new DSMulti([true, ...I.callf(f, a, 0)]);
    } catch (x) {
      if (x instanceof DSError) return new DSMulti([false, x.message]);
      throw x;
    }
  });
  G.set("pairs", (t) => {
    if (t instanceof DSTable) return new DSIter([...t.m.entries()]);
    if (t && typeof t.dsPairs == "function") return new DSIter(t.dsPairs());
    throw fail(1, "pairs", "table", t);
  });
  G.set("ipairs", (t) => {
    tbl(t, 1, "ipairs");
    const a = [];
    for (let i = 1; i <= t.n; i++) a.push([i, t.m.get(i)]);
    return new DSIter(a);
  });
  G.set(
    "math",
    tb({
      pi: Math.PI,
      huge: Infinity,
      floor: (x) => Math.floor(num(x, 1, "floor")),
      ceil: (x) => Math.ceil(num(x, 1, "ceil")),
      abs: (x) => Math.abs(num(x, 1, "abs")),
      sqrt: (x) => Math.sqrt(num(x, 1, "sqrt")),
      sin: (x) => Math.sin(num(x, 1, "sin")),
      cos: (x) => Math.cos(num(x, 1, "cos")),
      tan: (x) => Math.tan(num(x, 1, "tan")),
      asin: (x) => Math.asin(num(x, 1, "asin")),
      acos: (x) => Math.acos(num(x, 1, "acos")),
      exp: (x) => Math.exp(num(x, 1, "exp")),
      atan: (y, x) =>
        Math.atan2(num(y, 1, "atan"), x == null ? 1 : num(x, 2, "atan")),
      log: (x, b) =>
        b == null
          ? Math.log(num(x, 1, "log"))
          : Math.log(num(x, 1, "log")) / Math.log(num(b, 2, "log")),
      max: (...a) => Math.max(...a.map((v, i) => num(v, i + 1, "max"))),
      min: (...a) => Math.min(...a.map((v, i) => num(v, i + 1, "min"))),
      round: (x, d) => {
        const k = Math.pow(10, d == null ? 0 : num(d, 2, "round"));
        return Math.round(num(x, 1, "round") * k) / k;
      },
      clamp: (x, a, b) =>
        Math.min(
          Math.max(num(x, 1, "clamp"), num(a, 2, "clamp")),
          num(b, 3, "clamp"),
        ),
      random: (m, n) => {
        if (m == null) return Math.random();
        if (n == null) {
          n = m;
          m = 1;
        }
        return Math.floor(Math.random() * (n - m + 1)) + m;
      },
    }),
  );
  I.strt = tb({
    len: (s) => str(s, 1, "len").length,
    upper: (s) => str(s, 1, "upper").toUpperCase(),
    lower: (s) => str(s, 1, "lower").toLowerCase(),
    reverse: (s) => [...str(s, 1, "reverse")].reverse().join(""),
    rep: (s, n, sep) =>
      Array(Math.max(0, num(n, 2, "rep")))
        .fill(str(s, 1, "rep"))
        .join(sep == null ? "" : str(sep, 3, "rep")),
    sub: (s, i, j) => {
      s = str(s, 1, "sub");
      const n = s.length;
      i = i == null ? 1 : num(i, 2, "sub");
      j = j == null ? -1 : num(j, 3, "sub");
      if (i < 0) i = Math.max(n + i + 1, 1);
      else if (i == 0) i = 1;
      if (j < 0) j = n + j + 1;
      else if (j > n) j = n;
      return i > j ? "" : s.slice(i - 1, j);
    },
    find: (s, p, init, plain) => {
      s = str(s, 1, "find");
      let i = init == null ? 0 : num(init, 3, "find");
      i = i < 0 ? Math.max(s.length + i, 0) : Math.max(i - 1, 0);
      if (I.truthy(plain)) {
        const q = str(p, 2, "find"),
          j = s.indexOf(q, i);
        return j < 0 ? null : new DSMulti([j + 1, j + q.length]);
      }
      const r = re(p, "find", "g");
      r.lastIndex = i;
      const m = r.exec(s);
      if (!m) return null;
      return new DSMulti([
        m.index + 1,
        m.index + m[0].length,
        ...m.slice(1).map((x) => (x === undefined ? null : x)),
      ]);
    },
    match: (s, p) => {
      const m = re(p, "match", "").exec(str(s, 1, "match"));
      if (!m) return null;
      return m.length > 1
        ? new DSMulti(m.slice(1).map((x) => (x === undefined ? null : x)))
        : m[0];
    },
    gmatch: (s, p) =>
      new DSIter(
        [...str(s, 1, "gmatch").matchAll(re(p, "gmatch", "g"))].map((m) =>
          m.length > 1 ? m.slice(1) : [m[0]],
        ),
      ),
    gsub: (s, p, r, n) => {
      s = str(s, 1, "gsub");
      let c = 0;
      const lim = n == null ? Infinity : n,
        out = s.replace(re(p, "gsub", "g"), (...m) => {
          if (c >= lim) return m[0];
          c++;
          const oi = m.findIndex((x, i) => i > 0 && typeof x == "number"),
            caps = m.slice(1, oi);
          if (r instanceof DSFn || typeof r == "function") {
            const v = I.callf(r, caps.length ? caps : [m[0]], 0)[0];
            return v == null || v === false ? m[0] : dsStr(v);
          }
          if (r instanceof DSTable) {
            const v = r.get(caps.length ? caps[0] : m[0]);
            return v == null ? m[0] : dsStr(v);
          }
          return str(r, 3, "gsub").replace(/\$(\d|&)/g, (_, d) =>
            d == "&" || d == "0" ? m[0] : (caps[d - 1] ?? ""),
          );
        });
      return new DSMulti([out, c]);
    },
    format: (f, ...a) => {
      let i = 0;
      return str(f, 1, "format").replace(
        /%(-?0?\d*)(?:\.(\d+))?([sdfxXq%])/g,
        (m, w, pr, c) => {
          if (c == "%") return "%";
          const v = a[i++];
          let o;
          if (c == "s") {
            o = dsStr(v);
            if (pr != null) o = o.slice(0, +pr);
          } else if (c == "d") o = String(Math.trunc(num(v, i + 1, "format")));
          else if (c == "f")
            o = num(v, i + 1, "format").toFixed(pr == null ? 6 : +pr);
          else if (c == "x")
            o = Math.trunc(num(v, i + 1, "format")).toString(16);
          else if (c == "X")
            o = Math.trunc(num(v, i + 1, "format"))
              .toString(16)
              .toUpperCase();
          else o = JSON.stringify(dsStr(v));
          const wd = Math.abs(parseInt(w) || 0);
          if (w[0] == "-") return o.padEnd(wd);
          return o.padStart(wd, /^0/.test(w) && c != "s" ? "0" : " ");
        },
      );
    },
    split: (s, sep) =>
      DSTable.from(
        str(s, 1, "split").split(sep == null ? /\s+/ : str(sep, 2, "split")),
      ),
    trim: (s) => str(s, 1, "trim").trim(),
    starts: (s, p) => str(s, 1, "starts").startsWith(str(p, 2, "starts")),
    ends: (s, p) => str(s, 1, "ends").endsWith(str(p, 2, "ends")),
    title: (s) =>
      str(s, 1, "title")
        .toLowerCase()
        .replace(/(^|[\s\-\/(])\p{L}/gu, (m) => m.toUpperCase()),
  });
  G.set("string", I.strt);
  G.set(
    "table",
    tb({
      insert: (t, ...r) => {
        tbl(t, 1, "insert");
        if (r.length == 1) t.push(r[0]);
        else if (r.length == 2) {
          const p = num(r[0], 2, "insert");
          for (let i = t.n; i >= p; i--) t.set(i + 1, t.get(i));
          t.set(p, r[1]);
        } else throw new DSError("wrong number of arguments to 'insert'");
      },
      remove: (t, pos) => {
        tbl(t, 1, "remove");
        const n = t.n;
        if (!n) return null;
        const p = pos == null ? n : num(pos, 2, "remove"),
          v = t.get(p);
        for (let i = p; i < n; i++) t.set(i, t.get(i + 1));
        t.set(n, null);
        return v;
      },
      concat: (t, sep, i, j) => {
        tbl(t, 1, "concat");
        const a = [];
        for (let k = i == null ? 1 : i; k <= (j == null ? t.n : j); k++) {
          const v = t.get(k);
          if (typeof v != "string" && typeof v != "number")
            throw new DSError(
              "invalid value (" +
                I.tn(v) +
                ") at index " +
                k +
                " in table for 'concat'",
            );
          a.push(dsStr(v));
        }
        return a.join(sep == null ? "" : str(sep, 2, "concat"));
      },
      sort: (t, f) => {
        tbl(t, 1, "sort");
        const a = [];
        for (let i = 1; i <= t.n; i++) a.push(t.get(i));
        a.sort((x, y) =>
          f
            ? I.truthy(I.callf(f, [x, y], 0)[0])
              ? -1
              : I.truthy(I.callf(f, [y, x], 0)[0])
                ? 1
                : 0
            : cmpd(x, y),
        );
        a.forEach((v, i) => t.set(i + 1, v));
      },
    }),
  );
  dsInstall(I);
}
