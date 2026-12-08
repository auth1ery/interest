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

// dsui.js - dataScript pane: editor, documentation, saved scripts, context buttons

const DSUI = {
  tab: "edit",
  name: "",
  code: localStorage.getItem("dsd") || DSDEFAULT,
  out: null,
  q: "",
};

const dsSaved = () => {
  try {
    const r = JSON.parse(localStorage.getItem("dss") || "[]");
    return Array.isArray(r) ? r : [];
  } catch (e) {
    return [];
  }
};

const dsPut = (a) => {
  try {
    localStorage.setItem("dss", JSON.stringify(a));
  } catch (e) {}
};

const dsFor = (c) =>
  ((c.match(/^\s*--@for\s+(\w+)/m) || [])[1] || "").toLowerCase();

const dsMut =
  /:(set|remove|delete|move|shift|reverse)\(|create_|\.tags\.\w+\s*=[^=]|\.tags\[[^\]]+\]\s*=[^=]/;

function dsCode(c) {
  DSUI.code = c;
  try {
    localStorage.setItem("dsd", c);
  } catch (e) {}
}

function dsRunUI(code) {
  if (upBusy) {
    msg(t("edit.upload_in_progress"));
    return;
  }
  DSUI.out = dsExec(code);
  const o = DSUI.out;
  msg(
    o.err
      ? t("ds.failed", { msg: o.err })
      : t("ds.done", {
          created: o.n[0],
          changed: o.n[1],
          deleted: o.n[2],
        }),
    0,
    o.err ? 1 : 0,
  );
  if (o.err) DSUI.tab = "edit";
  if (o.err || o.logs.length) openPane("sc");
  if (pcur == "sc") rscript();
  rsel();
  draw();
}

function rscript() {
  const d = $("psc");
  d.textContent = "";
  d.append(
    el("b", { textContent: t("ds.title") + " " }),
    ...["edit", "docs", "saved"].map((k) =>
      el("button", {
        textContent: DSUI.tab == k
          ? "[" + t("ds.tab_" + k) + "]"
          : t("ds.tab_" + k),
        onclick: () => {
          DSUI.tab = k;
          rscript();
        },
      }),
    ),
  );
  if (DSUI.tab == "edit") rsedit(d);
  else if (DSUI.tab == "docs") rsdocs(d);
  else rssaved(d);
}

function rsedit(d) {
  const ta = el("textarea", {
      rows: 14,
      className: "dsa",
      value: DSUI.code,
      spellcheck: false,
      wrap: "off",
    }),
    nm = el("input", {
      size: 20,
      placeholder: t("ds.name_placeholder"),
      value: DSUI.name,
      oninput: () => (DSUI.name = nm.value),
    });
  ta.oninput = () => dsCode(ta.value);
  ta.onkeydown = (e) => {
    if (e.key == "Tab") {
      e.preventDefault();
      ta.setRangeText("  ", ta.selectionStart, ta.selectionEnd, "end");
      ta.oninput();
    } else if (e.key == "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      dsRunUI(ta.value);
    }
  };
  d.append(
    el("br"),
    ta,
    el("br"),
    el("button", {
      textContent: t("ds.run_shortcut"),
      onclick: () => dsRunUI(ta.value),
    }),
  );
  if (DSUI.out && DSUI.out.tx)
    d.append(
      el("button", {
        textContent: t("ds.undo_run"),
        onclick: () => {
          undo();
          DSUI.out = null;
          rscript();
        },
      }),
    );
  d.append(
    el("button", {
      textContent: t("ds.new"),
      onclick: () => {
        dsCode("");
        DSUI.name = "";
        DSUI.out = null;
        rscript();
      },
    }),
    el("br"),
    nm,
    el("button", {
      textContent: t("action.save"),
      onclick: () => {
        const n = nm.value.trim();
        if (!n) {
          msg(t("ds.no_name"));
          return;
        }
        const a = dsSaved().filter((s) => s.n != n);
        a.push({ n, c: ta.value });
        dsPut(a);
        msg(t("ds.saved", { name: n }));
      },
    }),
  );
  const o = DSUI.out;
  if (o) {
    d.append(
      el("div", {
        className: o.err ? "del" : "head",
        textContent: o.err
          ? t("ds.err", { msg: o.err })
          : t("ds.summary", {
              ms: o.ms,
              created: o.n[0],
              changed: o.n[1],
              deleted: o.n[2],
            }),
      }),
    );
    if (o.logs.length) d.append(el("pre", { textContent: o.logs.join("\n") }));
  }
}

function rsdocs(d) {
  const list = el("div"),
    q = el("input", {
      size: 24,
      placeholder: t("ds.search"),
      value: DSUI.q,
    }),
    fill = () => {
      list.textContent = "";
      const w = DSUI.q.toLowerCase().split(/\s+/).filter(Boolean);
      DSDOCS.forEach((s) => {
        const hay = (
          s.t +
          " " +
          s.b +
          " " +
          (s.ex || []).join(" ")
        ).toLowerCase();
        if (!w.every((x) => hay.includes(x))) return;
        const det = el(
          "details",
          { open: w.length > 0 },
          el("summary", { textContent: s.t }),
          el("pre", { textContent: s.b }),
        );
        (s.ex || []).forEach((c) => {
          det.append(
            el("pre", { className: "dsx", textContent: c }),
            el("button", {
              textContent: t("ds.load"),
              onclick: () => {
                dsCode(c);
                DSUI.tab = "edit";
                rscript();
              },
            }),
          );
          if (!dsMut.test(c))
            det.append(
              el("button", {
                textContent: t("ds.run"),
                onclick: () => dsRunUI(c),
              }),
            );
        });
        list.append(det);
      });
      if (!list.firstChild) list.append(t("ds.nothing_found"));
    };
  q.oninput = () => {
    DSUI.q = q.value;
    fill();
  };
  d.append(el("br"), q, list);
  fill();
}

function rssaved(d) {
  const a = dsSaved();
  d.append(el("br"));
  if (!a.length) d.append(t("ds.no_saved"));
  a.forEach((s) =>
    d.append(
      el(
        "div",
        null,
        s.n + (dsFor(s.c) ? " (" + dsFor(s.c) + ")" : "") + " ",
        el("button", {
          textContent: t("ds.load"),
          onclick: () => {
            dsCode(s.c);
            DSUI.name = s.n;
            DSUI.tab = "edit";
            rscript();
          },
        }),
        el("button", {
          textContent: t("ds.run"),
          onclick: () => dsRunUI(s.c),
        }),
        el("button", {
          textContent: t("app.delete"),
          onclick: () => {
            if (!confirm(t("ds.delete_confirm", { name: s.n }))) return;
            dsPut(dsSaved().filter((x) => x.n != s.n));
            rscript();
          },
        }),
      ),
    ),
  );
}

function dsCtx(o) {
  const t = o && sel.t != "o" ? KIND[sel.t] : o ? "" : "none";
  return dsSaved().filter((s) => {
    const f = dsFor(s.c);
    return f && (f == t || (f == "any" && o));
  });
}

PANELS.push({
  id: "scr",
  title: "panel.scripts",
  open: 1,
  when: (o) => {
    const n = dsCtx(o).length;
    return n ? String(n) : 0;
  },
  render: (b, o) =>
    dsCtx(o).forEach((s) =>
      b.append(
        el(
          "div",
          null,
          el("button", {
            textContent: t("ds.run_named", { name: s.n }),
            onclick: () => dsRunUI(s.c),
          }),
        ),
      ),
    ),
});
