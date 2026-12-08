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

// autocomplete.js - tag autocomplete and the tag guide

const acb = $("ac"),
  AC = { inp: null, kind: "", items: [], i: -1, tick: 0, tm: 0 },
  tiCache = new Map();

function taginfo(path, p) {
  const u =
    "https://taginfo.openstreetmap.org/api/4/" +
    path +
    "?" +
    new URLSearchParams(p);
  let r = tiCache.get(u);
  if (!r) {
    r = fetch(u, fetchTimeout(12000))
      .then((x) => {
        if (!x.ok) throw new Error(x.status);
        return x.json();
      })
      .then((j) => j.data || []);
    r.catch(() => tiCache.delete(u));
    tiCache.set(u, r);
    if (tiCache.size > 300) tiCache.delete(tiCache.keys().next().value);
  }
  return r;
}

function acHide() {
  clearTimeout(AC.tm);
  AC.tm = 0;
  AC.inp = null;
  AC.items = [];
  AC.i = -1;
  acb.hidden = true;
}

function acShow() {
  acb.textContent = "";
  if (!AC.inp || !AC.inp.isConnected) {
    acHide();
    return;
  }
  if (!AC.items.length) {
    acb.hidden = true;
    return;
  }
  AC.items.forEach((it, i) =>
    acb.append(
      el(
        "div",
        {
          className: i == AC.i ? "on" : "",
          onmousedown: (e) => {
            e.preventDefault();
            acPick(i, 1);
          },
        },
        it.t,
        it.d ? el("small", { textContent: "  " + it.d }) : "",
        it.c ? el("small", { textContent: "  " + cnt(it.c) }) : "",
      ),
    ),
  );
  const r = AC.inp.getBoundingClientRect();
  acb.hidden = false;
  acb.style.left = r.left + "px";
  acb.style.minWidth = r.width + "px";
  const h = Math.min(acb.offsetHeight, 256);
  if (r.bottom + h > innerHeight && r.top > h) {
    acb.style.top = "auto";
    acb.style.bottom = innerHeight - r.top + "px";
  } else {
    acb.style.bottom = "auto";
    acb.style.top = r.bottom + "px";
  }
  const on = acb.children[AC.i];
  if (on) on.scrollIntoView({ block: "nearest" });
}

function keyLocal(q) {
  const r = [];
  for (const k in KDB)
    if (!q || k.includes(q))
      r.push({
        t: k,
        d: KDB[k].d.slice(0, 50),
        r: k.startsWith(q) ? 0 : 1,
      });
  return r.sort((a, b) => a.r - b.r).slice(0, 14);
}

function valLocal(key, q) {
  const kd = KDB[key];
  if (!kd) return [];
  return kd.v
    .filter((v) => !q || v.includes(q))
    .sort((a, b) => (b.startsWith(q) ? 1 : 0) - (a.startsWith(q) ? 1 : 0))
    .map((v) => ({ t: v, d: TV[key + "=" + v] || "" }))
    .slice(0, 14);
}

function acUpdate() {
  const inp = AC.inp;
  if (!inp) return;
  const q = inp.value.trim().toLowerCase(),
    my = ++AC.tick,
    kind = AC.kind,
    key = kind == "v" ? inp.parentNode.children[0].value.trim() : "",
    loc = kind == "k" ? keyLocal(q) : valLocal(key, q);
  AC.items = loc;
  AC.i = -1;
  acShow();
  clearTimeout(AC.tm);
  if (kind == "v" && !key) return;
  AC.tm = setTimeout(async () => {
    try {
      const r =
        kind == "k"
          ? (await taginfo("keys/all", { query: q, rp: 12, page: 1 })).map(
              (x) => ({ t: x.key, c: x.count_all }),
            )
          : (
              await taginfo("key/values", {
                key,
                query: q,
                rp: 12,
                page: 1,
              })
            ).map((x) => ({
              t: x.value,
              c: x.count,
              d: x.description || "",
            }));
      if (my != AC.tick || AC.inp != inp || !inp.isConnected) return;
      const cur = AC.items[AC.i] && AC.items[AC.i].t,
        seen = new Set(loc.map((x) => x.t));
      AC.items = loc
        .concat(r.filter((x) => x.t && !seen.has(x.t)))
        .slice(0, 16);
      AC.i = cur ? AC.items.findIndex((x) => x.t == cur) : -1;
      acShow();
    } catch (e) {}
  }, 180);
}

function acPick(i, move) {
  const it = AC.items[i],
    inp = AC.inp;
  if (!it || !inp) return;
  const kind = AC.kind;
  inp.value = it.t;
  acHide();
  inp.dispatchEvent(new Event("change"));
  if (!move) return;
  if (kind == "k") inp.parentNode.children[1].focus();
  else if (move == 2) trow($("tr"), "", "").children[0].focus();
}

