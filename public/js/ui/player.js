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

// player.js - music player. either the most useful feature or the most useless feature known to mankind.

const MP = { lib: [], q: [], i: -1, shuf: 0, rep: 0, url: "" };

const au = new Audio();

au.preload = "none";

const mb = (n) => Math.round((n || 0) / 1048576);

const stnGet = () => {
  try {
    const r = JSON.parse(localStorage.getItem("stn"));
    if (Array.isArray(r)) return r;
  } catch (e) {}
  return [{ n: "nightwave plaza", u: "https://radio.plaza.one/mp3" }];
};

const stnSet = (r) => {
  try {
    localStorage.setItem("stn", JSON.stringify(r));
  } catch (e) {}
};

const adb = () =>
  new Promise((res, rej) => {
    const r = indexedDB.open("interest-audio", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("t", { keyPath: "id", autoIncrement: true });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

async function adbDo(mode, f) {
  const d = await adb();
  return new Promise((res, rej) => {
    const t = d.transaction("t", mode),
      r = f(t.objectStore("t"));
    t.oncomplete = () => {
      d.close();
      res(r && r.result);
    };
    t.onerror = t.onabort = () => {
      d.close();
      rej(t.error);
    };
  });
}

async function mpLoad() {
  try {
    const all = await adbDo("readonly", (s) => s.getAll());
    MP.lib = all.map((x) => ({ id: x.id, name: x.name, size: x.blob.size }));
  } catch (e) {
    MP.lib = [];
  }
  mpLists();
}

async function mpImport(files) {
  let n = 0;
  for (const f of files) {
    if (
      !/^audio\//.test(f.type) &&
      !/\.(mp3|ogg|opus|flac|wav|m4a|aac)$/i.test(f.name)
    )
      continue;
    try {
      await adbDo("readwrite", (s) =>
        s.add({ name: f.name.replace(/\.[^.]+$/, ""), blob: f }),
      );
      n++;
    } catch (e) {
      msg(t("player.import_failed", { name: f.name }), 0, 1);
      break;
    }
  }
  if (n) msg(t("player.imported", { n }), true);
  if (navigator.storage && navigator.storage.persist)
    navigator.storage.persist();
  await mpLoad();
  mpUsage();
}

async function mpDel(id) {
  try {
    await adbDo("readwrite", (s) => s.delete(id));
  } catch (e) {}
  await mpLoad();
  mpUsage();
}

async function mpPlay(i) {
  const it = MP.q[i];
  if (!it) return;
  MP.i = i;
  if (MP.url) {
    URL.revokeObjectURL(MP.url);
    MP.url = "";
  }
  try {
    if (it.id) {
      const r = await adbDo("readonly", (s) => s.get(it.id));
      if (!r) {
        msg(t("player.track_missing"));
        return;
      }
      MP.url = URL.createObjectURL(r.blob);
      au.src = MP.url;
    } else au.src = it.u;
    mpMeta();
    mpCtl();
    await au.play();
  } catch (e) {
    if (e.name != "AbortError") msg(t("player.playback_failed"), 0, 1);
  }
  mpCtl();
}

function mpNext(d) {
  const n = MP.q.length;
  if (!n) return;
  let i;
  if (MP.shuf && n > 1) {
    do i = Math.floor(Math.random() * n);
    while (i == MP.i);
  } else i = MP.i + d;
  if (i >= n) {
    if (!MP.rep) {
      mpCtl();
      return;
    }
    i = 0;
  }
  if (i < 0) i = n - 1;
  mpPlay(i);
}

function mpToggle() {
  const it = MP.q[MP.i];
  if (it && !au.paused) au.pause();
  else if (it && it.u) mpPlay(MP.i);
  else if (it) au.play().catch(() => {});
  else if (MP.q.length) mpPlay(0);
  else openPane("mp");
}

function mpMeta() {
  if (!("mediaSession" in navigator)) return;
  const it = MP.q[MP.i];
  navigator.mediaSession.metadata = it
    ? new MediaMetadata({ title: it.name, artist: it.u ? "radio" : "interest" })
    : null;
}

function mpCtl() {
  const it = MP.q[MP.i],
    b = $("mpb");
  b.hidden = !it;
  if (it)
    b.textContent = t(au.paused ? "player.play" : "player.pause", {
      name: it.name,
    });
  if ("mediaSession" in navigator)
    navigator.mediaSession.playbackState = it
      ? au.paused
        ? "paused"
        : "playing"
      : "none";
  if (!$("mpp")) return;
  $("mpp").textContent = t(au.paused ? "app.play" : "app.pause");
  $("mps").textContent = t("player.shuffle", {
    state: t(MP.shuf ? "app.on" : "app.off"),
  });
  $("mpr").textContent = t("player.repeat", {
    state: t(["app.off", "player.all", "player.one"][MP.rep]),
  });
  $("mpn").textContent = it ? it.name : t("player.nothing");
}

function mpTime() {
  const k = $("mpk");
  if (!k) return;
  const ok = isFinite(au.duration) && au.duration > 0;
  k.hidden = !ok;
  if (ok) {
    k.max = au.duration;
    k.value = au.currentTime;
  }
}

async function mpUsage() {
  const d = $("mpu");
  if (!d || !navigator.storage || !navigator.storage.estimate) return;
  const e = await navigator.storage.estimate(),
    p = navigator.storage.persisted ? await navigator.storage.persisted() : 0;
  d.textContent = t("player.storage", {
    used: mb(e.usage),
    total: mb(e.quota),
    state: t(p ? "player.persistent" : "player.evicted"),
  });
}

function mpLists() {
  const l = $("mpl"),
    s = $("mst");
  if (!l || !s) return;
  l.textContent = "";
  if (!MP.lib.length) l.append(t("player.no_tracks"));
  MP.lib.forEach((tr, i) =>
    l.append(
      el(
        "div",
        null,
        el("button", {
          textContent: t("player.track", {
            name: tr.name,
            size: (tr.size / 1048576).toFixed(1),
          }),
          onclick: () => {
            MP.q = MP.lib.map((x) => ({ id: x.id, name: x.name }));
            mpPlay(i);
          },
        }),
        el("button", {
          textContent: "+",
          title: t("player.queue"),
          onclick: () => {
            MP.q.push({ id: tr.id, name: tr.name });
            msg(t("player.queued", { name: tr.name }), true);
          },
        }),
        el("button", {
          textContent: "x",
          title: t("app.delete"),
          onclick: () => mpDel(tr.id),
        }),
      ),
    ),
  );
  s.textContent = "";
  const st = stnGet();
  st.forEach((x, i) =>
    s.append(
      el(
        "div",
        null,
        el("button", {
          textContent: x.n,
          onclick: () => {
            MP.q = st.map((y) => ({ u: y.u, name: y.n }));
            mpPlay(i);
          },
        }),
        el("button", {
          textContent: "x",
          title: t("app.remove"),
          onclick: () => {
            st.splice(i, 1);
            stnSet(st);
            mpLists();
          },
        }),
      ),
    ),
  );
}

function mpOpen() {
  mpLoad();
  mpUsage();
  mpCtl();
  mpTime();
}

function mpInit() {
  const d = $("pmp"),
    // only the play button has an id. passing id: undefined to el() made
    // Object.assign write the string "undefined" as an id on the others.
    btn = (t, f, id) => {
      const b = el("button", { textContent: t, onclick: f });
      if (id) b.id = id;
      return b;
    },
    fi = el("input", {
      type: "file",
      accept: "audio/*,.mp3,.ogg,.opus,.flac,.wav,.m4a,.aac",
      multiple: true,
      onchange: () => {
        const f = [...fi.files];
        fi.value = "";
        mpImport(f);
      },
    }),
    sk = el("input", {
      type: "range",
      id: "mpk",
      min: 0,
      max: 1,
      step: 0.1,
      value: 0,
      hidden: true,
      oninput: () => {
        if (isFinite(au.duration)) au.currentTime = +sk.value;
      },
    }),
    sn = el("input", { size: 12, placeholder: t("player.station_name") }),
    su = el("input", { size: 24, placeholder: "https://host/stream" });
  d.append(
    el("b", { textContent: t("tb.music") }),
    el("div", { id: "mpn" }),
    btn(t("app.prev"), () => mpNext(-1)),
    btn(t("app.play"), mpToggle, "mpp"),
    btn(t("app.next"), () => mpNext(1)),
    btn(
      t("player.shuffle", { state: t("app.off") }),
      () => {
        MP.shuf ^= 1;
        mpCtl();
      },
      "mps",
    ),
    btn(
      t("player.repeat", { state: t("app.off") }),
      () => {
        MP.rep = (MP.rep + 1) % 3;
        mpCtl();
      },
      "mpr",
    ),
    el("br"),
    sk,
    el("hr"),
    el("b", { textContent: t("player.library") }),
    el("br"),
    fi,
    el("div", { id: "mpl" }),
    el("div", { id: "mpu" }),
    el("hr"),
    el("b", { textContent: t("player.radio") }),
    el("br"),
    sn,
    su,
    btn(t("app.add"), () => {
      const n = sn.value.trim(),
        u = su.value.trim();
      if (!n || !/^https:\/\/\S+$/.test(u)) {
        msg(t("player.station_bad"));
        return;
      }
      const st = stnGet();
      st.push({ n, u });
      stnSet(st);
      sn.value = su.value = "";
      mpLists();
    }),
    el("div", { id: "mst" }),
  );
  au.onplay = au.onpause = mpCtl;
  au.onloadedmetadata = au.ontimeupdate = mpTime;
  au.onerror = () => {
    if (au.getAttribute("src")) msg(t("player.playback_failed"), 0, 1);
  };
  au.onended = () => {
    if (MP.rep == 2) {
      au.currentTime = 0;
      au.play();
    } else mpNext(1);
  };
  if ("mediaSession" in navigator) {
    const h = {
      play: mpToggle,
      pause: mpToggle,
      previoustrack: () => mpNext(-1),
      nexttrack: () => mpNext(1),
    };
    for (const k in h)
      try {
        navigator.mediaSession.setActionHandler(k, h[k]);
      } catch (e) {}
  }
}

i18nWhenReady(mpInit);
