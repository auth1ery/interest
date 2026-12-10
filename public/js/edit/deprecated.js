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

// deprecated.js - the long deprecation list from iD's tagging schema.
//
// data/deprecated.json is copied from
// https://github.com/openstreetmap/id-tagging-schema/blob/main/data/deprecated.json
// and is ISC licensed, see data/LICENSE.id-tagging-schema.txt. it is fetched
// separately instead of being bundled into data.js, and the matcher below
// follows iD's own rules: exact and semicolon values, "*" wildcards, "$1"
// value transfer, and no suggestion when the upgrade would overwrite an
// existing tag.

const DP = {
  data: null, // the fetched list, null until it arrives
  rules: null, // data plus the few local entries not in iD, rebuilt lazily
  idx: null, // tag key -> rules that need it, so a lookup is not 500 compares
  load: null,
};

// data.js still has a short hand-written list. it is used until the fetch
// finishes, and any entry iD no longer has is kept.
const DPFALL = (() => {
  const r = [];
  for (const kv in DEP) {
    const i = kv.indexOf("="),
      k = kv.slice(0, i),
      v = kv.slice(i + 1),
      rep = {};
    DEP[kv].split(",").forEach((x) => {
      const j = x.indexOf("=");
      if (j > 0) rep[x.slice(0, j).trim()] = x.slice(j + 1).trim();
    });
    r.push({ old: { [k]: v }, replace: rep });
  }
  return r;
})();

const depOldKey = (r) => {
  const ks = Object.keys(r.old || {});
  return ks.length == 1 ? ks[0] + "=" + r.old[ks[0]] : "";
};

function depRules() {
  if (DP.rules) return DP.rules;
  const seen = new Set(),
    r = [];
  if (DP.data)
    for (const e of DP.data) {
      if (!e || !e.old || typeof e.old != "object" || !Object.keys(e.old).length)
        continue;
      const k = depOldKey(e);
      if (k) {
        if (seen.has(k)) continue;
        seen.add(k);
      }
      r.push(e);
    }
  for (const f of DPFALL) {
    const k = depOldKey(f);
    if (k && seen.has(k)) continue;
    r.push(f);
  }
  // every old key of a rule has to be on the object for it to match, so file
  // each rule under the keys it needs. checking one object then only looks at
  // the rules that could possibly match instead of the whole list.
  const idx = new Map();
  r.forEach((rule, i) => {
    rule._i = i;
    for (const k in rule.old) {
      let l = idx.get(k);
      if (!l) idx.set(k, (l = []));
      l.push(rule);
    }
  });
  DP.idx = idx;
  DP.rules = r;
  return r;
}

function depLoad() {
  if (DP.load) return DP.load;
  DP.load = fetch("/data/deprecated.json", fetchTimeout(15000))
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!Array.isArray(j)) return;
      DP.data = j;
      DP.rules = null;
      DP.idx = null;
      if (typeof updHead == "function") updHead();
      if (typeof vdep == "function") vdep();
    })
    .catch(() => {});
  return DP.load;
}

// iD's osmMatchTags: every old tag must be present and equal, a wildcard, or
// one of the values in a semicolon list.
function depMatch(old, tags) {
  for (const k in old) {
    const want = old[k],
      got = tags[k];
    if (!got) return 0;
    if (want === "*" || want === got) continue;
    if (got.includes(";") && got.split(";").filter(Boolean).includes(want))
      continue;
    return 0;
  }
  return 1;
}

const depTransfer = (old) => Object.keys(old).filter((k) => old[k] === "*");

// iD skips a rule when a replacement key already has a different value, so
// clicking fix never silently overwrites data that was already there.
function depOverwrite(rule, tags) {
  if (!rule.replace) return 0;
  const transfer = depTransfer(rule.old);
  for (const rk in rule.replace) {
    if (!tags[rk] || rule.old[rk]) continue;
    const rv = rule.replace[rk],
      m = /^\$(\d+)$/.exec(rv);
    if (rv === "*") continue;
    if (m && tags[rk] === tags[transfer[+m[1] - 1]]) continue;
    if (rv === tags[rk]) continue;
    return 1;
  }
  return 0;
}

const depMatched = (rule, tags) =>
  !!tags &&
  !!Object.keys(rule.old).length &&
  !!depMatch(rule.old, tags) &&
  !depOverwrite(rule, tags);

// the tag change iD's actionUpgradeTags performs for one rule.
function depUpgrade(tags, rule) {
  const nt = Object.assign({}, tags),
    transfer = [];
  let semi = -1;
  for (const k in rule.old) {
    if (!(k in nt)) continue;
    if (rule.old[k] === "*") {
      transfer.push(nt[k]);
      delete nt[k];
    } else if (rule.old[k] === nt[k]) {
      delete nt[k];
    } else {
      const vals = nt[k].split(";").filter(Boolean),
        i = vals.indexOf(rule.old[k]);
      if (vals.length == 1 || i < 0) delete nt[k];
      else {
        if (rule.replace && rule.replace[k]) semi = i;
        vals.splice(i, 1);
        nt[k] = vals.join(";");
      }
    }
  }
  if (rule.replace)
    for (const rk in rule.replace) {
      const rv = rule.replace[rk],
        m = /^\$(\d+)$/.exec(rv);
      if (rv === "*") {
        if (nt[rk] && nt[rk] !== "no") continue;
        nt[rk] = "yes";
      } else if (m) {
        const v = transfer[+m[1] - 1];
        if (v !== undefined) nt[rk] = v;
      } else if (nt[rk] && rule.old[rk] && semi >= 0) {
        const vals = nt[rk].split(";").filter(Boolean);
        if (!vals.includes(rv)) {
          vals.splice(semi, 0, rv);
          nt[rk] = vals.join(";");
        }
      } else nt[rk] = rv;
    }
  return nt;
}

function depIssues(tags) {
  if (!tags || !has(tags)) return [];
  depLoad();
  const all = depRules();
  let list = all;
  if (DP.idx) {
    const hit = new Set();
    for (const k in tags) {
      const l = DP.idx.get(k);
      if (l) for (const rule of l) hit.add(rule._i);
    }
    // sorted back into list order so suggestions come out exactly as a full
    // scan would produce them
    list = [...hit].sort((a, b) => a - b).map((i) => all[i]);
  }
  const out = [];
  for (const rule of list) {
    if (!depMatched(rule, tags)) continue;
    const nt = depUpgrade(tags, rule),
      add = [];
    for (const k in nt) if (nt[k] !== tags[k]) add.push(k + "=" + nt[k]);
    const kv = Object.keys(rule.old)
      .map((k) => k + "=" + (rule.old[k] === "*" ? tags[k] : rule.old[k]))
      .join(", ");
    out.push({
      m: add.length
        ? t("tags.deprecated", { kv, use: add.join(" + ") })
        : t("tags.deprecated_drop", { kv }),
      rule,
      ik: 1,
    });
  }
  return out;
}
