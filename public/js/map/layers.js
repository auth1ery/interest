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

// layers.js - panes, imagery and gpx layers...

const wpts = [],
  GPXF = [];

let gpxId = 0;

function gpx(s, dat) {
  const d = new DOMParser().parseFromString(s, "text/xml"),
    t = CRS.epoch(),
    cv =
      dat && CRS.moves(dat) ? (la, lo) => CRS.toWgs(dat, la, lo, 0, t) : null,
    out = { lines: [], pts: [] };
  if (d.getElementsByTagName("parsererror").length) return null;
  const ll = (e) => {
    const la = e.getAttribute("lat"),
      lo = e.getAttribute("lon");
    if (la === null || lo === null || !la.trim() || !lo.trim()) return null;
    let a = +la,
      o = +lo;
    if (cv) [a, o] = cv(a, o);
    a = +a;
    o = +o;
    // a single bad point used to produce an all NaN bbox and fit() then moved
    // the whole editor to null island (or worse)
    if (!Number.isFinite(a) || !Number.isFinite(o)) return null;
    return [X(o), Y(a)];
  };
  [
    ["trkseg", "trkpt"],
    ["rte", "rtept"],
  ].forEach(([a, b]) => {
    const sg = d.getElementsByTagName(a);
    for (let i = 0; i < sg.length; i++) {
      const p = sg[i].getElementsByTagName(b),
        r = new Float64Array(p.length * 2);
      let n = 0,
        x0 = 9,
        y0 = 9,
        x1 = -9,
        y1 = -9;
      for (let k = 0; k < p.length; k++) {
        const q = ll(p[k]);
        if (!q) continue;
        const [x, y] = q;
        r[2 * n] = x;
        r[2 * n + 1] = y;
        n++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      if (n > 1)
        out.lines.push({ a: r.slice(0, 2 * n), b: [x0, y0, x1, y1] });
    }
  });
  const w = d.getElementsByTagName("wpt");
  for (let i = 0; i < w.length; i++) {
    const q = ll(w[i]),
      nm = w[i].getElementsByTagName("name")[0];
    if (q) out.pts.push({ x: q[0], y: q[1], n: nm ? nm.textContent.trim() : "" });
  }
  return out;
}

function gpxList() {
  const d = $("gl");
  if (!d) return;
  d.textContent = "";
  for (const f of GPXF)
    d.append(
      el(
        "div",
        null,
        el(
          "label",
          null,
          el("input", {
            type: "checkbox",
            checked: !!f.on,
            onchange: (e) => {
              f.on = e.target.checked ? 1 : 0;
              draw();
            },
          }),
          " " + f.name + " ",
        ),
        el("button", {
          textContent: t("app.zoom"),
          onclick: () => fit(...f.b),
        }),
        el("button", {
          textContent: "x",
          title: t("app.remove"),
          onclick: () => removeGpx(f.id),
        }),
      ),
    );
}

function removeGpx(id) {
  for (let i = lines.length - 1; i >= 0; i--)
    if (lines[i].f == id) lines.splice(i, 1);
  for (let i = wpts.length - 1; i >= 0; i--)
    if (wpts[i].f == id) wpts.splice(i, 1);
  const i = GPXF.findIndex((f) => f.id == id);
  if (i >= 0) GPXF.splice(i, 1);
  gpxList();
  draw();
}

function addLines(r, name, nofit) {
  if (!r || (!r.lines.length && !r.pts.length)) {
    msg(t("gpx.no_track"));
    return;
  }
  const id = ++gpxId;
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9;
  for (const l of r.lines) {
    l.f = id;
    x0 = Math.min(x0, l.b[0]);
    y0 = Math.min(y0, l.b[1]);
    x1 = Math.max(x1, l.b[2]);
    y1 = Math.max(y1, l.b[3]);
  }
  for (const p of r.pts) {
    p.f = id;
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  if (![x0, y0, x1, y1].every(Number.isFinite) || x1 < x0 || y1 < y0) {
    msg(t("gpx.no_coords"));
    return;
  }
  if (x1 - x0 < 1e-6) {
    x0 -= 1e-5;
    x1 += 1e-5;
  }
  if (y1 - y0 < 1e-6) {
    y0 -= 1e-5;
    y1 += 1e-5;
  }
  lines.push(...r.lines);
  wpts.push(...r.pts);
  GPXF.push({
    id,
    name: name || t("gpx.name", { id }),
    on: 1,
    b: [x0, y0, x1, y1],
  });
  gpxList();
  if (!nofit) fit(x0, y0, x1, y1);
}

$("gf").onchange = async (e) => {
  const fl = [...e.target.files];
  e.target.value = "";
  await gpxFiles(fl);
};

$("mw").addEventListener("dragover", (e) => {
  if (e.dataTransfer && [...e.dataTransfer.types].includes("Files"))
    e.preventDefault();
});

$("mw").addEventListener("drop", (e) => {
  e.preventDefault();
  gpxFiles([...e.dataTransfer.files]);
});

$("gc").onclick = () => {
  lines.length = 0;
  wpts.length = 0;
  GPXF.length = 0;
  gpxList();
  draw();
};

async function loadTrace(t) {
  try {
    const x = await (
      await call("GET", "/gpx/" + t.id + "/data.xml", {
        auth: 1,
        timeout: 60000,
      })
    ).text();
    addLines(gpx(x), t.n);
  } catch (er) {
    msg(t("traces.load_failed", { msg: er.message }), 0, 1);
  }
}

function traceUI(d, all) {
  d.textContent = "";
  const box = el("div");
  let n = 50;
  const paint = () => {
    const q = inp.value.trim().toLowerCase(),
      m = all.filter((t) => t.n.toLowerCase().includes(q));
    box.textContent = "";
    m.slice(0, n).forEach((t) =>
      box.append(
        el(
          "div",
          null,
          el("button", { textContent: t.n, onclick: () => loadTrace(t) }),
          " ",
          el("small", { textContent: t.d }),
        ),
      ),
    );
    if (m.length > n)
      box.append(
        el("button", {
          textContent: t("imagery.more", { n: m.length - n }),
          onclick: () => {
            n += 50;
            paint();
          },
        }),
      );
    if (!m.length) box.append(t("imagery.no_traces"));
  };
  const inp = el("input", {
    size: 24,
    placeholder: t("imagery.filter_traces"),
    oninput: () => {
      n = 50;
      paint();
    },
  });
  d.append(inp, box);
  paint();
}

$("mt").onclick = async () => {
  if (!need()) return;
  const d = $("tl");
  d.textContent = t("app.loading_dots");
  try {
    const x = new DOMParser()
        .parseFromString(
          await (
            await call("GET", "/user/gpx_files", {
              auth: 1,
              timeout: 30000,
            })
          ).text(),
          "text/xml",
        )
        .getElementsByTagName("gpx_file"),
      all = [];
    for (let i = 0; i < x.length; i++) {
      const id = +x[i].getAttribute("id");
      all.push({
        id,
        n: x[i].getAttribute("name") || t("gpx.trace_name", { id }),
        d: (x[i].getAttribute("timestamp") || "").slice(0, 10),
      });
    }
    all.sort((a, b) => b.id - a.id);
    traceUI(d, all);
  } catch (er) {
    d.textContent = "";
    msg(t("traces.failed", { msg: er.message }), 0, 1);
  }
};

const cuHist = () => {
  try {
    const r = JSON.parse(localStorage.getItem("cul") || "[]");
    return Array.isArray(r) ? r : [];
  } catch (e) {
    return [];
  }
};

function cuRemember(v) {
  const r = cuHist().filter((x) => x != v);
  r.unshift(v);
  try {
    localStorage.setItem("cul", JSON.stringify(r.slice(0, 6)));
  } catch (e) {}
}

function bgInit() {
  if (!SRC[src]) src = "osm";
  try {
    const o = JSON.parse(localStorage.getItem("offs") || "{}");
    // null/array/string from an old or damaged entry used to make OFFS[src]
    // throw during startup and take the whole editor down with it
    OFFS = o && typeof o == "object" && !Array.isArray(o) ? o : {};
  } catch (e) {
    OFFS = {};
  }
  BR = Math.min(1, Math.max(0.2, +localStorage.getItem("brt") || 1));
  $("br").value = Math.round(BR * 100);
  const d = $("bgl");
  d.textContent = "";
  $("psr").textContent = "";
  for (const k in SRC) {
    const o = SRC[k];
    d.append(
      el(
        "div",
        null,
        el(
          "label",
          null,
          el("input", {
            type: "radio",
            name: "bg",
            value: k,
            checked: k == src,
            onchange: () => setSrc(k),
          }),
          " " + o.n,
        ),
      ),
    );
  }
  const ci = el("input", {
    size: 28,
    placeholder: "https://host/{z}/{x}/{y}.png",
    value: SRC.custom.u,
    spellcheck: false,
  });
  ci.setAttribute("list", "cul");
  ci.onchange = () => {
    const v = ci.value.trim();
    if (v && !okTms(v)) {
      msg(t("imagery.tms_bad"));
      return;
    }
    SRC.custom.u = v;
    try {
      localStorage.setItem("cu", v);
    } catch (e) {}
    if (v) cuRemember(v);
    for (const k of [...tc.keys()]) if (k.startsWith("custom/")) tcEvict(k);
    if (v) src = "custom";
    bgInit();
  };
  const ss = el(
    "select",
    {
      onchange: () => {
        SW.src = ss.value;
        draw();
      },
    },
    ...Object.keys(SRC)
      .filter((k) => k != "none")
      .map((k) =>
        el("option", {
          value: k,
          textContent: SRC[k].n,
          selected: k == SW.src,
        }),
      ),
  );
  d.append(
    el("div", null, el("small", { textContent: t("imagery.custom_url") + " " }), ci),
    el(
      "datalist",
      { id: "cul" },
      ...cuHist().map((v) => el("option", { value: v })),
    ),
    el(
      "div",
      null,
      el(
        "label",
        null,
        el("input", {
          type: "checkbox",
          checked: SW.on,
          onchange: (e) => {
            SW.on = e.target.checked;
            draw();
          },
        }),
        " " + t("imagery.swipe") + " ",
      ),
      ss,
    ),
    el("small", {
      textContent: t("imagery.nudge"),
    }),
    el(
      "div",
      null,
      el("button", {
        textContent: t("imagery.reset_offsets"),
        onclick: () => {
          OFFS = {};
          offSave();
          offIn();
          draw();
          msg(t("imagery.reset_offsets"), true);
        },
      }),
      el("button", { textContent: t("imagery.reload"), onclick: tilesRetry }),
    ),
  );
  setSrc(src);
  rsearch($("psr"));
}

let pcur = "";

function pane(n) {
  if (n === pcur) n = "";
  pcur = n;
  $("pane").hidden = !n;
  $("pane").classList.toggle("wide", n == "sc" || n == "set");
  if (n) uiPush();
  else if (!sheetOn) uiPop();
  for (const s of [
    "bg",
    "dt",
    "st",
    "hl",
    "sr",
    "vl",
    "sc",
    "fd",
    "mp",
    "sv",
    "ov",
    "ml",
    "set",
  ])
    $("p" + s).hidden = s != n;
  if (n == "sr") {
    const i = $("psr").querySelector("input");
    if (i) i.focus();
  }
  if (n == "vl") rvl();
  if (n == "sc") rscript();
  if (n == "fd") rfind();
  if (n == "mp") mpOpen();
  if (n == "ov") ovOpen();
  if (n == "ml") mlOpen();
  if (n == "set") rsettings();
}

async function gpxFiles(fl) {
  const dat = $("gd").checked ? CRSUI.sel().d : "";
  for (const f of fl) {
    if (/\.osc$/i.test(f.name)) importOsc(await f.text());
    else if (/\.(gpx|xml)$/i.test(f.name)) {
      const s = await f.text();
      if (/<osmChange/i.test(s.slice(0, 2000))) importOsc(s);
      else addLines(gpx(s, dat), f.name);
    }
  }
}

if ("launchQueue" in window)
  launchQueue.setConsumer(async (p) => {
    if (!p.files || !p.files.length) return;
    gpxFiles(await Promise.all(p.files.map((h) => h.getFile())));
  });

const openPane = (n) => {
  if (pcur != n) pane(n);
};

function setSrc(k) {
  src = k;
  try {
    localStorage.setItem("bg", k);
  } catch (e) {}
  $("at").textContent = SRC[k].a;
  offIn();
  draw();
}

const offIn = () => {
  const o = OFFS[src] || [0, 0];
  $("ox").value = o[0];
  $("oy").value = o[1];
};

const offSave = () => {
  try {
    localStorage.setItem("offs", JSON.stringify(OFFS));
  } catch (e) {}
};

["ox", "oy"].forEach((id, i) => {
  $(id).onchange = (e) => {
    const o = OFFS[src] || [0, 0];
    o[i] = +e.target.value || 0;
    OFFS[src] = o;
    offSave();
    draw();
  };
});

$("or").onclick = () => {
  OFFS[src] = [0, 0];
  offSave();
  offIn();
  draw();
};

$("wf").onchange = (e) => {
  WF = e.target.checked;
  draw();
};
