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

// mailman.js - inbox for your osm activity

const ML = {
  list: [],
  n: 0,
  done: 0,
  busy: 0,
  iv: 0,
  at: 0,
  again: 0,
  gen: 0,
  err: "",
  cs: {},
  lab: {},
  draft: {},
};

const MLEVERY = 300000,
  MLMAX = 12,
  MLPAGE = 3,
  MLCS = 120,
  MLNOTE = 15,
  MLKEEP = 30,
  MLSEEN = 200;

// note comments date like "2026-08-07 13:04:00 UTC", changeset ones are iso
const mld = (s) =>
  Date.parse(String(s).replace(" UTC", "Z").replace(" ", "T")) || 0;

const mlkey = () => "ml:" + (user || ""),
  mlhkey = () => "mlh:" + (user || "");

const mlget = (k) => {
  try {
    const r = JSON.parse(localStorage.getItem(k) || "{}");
    return r && typeof r == "object" && !Array.isArray(r) ? r : {};
  } catch (e) {
    return {};
  }
};

const mlput = (k, s) => {
  const n = Object.keys(s);
  if (n.length > MLSEEN)
    n.sort((a, b) => s[b] - s[a])
      .slice(MLSEEN)
      .forEach((x) => delete s[x]);
  try {
    localStorage.setItem(k, JSON.stringify(s));
  } catch (e) {}
};

const mlseen = () => mlget(mlkey()),
  mlsave = (s) => mlput(mlkey(), s);

// threads you dismissed: hidden until something new lands on them
const mlhide = () => mlget(mlhkey()),
  mlhides = (s) => mlput(mlhkey(), s);

// the changesets that ever had a discussion, how far back the walk of your
// changeset list has got and when the inbox started, so old threads survive a
// reload. the owner is carried along, a poll can outlive its login
const mlkkey = (u) => "mlk:" + (u || user || "");

const mlkget = (u) => {
  const s = mlget(mlkkey(u)),
    d = {};
  for (const id of Object.keys(s.d || {})) {
    const e = s.d[id];
    if (e && typeof e == "object" && isFinite(e.n)) d[id] = e;
  }
  return {
    u: u || user,
    c: typeof s.c == "string" ? s.c : "",
    s: typeof s.s == "number" ? s.s : 0,
    d,
  };
};

const mlkput = (t) => {
  const n = Object.keys(t.d);
  if (n.length > MLCS)
    // ids grow with time, the oldest changesets go first
    n.sort((a, b) => b - a)
      .slice(MLCS)
      .forEach((x) => delete t.d[x]);
  try {
    localStorage.setItem(
      mlkkey(t.u),
      JSON.stringify({ c: t.c, s: t.s, d: t.d }),
    );
  } catch (e) {}
};

// a poll must not wipe the line you are typing on
const mledge = () => {
  const a = document.activeElement,
    d = $("pml");
  return !!a && a.tagName == "TEXTAREA" && !!d && d.contains(a);
};

const mlc = (m) => ({
  u: m.user || t("note.anon"),
  at: mld(m.date),
  text: m.text || "",
  a: m.action || "",
  mine: !!user && m.user == user,
});

function mlCs(id, b, cm) {
  const c = (cm || []).filter((m) => m.visible !== false).map(mlc);
  if (!c.length || c[c.length - 1].mine) return null;
  return {
    k: "cs",
    id,
    b,
    lat: b ? (LAT(b[1]) + LAT(b[3])) / 2 : null,
    lon: b ? (LON(b[0]) + LON(b[2])) / 2 : null,
    cm: c,
    last: c[c.length - 1].at,
  };
}

// the changeset list is newest first and has no paging, so older changesets
// are reached by walking back with the time filter, a few pages per poll
const mlpage = async (at) => {
  const j = await (
    await call(
      "GET",
      "/changesets.json?limit=100&display_name=" +
        encodeURIComponent(user) +
        (at ? "&time=2000-01-01," + at : ""),
      { timeout: 30000 },
    )
  ).json();
  return j.changesets || [];
};