function acBind(inp, kind) {
  const on = () => {
    AC.inp = inp;
    AC.kind = kind;
  };
  inp.addEventListener("focus", () => {
    on();
    acUpdate();
    guideFor(inp);
  });
  inp.addEventListener("input", () => {
    on();
    acUpdate();
    guideFor(inp);
  });
  inp.addEventListener("blur", () =>
    setTimeout(() => {
      if (AC.inp == inp && document.activeElement !== inp) acHide();
    }, 120),
  );
  inp.addEventListener("keydown", (e) => {
    const n = AC.items.length,
      open = !acb.hidden && n;
    if (e.key == "ArrowDown" || e.key == "ArrowUp") {
      e.preventDefault();
      if (!open) {
        on();
        acUpdate();
        return;
      }
      const d = e.key == "ArrowDown" ? 1 : -1;
      AC.i = ((AC.i + 1 + d + (n + 1)) % (n + 1)) - 1;
      acShow();
    } else if (e.key == "Enter") {
      e.preventDefault();
      if (open && AC.i >= 0) acPick(AC.i, 2);
      else if (kind == "k") inp.parentNode.children[1].focus();
      else {
        inp.dispatchEvent(new Event("change"));
        if (inp.value.trim()) trow($("tr"), "", "").children[0].focus();
      }
    } else if (e.key == "Tab") {
      if (open && AC.i >= 0) acPick(AC.i, 0);
    } else if (e.key == "Escape") {
      if (open) {
        e.preventDefault();
        acHide();
      }
    }
  });
}

$("sb").addEventListener("scroll", acHide);

let gtok = 0,
  gt = 0;

function guideFor(inp) {
  clearTimeout(gt);
  gt = setTimeout(() => {
    if (!inp.isConnected || !inp.parentNode) return;
    const r = inp.parentNode,
      k = r.children[0].value.trim(),
      v = inp.classList.contains("v") ? r.children[1].value.trim() : "";
    showGuide(k, v, r.children[1]);
  }, 200);
}

async function showGuide(k, v, vi) {
  const box = $("tgd");
  if (!box) return;
  const my = ++gtok;
  box.textContent = "";
  if (!k) {
    box.append(el("small", { textContent: t("guide.focus") }));
    return;
  }
  const kd = KDB[k],
    tv = v && TV[k + "=" + v],
    ek = encodeURIComponent(k),
    ev = encodeURIComponent(v),
    ln = (h, t) =>
      el("a", {
        href: h,
        target: "_blank",
        rel: "noopener",
        textContent: t,
      }),
    dsc = el("div", { textContent: tv || (kd ? kd.d : "") }),
    more = el("div"),
    vals = el("div"),
    chip = (val, title) =>
      el("button", {
        textContent: val,
        title,
        onclick: () => {
          if (!vi) return;
          vi.value = val;
          vi.dispatchEvent(new Event("change"));
          vi.focus();
        },
      });
  box.append(
    el("b", { textContent: v ? k + "=" + v : k }),
    " ",
    ln(
      "https://wiki.openstreetmap.org/wiki/" +
        (v ? "Tag:" + ek + "=" + ev : "Key:" + ek),
      t("guide.wiki"),
    ),
    " ",
    ln(
      "https://taginfo.openstreetmap.org/" +
        (v ? "tags/" + ek + "=" + ev : "keys/" + ek),
      "taginfo",
    ),
    dsc,
    more,
    vals,
  );
  if (!v && kd && kd.v.length) {
    vals.append(el("small", { textContent: t("guide.common") + " " }));
    kd.v
      .slice(0, 24)
      .forEach((x) => vals.append(chip(x, TV[k + "=" + x] || "")));
  }
  try {
    const w = await taginfo(
        v ? "tag/wiki_pages" : "key/wiki_pages",
        v ? { key: k, value: v } : { key: k },
      ),
      en = w.find((x) => x.lang == "en"),
      wd = en && (en.description || en.desc);
    if (my != gtok) return;
    if (wd) {
      if (dsc.textContent) more.textContent = t("guide.wiki_desc", { text: wd });
      else dsc.textContent = wd;
    }
  } catch (e) {}
  try {
    const vs = await taginfo(
      "key/values",
      v ? { key: k, query: v, rp: 5, page: 1 } : { key: k, rp: 24, page: 1 },
    );
    if (my != gtok) return;
    if (v) {
      const m = vs.find((x) => x.value == v);
      if (m) {
        vals.textContent = t("guide.used", { n: cnt(m.count) });
        if (m.description && !dsc.textContent) dsc.textContent = m.description;
      } else
        vals.textContent = t("guide.unknown_value", { key: k });
    } else if (vs.length) {
      vals.textContent = "";
      vals.append(el("small", { textContent: t("guide.most_used") + " " }));
      vs.forEach((x) =>
        vals.append(
          chip(
            x.value,
            (x.description || TV[k + "=" + x.value] || "") +
              " (" +
              cnt(x.count) +
              ")",
          ),
        ),
      );
    }
  } catch (e) {}
}
