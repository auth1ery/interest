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

function gpx(s, dat) {
  const d = new DOMParser().parseFromString(s, "text/xml"),
    out = [],
    t = CRS.epoch(),
    cv =
      dat && CRS.moves(dat) ? (la, lo) => CRS.toWgs(dat, la, lo, 0, t) : null;
  if (d.getElementsByTagName("parsererror").length) return null;
  [
    ["trkseg", "trkpt"],
    ["rte", "rtept"],
  ].forEach(([a, b]) => {
    const sg = d.getElementsByTagName(a);
    for (let i = 0; i < sg.length; i++) {
      const p = sg[i].getElementsByTagName(b),
        r = new Float64Array(p.length * 2);
      let x0 = 9,
        y0 = 9,
        x1 = -9,
        y1 = -9;
      for (let k = 0; k < p.length; k++) {
        let la = +p[k].getAttribute("lat"),
          lo = +p[k].getAttribute("lon");
        if (cv) [la, lo] = cv(la, lo);
        const x = X(lo),
          y = Y(la);
        r[2 * k] = x;
        r[2 * k + 1] = y;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      if (p.length > 1) out.push({ a: r, b: [x0, y0, x1, y1] });
    }
  });
  return out;
}

function addLines(r) {
  if (!r || !r.length) {
    msg("no track in file");
    return;
  }
  lines.push(...r);
  let x0 = 9,
    y0 = 9,
    x1 = -9,
    y1 = -9;
  for (const l of r) {
    x0 = Math.min(x0, l.b[0]);
    y0 = Math.min(y0, l.b[1]);
    x1 = Math.max(x1, l.b[2]);
    y1 = Math.max(y1, l.b[3]);
  }
  fit(x0, y0, x1, y1);
}

$("gf").onchange = async (e) => {
  // girlfriend???? thats something ill never get
  const dat = $("gd").checked ? CRSUI.sel().d : "";
  for (const f of e.target.files) addLines(gpx(await f.text(), dat));
  e.target.value = "";
};

$("gc").onclick = () => {
  lines.length = 0;
  draw();
};

$("mt").onclick = async () => {
  if (!need()) return;
  const d = $("tl");
  d.textContent = "loading...";
  try {
    const x = new DOMParser()
      .parseFromString(
        await (await call("GET", "/user/gpx_files", { auth: 1 })).text(),
        "text/xml",
      )
      .getElementsByTagName("gpx_file");
    d.textContent = "";
    if (!x.length) d.textContent = "no traces";
    for (let i = 0; i < Math.min(x.length, 100); i++) {
      const id = x[i].getAttribute("id"),
        nm = x[i].getAttribute("name");
      d.append(
        el(
          "div",
          null,
          el("button", {
            textContent: nm,
            onclick: async () => {
              try {
                addLines(
                  gpx(
                    await (
                      await call("GET", "/gpx/" + id + "/data.xml", {
                        auth: 1,
                      })
                    ).text(),
                  ),
                );
              } catch (er) {
                msg("trace failed: " + er.message);
              }
            },
          }),
        ),
      );
    }
  } catch (er) {
    d.textContent = "";
    msg("traces failed: " + er.message);
  }
};

let pcur = "";

function pane(n) {
  if (n === pcur) n = "";
  pcur = n;
  $("pane").hidden = !n;
  $("pane").classList.toggle("wide", n == "sc");
  if (n) uiPush();
  else if (!sheetOn) uiPop();
  for (const s of ["bg", "dt", "st", "hl", "sr", "vl", "sc"])
    $("p" + s).hidden = s != n;
  if (n == "sr") {
    const i = $("psr").querySelector("input");
    if (i) i.focus();
  }
  if (n == "vl") rvl();
  if (n == "sc") rscript();
}

const openPane = (n) => {
  if (pcur != n) pane(n);
};

function setSrc(k) {
  src = k;
  localStorage.setItem("bg", k);
  $("at").textContent = SRC[k].a;
  offIn();
  draw();
}

const offIn = () => {
  const o = OFFS[src] || [0, 0];
  $("ox").value = o[0];
  $("oy").value = o[1];
};

const offSave = () => localStorage.setItem("offs", JSON.stringify(OFFS));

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

function bgInit() {
  if (!SRC[src]) src = "osm";
  try {
    OFFS = JSON.parse(localStorage.getItem("offs") || "{}");
  } catch (e) {}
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
  ci.onchange = () => {
    const v = ci.value.trim();
    if (v && !okTms(v)) {
      msg("tms url needs https and {z} {x} {y} or {-y}");
      return;
    }
    SRC.custom.u = v;
    localStorage.setItem("cu", v);
    for (const k of [...tc.keys()]) if (k.startsWith("custom/")) tc.delete(k);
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
    el("div", null, el("small", { textContent: "custom tms url " }), ci),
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
        " swipe vs ",
      ),
      ss,
    ),
    el("small", {
      textContent: "alt+arrows nudge imagery, shift for 2 m",
    }),
  );
  setSrc(src);
  rsearch($("psr"));
}