const mlbox = (h) =>
  h.min_lat != null && h.max_lon != null
    ? [X(h.min_lon), Y(h.max_lat), X(h.max_lon), Y(h.min_lat)]
    : null;

function mltake(st, hs) {
  for (const h of hs)
    if (h.comments_count > 0) st.d[h.id] = { n: h.comments_count, b: mlbox(h) };
}

// where the page before this one ends: the bound moves forward, so the tail of
// this page comes back and nothing on the boundary is stepped over
const mlnext = (hs, at) => {
  const t = Date.parse(hs[hs.length - 1] && hs[hs.length - 1].created_at);
  if (!isFinite(t)) return "";
  // a page packed into the window it came from cannot be walked past by
  // overlap alone, so step just before its oldest entry instead
  if (at && Date.parse(at) - t <= 60000)
    return new Date(t - 1000).toISOString().slice(0, 19) + "Z";
  return new Date(t + 60000).toISOString().slice(0, 19) + "Z";
};

async function mlscan(st) {
  // the newest page every poll, so a changeset made just now turns up at once
  const top = await mlpage("");
  mltake(st, top);
  if (top.length < 100) st.c = "";
  else if (!st.c) st.c = mlnext(top, "");
  for (let p = 1; p < MLPAGE && st.c; p++) {
    const at = st.c,
      hs = await mlpage(at);
    mltake(st, hs);
    st.c = hs.length < 100 ? "" : mlnext(hs, at);
  }
  mlkput(st);
}

async function mldisc(st) {
  // only a count that moved is fetched again, newest changeset first: the
  // walk tells us when an old thread has something new
  const hot = Object.keys(st.d)
      .sort((a, b) => b - a)
      .filter((id) => !ML.cs[id] || ML.cs[id].n != st.d[id].n),
    pick = hot.slice(0, MLMAX),
    cache = {};
  for (const id of pick) {
    try {
      const d = await (
        await call(
          "GET",
          "/changeset/" + id + ".json?include_discussion=true",
          { timeout: 30000 },
        )
      ).json();
      cache[id] = {
        n: st.d[id].n,
        t: mlCs(Number(id), st.d[id].b, d.changeset && d.changeset.comments),
      };
    } catch (e) {
      if (ML.cs[id]) cache[id] = ML.cs[id];
    }
  }
  return cache;
}

function mlNote(f) {
  const p = f.properties,
    [lon, lat] = f.geometry.coordinates,
    c = (p.comments || []).map(mlc);
  if (!c.length || c[c.length - 1].mine) return null;
  return { k: "note", id: p.id, lat, lon, cm: c, last: c[c.length - 1].at };
}

async function mlLoad() {
  if (!user || !navigator.onLine) return;
  if (ML.busy) {
    ML.again = 1;
    return;
  }
  ML.busy = 1;
  const gen = ML.gen,
    who = user,
    list = [];
  try {
    const n = await (
      await call(
        "GET",
        "/notes/search.json?closed=-1&limit=50&sort=updated_at&order=newest&display_name=" +
          encodeURIComponent(user),
        { timeout: 30000 },
      )
    ).json();
    for (const f of n.features || []) {
      const t = mlNote(f);
      if (t) list.push(t);
      if (list.length >= MLNOTE) break;
    }
    // the changeset list only carries comments_count, the discussion itself has
    // to be asked for changeset by changeset
    const st = mlkget(who);
    if (!st.s) st.s = Date.now();
    await mlscan(st);
    if (gen != ML.gen) return;
    const cache = await mldisc(st),
      cs = {};
    for (const id of Object.keys(st.d)) {
      const c = cache[id] || ML.cs[id];
      if (!c) continue;
      cs[id] = c;
      if (c.t) list.push(c.t);
    }
    if (gen != ML.gen) return;
    ML.cs = cs;
    const h = mlhide(),
      shown = list.filter((t) => (h[t.k + t.id] || 0) < t.last);
    shown.sort((a, b) => b.last - a.last);
    const keep = new Set(shown.slice(0, MLKEEP).map((t) => t.k + t.id)),
      s = mlseen();
    let left = 0;
    // a thread that dropped out of the inbox is dealt with: mark it where it
    // stopped, so a later reply counts as one comment and not the whole thread
    for (const t of ML.list)
      if (!keep.has(t.k + t.id)) {
        s[t.k + t.id] = Math.max(s[t.k + t.id] || 0, t.last);
        delete ML.draft[t.k + t.id];
        left = 1;
      }
    if (left) mlsave(s);
    ML.list = shown.slice(0, MLKEEP);
    ML.done = 1;
    ML.err = "";
    ML.at = Date.now();
  } catch (x) {
    ML.err = x.message;
  } finally {
    ML.busy = 0;
    mlCheck();
    const c = $("mlc");
    if (c && ML.at)
      c.textContent = " " + t("mail.checked", {
        when: ago(new Date(ML.at).toISOString()),
      });
    if (pcur == "ml" && !mledge()) rml();
    if (ML.again) {
      ML.again = 0;
      mlLoad();
    }
  }
}

