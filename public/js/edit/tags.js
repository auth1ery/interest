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

// tags.js - tag editor, presets, fields, issues

const txt = (t) =>
  Object.keys(t)
    .sort()
    .map((k) => k + "=" + t[k])
    .join("\n");

function applyTags() {
  const o = selo(),
    ta = $("tg");
  if (!o || !ta || sel.t == "o" || !need()) return;
  const nt = {};
  for (const l of ta.value.split("\n")) {
    const x = l.trim();
    if (!x) continue;
    const i = x.indexOf("=");
    if (i < 1 || i == x.length - 1) {
      msg(t("tags.bad_line", { line: x }), 0, 1);
      return;
    }
    const k = x.slice(0, i).trim(),
      v = x.slice(i + 1).trim();
    if (k.length > 255 || v.length > 255) {
      msg(t("tags.too_long", { key: k }), 0, 1);
      return;
    }
    nt[k] = v;
  }
  if (txt(nt) == txt(o.t)) return;
  snap([[sel.t, o.id]]);
  rememberTags(o.t, nt);
  o.t = nt;
  touch(o);
  changed(true);
  updHead();
}

const recentTags = () => {
  try {
    const r = JSON.parse(localStorage.getItem("rtg") || "[]");
    return Array.isArray(r) ? r : [];
  } catch (e) {
    return [];
  }
};

function rememberTags(a, b) {
  let r = recentTags();
  for (const k in b) {
    if (a[k] === b[k] || RTX.has(k) || b[k].length > 24) continue;
    const s = k + "=" + b[k];
    r = r.filter((x) => x != s);
    r.unshift(s);
  }
  // a full or blocked localStorage used to throw here after snap() had
  // recorded the edit but before o.t was changed, breaking every tag edit
  try {
    localStorage.setItem("rtg", JSON.stringify(r.slice(0, 12)));
  } catch (e) {}
}

function syncRows() {
  const o = selo(),
    box = $("tr"),
    ta = $("tg");
  if (!o) return;
  if (box) {
    if (typeof acHide === "function") acHide();
    box.textContent = "";
    Object.keys(o.t)
      .sort()
      .forEach((k) => trow(box, k, o.t[k]));
  }
  if (ta) ta.value = txt(o.t);
  updHead();
}

function fieldSet(k, v) {
  const o = selo();
  if (!o || sel.t == "o" || !need()) return;
  v = v.trim();
  if ((o.t[k] || "") == v) return;
  const nt = Object.assign({}, o.t);
  if (v) nt[k] = v;
  else delete nt[k];
  rememberTags(o.t, nt);
  snap([[sel.t, o.id]]);
  o.t = nt;
  touch(o);
  changed(true);
  syncRows();
}

function rfields(d, o) {
  if (sel.t == "r") return;
  const pk = PRIM.find((x) => o.t[x]);
  if (!pk) return;
  const spec = FDB[pk + "=" + o.t[pk]] || FDB[pk];
  if (!spec) return;
  const box = el("div");
  for (const f of spec) {
    const cur = o.t[f.k] || "";
    let inp;
    if (f.type == "check")
      inp = el("input", {
        type: "checkbox",
        checked: cur == "yes",
        onchange: () => fieldSet(f.k, inp.checked ? "yes" : ""),
      });
    else if (f.type == "select") {
      const opts = f.o.slice();
      if (cur && !opts.includes(cur)) opts.unshift(cur);
      inp = el(
        "select",
        { onchange: () => fieldSet(f.k, inp.value) },
        el("option", { value: "", textContent: "" }),
        ...opts.map((v) =>
          el("option", { value: v, textContent: v, selected: v == cur }),
        ),
      );
    } else
      inp = el("input", {
        value: cur,
        size: 16,
        spellcheck: false,
        autocomplete: "off",
        inputMode: f.type == "number" ? "decimal" : "text",
        onchange: () => fieldSet(f.k, inp.value),
      });
    box.append(el("div", null, el("small", { textContent: f.l + " " }), inp));
  }
  d.append(
    el(
      "details",
      { open: true },
      el("summary", { textContent: t("tags.fields") }),
      box,
    ),
  );
}

function rrecent(d, o) {
  if (sel.t == "r") return;
  const r = recentTags()
    .filter((s) => {
      const i = s.indexOf("=");
      return o.t[s.slice(0, i)] !== s.slice(i + 1);
    })
    .slice(0, 8);
  if (!r.length) return;
  d.append(
    el(
      "div",
      null,
      el("small", { textContent: t("tags.recent") + " " }),
      ...r.map((s) =>
        el("button", {
          textContent: s,
          onclick: () => {
            const i = s.indexOf("=");
            fieldSet(s.slice(0, i), s.slice(i + 1));
          },
        }),
      ),
    ),
  );
}

