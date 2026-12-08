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

// sidebar.js - sidebar and sheet content: selection, save panel, notes, popup menu

function rsel() {
  if (typeof acHide === "function") acHide();
  const d = $("sl");
  d.textContent = "";
  rab();
  const back = el("button", {
    textContent: view == "save" ? "back" : MOB() ? "done" : "close",
    onclick: () => acts.close(),
  });
  if (view == "save") {
    rsave(d, back);
    return;
  }
  if (MS.size > 1) {
    rmulti(d, back);
    return;
  }
  if (pnote) {
    const ta = el("textarea", { rows: 4, cols: 30 });
    d.append(
      back,
      el("br"),
      "new note at " + LAT(pnote.y).toFixed(5) + ", " + LON(pnote.x).toFixed(5),
      el("br"),
      ta,
      el("br"),
      el("button", {
        textContent: "post note",
        onclick: () => postNote(ta.value),
      }),
    );
    return;
  }
  if (!sel) {
    if (!MOB()) rsearch(d);
    d.append(el("pre", { textContent: hint[tool] }));
    rpanels(d, null);
    rlist(d);
    rvalid(d);
    return;
  }
  const o = selo();
  if (!o) {
    sel = null;
    rsel();
    return;
  }
  if (sel.t == "o") {
    d.append(back, el("br"));
    rnote(d, o);
    return;
  }
  const k = sel.t == "n" ? "node" : sel.t == "w" ? "way" : "relation",
    info =
      sel.t == "n"
        ? Number.isFinite(o.lat) && Number.isFinite(o.lon)
          ? o.lat + "," + o.lon
          : "position unknown"
        : sel.t == "w"
          ? "(" + o.n.length + " nodes, " + meas(o) + ")"
          : "(" + o.m.length + " members)",
    lk = (u, t) =>
      el("a", { href: u, target: "_blank", rel: "noopener", textContent: t });
  d.append(
    back,
    " ",
    k + " " + o.id + (o.id > 0 ? " v" + o.v : " new") + " " + info + " ",
  );
  if (o.id > 0)
    d.append(
      lk(C.web + "/" + k + "/" + o.id, "osm"),
      " ",
      lk(C.web + "/" + k + "/" + o.id + "/history", "history"),
      " ",
      lk(C.web + "/edit?editor=id&" + k + "=" + o.id, "id"),
      " ",
      lk("https://level0.osmz.ru/?url=" + k + "/" + o.id, "level0"),
    );
  rhist(d, o, k);
  d.append(el("div", { id: "ph" }));
  if (ppick) rpick(d, o);
  rfields(d, o);
  if (tmode == "text") rtext(d, o);
  else rtags(d, o);
  rrecent(d, o);
  d.append(el("div", { id: "is" }), el("div", { id: "tgd" }));
  updHead();
  showGuide("");
  if (sel.t == "r") rmembers(d, o);
  else rrels(d, o);
  rpanels(d, o);
  d.append(el("br"));
  ops().forEach(([l, f]) =>
    d.append(el("button", { textContent: l, onclick: f })),
  );
}

function rsave(d, back) {
  vnow();
  const cm = el("input", {
    size: 30,
    placeholder: "changeset comment",
    value: cmt,
    oninput: () => {
      cmt = cm.value;
      try {
        localStorage.setItem("cm", cmt);
      } catch (e) {}
    },
  });
  cm.setAttribute("list", "cml");
  cm.setAttribute("autocomplete", "off");
  const sg = el("button", {
    textContent: "suggest",
    onclick: () => {
      cmt = suggestComment();
      cm.value = cmt;
      try {
        localStorage.setItem("cm", cmt);
      } catch (e) {}
    },
  });
  const sr = el("input", {
    size: 30,
    placeholder: "source (optional)",
    value: srcv,
    oninput: () => {
      srcv = sr.value;
      try {
        localStorage.setItem("sv", srcv);
      } catch (e) {}
    },
  });
  const n = P.c + P.m + P.d;
  d.append(
    back,
    el("br"),
    el("b", { textContent: "upload to openstreetmap" }),
    el("br"),
    cm,
    sg,
    el("br"),
    sr,
    el("br"),
    el("div", {
      className: "head",
      textContent:
        "changes: +" +
        P.c +
        " ~" +
        P.m +
        " -" +
        P.d +
        (n > 9000 ? " (" + n + " of 10000 max)" : ""),
    }),
  );
  if (VAL.list.length)
    d.append(
      el(
        "div",
        null,
        el("button", {
          textContent: VAL.list.length + " issue(s), review before upload",
          onclick: () => openPane("vl"),
        }),
      ),
    );
  rdiff(d);
  d.append(
    el("br"),
    el("button", {
      id: "upb",
      textContent: upBusy ? "uploading..." : "upload",
      disabled: !!upBusy,
      onclick: upload,
    }),
    el("button", { textContent: "download .osc", onclick: exportOsc }),
    el("button", {
      textContent: "discard",
      disabled: !!upBusy,
      onclick: () => {
        if (upBusy || !confirm("discard all changes?")) return;
        reset();
      },
    }),
  );
}

function rnote(d, n) {
  d.append(
    "note " + n.id + " (" + (n.open ? "open" : "closed") + ") ",
    el("a", {
      href: C.web + "/note/" + n.id,
      target: "_blank",
      rel: "noopener",
      textContent: "osm",
    }),
  );
  for (const m of n.c)
    d.append(
      el("pre", {
        textContent:
          (m.user || "anon") +
          " " +
          String(m.date).slice(0, 10) +
          " " +
          m.action +
          "\n" +
          (m.text || ""),
      }),
    );
  const ta = el("textarea", { rows: 3, cols: 30 });
  d.append(
    ta,
    el("br"),
    el("button", {
      textContent: "comment",
      onclick: () => nact(n, "comment", ta.value),
    }),
    el("button", {
      textContent: n.open ? "resolve" : "reopen",
      onclick: () => nact(n, n.open ? "close" : "reopen", ta.value),
    }),
  );
}

function popup(items, x, y) {
  const d = $("pk");
  d.textContent = "";
  items.forEach(([l, f]) =>
    d.append(
      el("button", {
        textContent: l,
        onclick: () => {
          d.hidden = true;
          f();
        },
      }),
    ),
  );
  d.append(
    el("button", {
      textContent: "cancel",
      onclick: () => {
        d.hidden = true;
      },
    }),
  );
  d.hidden = false;
  if (MOB()) {
    // mobile.css lays it out as a bottom list, so drop leftover desktop coords
    d.style.left = d.style.top = d.style.right = d.style.bottom = "";
  } else {
    d.style.right = "auto";
    d.style.bottom = "auto";
    d.style.left = Math.max(0, Math.min(x, CW - 170)) + "px";
    d.style.top = Math.max(0, Math.min(y, CH - 24 * (items.length + 1))) + "px";
  }
}