function mlCheck() {
  const s = mlseen(),
    start = mlkget().s;
  let n = 0;
  for (const t of ML.list) {
    const k = t.k + t.id,
      // no mark at all (never listed before): assume just the newest one is
      // new, rather than counting every comment the thread ever had, and
      // nothing that was already there when the inbox started
      at = k in s
        ? s[k]
        : Math.max(t.cm.length > 1 ? t.cm[t.cm.length - 2].at : 0, start);
    t.fresh = t.cm.filter((m) => !m.mine && m.at > at).length;
    n += t.fresh;
  }
  ML.n = n;
  const b = $("mlb");
  if (!b) return;
  b.hidden = !user || !n;
  b.textContent = t("mail.badge", { n });
}

function mldrop(t) {
  const k = t.k + t.id,
    s = mlseen(),
    h = mlhide();
  s[k] = Math.max(s[k] || 0, t.last);
  h[k] = Math.max(h[k] || 0, t.last);
  mlsave(s);
  mlhides(h);
  delete ML.draft[k];
  delete ML.lab[k];
  ML.list = ML.list.filter((x) => x.k + x.id != k);
}

function mlSeen() {
  if (!user || !ML.done) return;
  const s = mlseen();
  for (const t of ML.list) {
    const k = t.k + t.id;
    s[k] = Math.max(s[k] || 0, t.last);
  }
  mlsave(s);
  const b = $("mlb");
  if (b) b.hidden = true;
}

function mlGo(t) {
  if (t.b) fit(t.b[0], t.b[1], t.b[2], t.b[3]);
  else if (t.lat != null) jump(t.lat, t.lon, 18);
  else {
    msg(t("mail.no_location"));
    return;
  }
  pane("");
}

async function mlReply(t, text) {
  text = String(text).trim();
  if (!text) {
    msg(t("mail.empty_reply"));
    return;
  }
  try {
    if (t.k == "cs") {
      await call("POST", "/changeset/" + t.id + "/comment", {
        auth: 1,
        ct: "application/x-www-form-urlencoded",
        body: new URLSearchParams({ text }),
      });
      msg(t("mail.replied_cs", { id: t.id }));
    } else {
      // nact reports its own failure, and nothing comes back when it failed
      if (!(await nact({ id: t.id }, "comment", text))) return;
      msg(t("mail.replied_note", { id: t.id }));
    }
    mldrop(t);
    await mlLoad();
    // the box we just sent from is still on screen, the poll keeps it
    if (pcur == "ml") rml();
  } catch (x) {
    msg(t("mail.reply_failed", { msg: x.message }), 0, 1);
  }
}