function commitRows() {
  const o = selo(),
    box = $("tr");
  if (!o || !box || sel.t == "o" || !need()) return;
  const nt = {};
  for (const r of box.children) {
    const k = r.children[0].value.trim(),
      v = r.children[1].value.trim();
    if (k.length > 255 || v.length > 255) {
      msg(t("tags.too_long", { key: k.slice(0, 30) }), 0, 1);
      return;
    }
    if (k && v) nt[k] = v;
  }
  if (txt(nt) == txt(o.t)) return;
  rememberTags(o.t, nt);
  snap([[sel.t, o.id]]);
  o.t = nt;
  touch(o);
  changed(true);
  updHead();
}

const NUMK = {
  layer: /^-?\d+$/,
  lanes: /^\d+$/,
  "building:levels": /^\d+$/,
  level: /^-?\d+(\.\d+)?(;-?\d+(\.\d+)?)*$/,
  ele: /^-?\d+(\.\d+)?( ?m)?$/,
  height: /^\d+(\.\d+)?( ?(m|ft|'))?$/,
  width: /^\d+(\.\d+)?( ?(m|ft|'))?$/,
};

const ENUM = {
  oneway: ["yes", "no", "-1", "reversible", "alternating"],
  wheelchair: ["yes", "no", "limited", "designated"],
};

const CATS = [],
  PRESETS = [],
  TV = {},
  KDB = {},
  SUG = {};

(function loadData() {
  let c = "";
  for (const ln of PD.split("\n")) {
    const s = ln.trim();
    if (!s) continue;
    if (s.startsWith("##")) {
      c = s.slice(2).trim();
      CATS.push(c);
      continue;
    }
    const [l, tg, g, q] = s.split("|"),
      t = {};
    tg.split(",").forEach((x) => {
      const i = x.indexOf("=");
      t[x.slice(0, i)] = x.slice(i + 1);
    });
    PRESETS.push({
      c,
      l,
      tg: tg.split(",").join(" "),
      t,
      ks: Object.keys(t),
      g,
      q: q || "",
    });
    if (c != "Add-ons" && !tg.includes(",")) TV[tg] = l;
  }
  for (const ln of KD.split("\n")) {
    const s = ln.trim();
    if (!s) continue;
    const [k, d, v] = s.split("|");
    KDB[k] = { d, v: v ? v.split(" ") : [] };
  }
  for (const ln of SG.split("\n")) {
    const s = ln.trim(),
      i = s.indexOf(": ");
    if (i > 0) SUG[s.slice(0, i)] = s.slice(i + 2).split(" ");
  }
})();

const cnt = (n) =>
  n >= 1e6
    ? (n / 1e6).toFixed(1) + "M"
    : n >= 1e3
      ? Math.round(n / 1e3) + "k"
      : String(n || 0);

const recent = () => {
  try {
    const r = JSON.parse(localStorage.getItem("rp") || "[]");
    return Array.isArray(r) ? r : [];
  } catch (e) {
    return [];
  }
};

const remember = (p) => {
  const r = recent().filter((x) => x != p.l);
  r.unshift(p.l);
  try {
    localStorage.setItem("rp", JSON.stringify(r.slice(0, 8)));
  } catch (e) {}
};

function geomOf(o) {
  // what the user chose in the mobile + menu wins over guessing from the shape
  if (o.mt == "point") return "p";
  if (o.mt == "line") return "l";
  if (o.mt == "area") return "a";
  if (sel.t == "r") return "ra";
  if (sel.t == "n") return inWaysList(o.id).length ? "v" : "p";
  return o.n.length > 3 && o.n[0] == o.n[o.n.length - 1] ? "al" : "l";
}

function presetOf(o) {
  let best = null,
    bn = 0;
  for (const p of PRESETS) {
    if (p.c == "Add-ons" || !(p.ks[0] in o.t)) continue;
    let n = 0,
      ok = 1;
    for (const k in p.t) {
      if (o.t[k] === p.t[k]) n++;
      else {
        ok = 0;
        break;
      }
    }
    if (ok && n > bn) {
      best = p;
      bn = n;
    }
  }
  return best;
}

function applyPreset(p) {
  const o = selo();
  if (!o || sel.t == "o" || !need()) return;
  const cur = p.c == "Add-ons" ? null : presetOf(o),
    t = Object.assign({}, o.t);
  if (cur) for (const k in cur.t) if (t[k] === cur.t[k]) delete t[k];
  Object.assign(t, p.t);
  if (sel.t == "r" && o.t.type && !p.t.type) t.type = o.t.type;
  snap([[sel.t, o.id]]);
  o.t = t;
  touch(o);
  remember(p);
  ppick = 0;
  changed();
}

function openPick() {
  if (!selo() || sel.t == "o") return;
  ppick = 1;
  if (MOB()) sheet(1);
  rsel();
  if (!MOB())
    setTimeout(() => {
      const i = $("ps");
      if (i) i.focus();
    });
}

function rpick(d, o) {
  const geo = geomOf(o),
    ok = (p) => [...geo].some((ch) => p.g.includes(ch)),
    q = el("input", {
      id: "ps",
      size: 28,
      placeholder: t("tags.search_presets"),
    }),
    list = el("div");
  let pi = 0;
  const row = (p, cat) =>
    el(
      "div",
      null,
      el("button", {
        textContent: p.l,
        title: p.tg,
        onclick: () => applyPreset(p),
      }),
      " ",
      el("small", {
        textContent: (cat ? p.c.toLowerCase() + " - " : "") + p.tg,
      }),
    );
  const vis = () =>
    [...list.querySelectorAll("button")].filter((b) => b.offsetParent !== null);
  const mark = () => {
    const bs = vis();
    pi = Math.max(0, Math.min(pi, bs.length - 1));
    list.querySelectorAll("button.on").forEach((b) => b.classList.remove("on"));
    if (bs[pi]) {
      bs[pi].classList.add("on");
      bs[pi].scrollIntoView({ block: "nearest" });
    }
  };
  const fill = () => {
    list.textContent = "";
    const terms = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length) {
      const hay = (p) =>
          (p.l + " " + p.c + " " + p.tg + " " + p.q).toLowerCase(),
        sw = (p) => (p.l.toLowerCase().startsWith(terms[0]) ? 1 : 0),
        m = PRESETS.filter(
          (p) => ok(p) && terms.every((t) => hay(p).includes(t)),
        );
      m.sort((a, b) => sw(b) - sw(a));
      m.slice(0, 40).forEach((p) => list.append(row(p, 1)));
      if (!m.length) list.append(t("tags.no_match"));
      return;
    }
    const rec = recent()
      .map((n) => PRESETS.find((p) => p.l == n))
      .filter((p) => p && ok(p));
    if (rec.length)
      list.append(
        el(
          "details",
          { open: true },
          el("summary", { textContent: t("tags.recent_title") }),
          el("div", null, ...rec.map((p) => row(p))),
        ),
      );
    for (const c of CATS) {
      const ps = PRESETS.filter((p) => p.c == c && ok(p));
      if (ps.length)
        list.append(
          el(
            "details",
            null,
            el("summary", { textContent: c + " (" + ps.length + ")" }),
            el("div", null, ...ps.map((p) => row(p))),
          ),
        );
    }
  };
  const paint = () => {
    fill();
    pi = 0;
    mark();
  };
  q.oninput = paint;
  q.onkeydown = (e) => {
    if (e.key == "ArrowDown") {
      e.preventDefault();
      pi++;
      mark();
    } else if (e.key == "ArrowUp") {
      e.preventDefault();
      pi--;
      mark();
    } else if (e.key == "Enter") {
      e.preventDefault();
      const b = vis()[pi];
      if (b) b.click();
    }
  };
  paint();
  d.append(el("br"), q, list);
}

// kind is "n", "w" or "r". the tag editor passes the current selection;
// the validator passes the type of the object it is checking, so it can run
// over edited objects without touching sel or the open sidebar.
function issues(o, kind) {
  const r = [],
    tg = o.t;
  kind = kind || (sel && sel.t);
  // do not return here: an empty relation still needs to say its type is
  // missing, which is the more actionable of the two problems
  if (!has(tg)) r.push({ m: t("tags.no_tags"), ik: 0 });
  for (const k in tg) {
    const v = tg[k],
      kv = k + "=" + v;
    if (/[A-Z\s]/.test(k))
      r.push({ m: t("tags.capitals", { key: k }), ik: 2 });
    if (NUMK[k] && !NUMK[k].test(v))
      r.push({ m: t("tags.number", { key: k, value: v }), ik: 1 });
    if (ENUM[k] && !ENUM[k].includes(v) && !v.includes(";"))
      r.push({
        m: t("tags.unusual", { kv, values: ENUM[k].join(", ") }),
        ik: 2,
      });
  }
  if (kind == "w" && tg.building && o.n[0] != o.n[o.n.length - 1])
    r.push({ m: t("tags.building_closed"), ik: 0 });
  if (kind == "r") {
    if (!tg.type) r.push({ m: t("tags.rel_type"), ik: 0 });
    if (
      tg.type == "multipolygon" &&
      o.m.some((m) => m.role != "outer" && m.role != "inner")
    )
      r.push({ m: t("tags.multipolygon_role"), ik: 1 });
  }
  // deprecated tags come from iD's list, which is fetched separately and
  // matched as whole rules (several old tags can be replaced at once)
  for (const i of depIssues(tg)) r.push(i);
  return r;
}

function applyFix(o, i, kind) {
  if (!need()) return;
  if (!i.rule || !depMatched(i.rule, o.t)) {
    msg(t("val.fix_gone"));
    return;
  }
  const nt = depUpgrade(o.t, i.rule);
  if (txt(nt) == txt(o.t)) {
    msg(t("val.fix_gone"));
    return;
  }
  snap([[kind || sel.t, o.id]]);
  o.t = nt;
  touch(o);
  changed();
}

function updHead() {
  const o = selo(),
    ph = $("ph"),
    is = $("is");
  if (!o || !ph || sel.t == "o") return;
  const p = presetOf(o);
  ph.textContent = "";
  ph.append(
    el("br"),
    t("tags.preset_label") + " ",
    el("b", {
      textContent: p ? p.l : has(o.t) ? t("tags.custom") : t("tags.none"),
    }),
    p ? " (" + p.c.toLowerCase() + ") " : " ",
    el("button", {
      textContent: t(ppick ? "tags.hide_presets" : "tags.change_preset"),
      onclick: () => {
        if (ppick) {
          ppick = 0;
          rsel();
        } else openPick();
      },
    }),
  );
  if (!is) return;
  is.textContent = "";
  for (const i of issues(o, sel.t)) {
    const row = el("div", {
      className: "del",
      textContent: "! " + i.m + " ",
    });
    if (i.rule)
      row.append(
        el("button", {
          textContent: t("tags.fix"),
          onclick: () => applyFix(o, i, sel.t),
        }),
      );
    is.append(row);
  }
}

function trow(box, k, v) {
  const f = {
      autocomplete: "off",
      autocapitalize: "off",
      spellcheck: false,
    },
    ki = el(
      "input",
      Object.assign(
        { className: "k", value: k, placeholder: t("tags.key") },
        f,
      ),
    ),
    vi = el(
      "input",
      Object.assign(
        { className: "v", value: v, placeholder: t("tags.value") },
        f,
      ),
    ),
    r = el(
      "div",
      { className: "tr" },
      ki,
      vi,
      el("button", {
        textContent: "x",
        title: t("tags.remove_tag"),
        onclick: () => {
          r.remove();
          commitRows();
          showGuide("");
        },
      }),
    );
  ki.onchange = vi.onchange = commitRows;
  acBind(ki, "k");
  acBind(vi, "v");
  box.append(r);
  return r;
}

const modeBtn = () =>
  el("button", {
    textContent: t(tmode == "text" ? "tags.row_editor" : "tags.text_editor"),
    onclick: () => {
      tmode = tmode == "text" ? "rows" : "text";
      try {
        localStorage.setItem("tgm", tmode);
      } catch (e) {}
      rsel();
    },
  });

function rtags(d, o) {
  const box = el("div", { id: "tr" });
  Object.keys(o.t)
    .sort()
    .forEach((k) => trow(box, k, o.t[k]));
  const pk = PRIM.find((x) => o.t[x]),
    ks = [...(pk ? SUG[pk] || [] : []), "name", "note", "fixme"].filter(
      (k, i, a) => a.indexOf(k) == i && !(k in o.t),
    );
  d.append(
    el("br"),
    box,
    el("button", {
      textContent: t("tags.add_tag"),
      onclick: () => trow(box, "", "").children[0].focus(),
    }),
    modeBtn(),
    el(
      "div",
      null,
      el("small", { textContent: t("tags.add_label") + " " }),
      ...ks.map((k) =>
        el("button", {
          textContent: k,
          title: KDB[k] ? KDB[k].d : "",
          onclick: () => trow(box, k, "").children[1].focus(),
        }),
      ),
    ),
  );
}

function rtext(d, o) {
  const ta = el("textarea", {
    id: "tg",
    rows: 8,
    cols: 30,
    spellcheck: false,
    value: txt(o.t),
    onchange: applyTags,
    onkeydown: (e) => {
      if (e.key == "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        applyTags();
      }
    },
  });
  d.append(el("br"), ta, el("br"), modeBtn());
}

function title(o, k) {
  const tg = o.t || {},
    pr = has(tg) ? presetOf(o) : null,
    nm = tg.name || tg.ref,
    p = nm
      ? (pr ? pr.l + " " : "") + nm
      : pr
        ? pr.l
        : [
            "highway",
            "building",
            "amenity",
            "shop",
            "natural",
            "landuse",
            "leisure",
            "barrier",
            "waterway",
            "railway",
            "route",
            "type",
          ]
            .map((x) => (tg[x] ? x + "=" + tg[x] : ""))
            .find(Boolean);
  return t("object." + k[0]) + " " + (p || o.id);
}

L.l = 1;