function mlRow(t) {
  const k = t.k + t.id,
    draft = ML.draft[k],
    box = el("div", { className: "mlt" }),
    more = t.cm.length - 2,
    row = el("div");
  box.append(
    el(
      "div",
      null,
      el("b", {
        textContent: t(t.k == "cs" ? "hist.changeset" : "note.name", {
          id: t.id,
        }),
      }),
      " " + ago(new Date(t.last).toISOString()),
      t.lab ? " " + t("mail.new", { n: t.lab }) : "",
    ),
  );
  if (more > 0)
    box.append(el("small", { textContent: t("mail.earlier", { n: more }) }));
  t.cm.slice(-2).forEach((m) =>
    box.append(
      el("pre", {
        textContent:
          m.u +
          " " +
          new Date(m.at).toISOString().slice(0, 10) +
          (m.a ? " " + m.a : "") +
          "\n" +
          (m.text
            ? m.text.length > 400
              ? m.text.slice(0, 400) + "..."
              : m.text
            : t("mail.no_comment")),
      }),
    ),
  );
  if (t.b || t.lat != null)
    row.append(
      el("button", {
        textContent: t("mail.open_map"),
        onclick: () => mlGo(t),
      }),
    );
  row.append(
    el("button", {
      textContent: t(draft != null ? "app.cancel" : "app.reply"),
      onclick: () => {
        if (k in ML.draft) delete ML.draft[k];
        else ML.draft[k] = "";
        rml();
      },
    }),
    el("button", {
      textContent: t("app.dismiss"),
      onclick: () => {
        mldrop(t);
        rml();
      },
    }),
    el("a", {
      href: C.web + (t.k == "cs" ? "/changeset/" : "/note/") + t.id,
      target: "_blank",
      rel: "noopener",
      textContent: "osm",
    }),
  );
  box.append(row);
  if (draft != null) {
    const ta = el("textarea", { rows: 3, cols: 24, value: draft });
    ta.oninput = () => (ML.draft[k] = ta.value);
    box.append(
      ta,
      el("br"),
      el("button", {
        textContent: t("app.send"),
        onclick: () => mlReply(t, ta.value),
      }),
    );
  }
  return box;
}

function rml() {
  const d = $("pml");
  if (!d) return;
  d.textContent = "";
  mlCheck();
  // what was new stays marked for as long as the pane is open
  for (const t of ML.list) {
    const k = t.k + t.id;
    ML.lab[k] = (ML.lab[k] || 0) + t.fresh;
    t.lab = ML.lab[k];
  }
  d.append(
    el("b", { textContent: t("mail.title") }),
    el("small", {
      id: "mlc",
      textContent: ML.at
        ? " " + t("mail.checked", { when: ago(new Date(ML.at).toISOString()) })
        : "",
    }),
    el("br"),
    el("button", { textContent: t("app.refresh"), onclick: mlLoad }),
  );
  if (!user) d.append(el("div", { textContent: t("mail.login") }));
  else if (!ML.done)
    d.append(
      el("div", {
        textContent: t(ML.busy ? "mail.loading" : "mail.empty_ready"),
      }),
    );
  else if (!ML.list.length)
    d.append(el("div", { textContent: t("mail.empty") }));
  else ML.list.forEach((t) => d.append(mlRow(t)));
  if (ML.err)
    d.append(el("small", { textContent: t("mail.last_failed", { msg: ML.err }) }));
  mlSeen();
}

function mlOpen() {
  ML.lab = {};
  rml();
  mlLoad();
}

function mlStart() {
  if (!user || ML.iv) return;
  mlLoad();
  ML.iv = setInterval(() => {
    if (!document.hidden && navigator.onLine) mlLoad();
  }, MLEVERY);
}

function mlClear() {
  clearInterval(ML.iv);
  ML.iv = 0;
  ML.gen++;
  ML.list = [];
  ML.cs = {};
  ML.lab = {};
  ML.draft = {};
  ML.again = 0;
  ML.done = 0;
  ML.at = 0;
  ML.err = "";
  const b = $("mlb");
  if (b) b.hidden = true;
  if (pcur == "ml") rml();
}

// the first version kept one shared map under "ml"
try {
  localStorage.removeItem("ml");
} catch (e) {}

addEventListener("online", mlLoad);
