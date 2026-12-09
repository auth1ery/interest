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

// i18n.js - translations: loading, lookup, language switching

const I18N_SUPPORTED = ["en", "es", "fr", "ja", "ru"];

let i18nStrings = {},
  i18nFallback = {},
  i18nLang = "en",
  i18nPromise = null;

async function i18nLoad(lang) {
  try {
    const res = await fetch(
      "/locales/" + lang + ".json",
      typeof AbortSignal != "undefined" && AbortSignal.timeout
        ? { signal: AbortSignal.timeout(10000) }
        : {},
    );
    if (!res.ok) return null;
    const json = await res.json();
    return json && typeof json == "object" && !Array.isArray(json) ? json : null;
  } catch (e) {
    return null;
  }
}

function i18nBase(code) {
  const s = String(code || "")
    .toLowerCase()
    .split("-")[0];
  return I18N_SUPPORTED.includes(s) ? s : "";
}

function i18nPick() {
  let s = "";
  try {
    s = localStorage.getItem("lang") || "";
  } catch (e) {}
  const nav =
    navigator.language || (navigator.languages && navigator.languages[0]) || "";
  return i18nBase(s) || i18nBase(nav) || "en";
}

function t(key, vars) {
  const map = key in i18nStrings ? i18nStrings : i18nFallback;
  const s = key in map ? map[key] : key;
  if (typeof s != "string") return key;
  const v = vars || {};
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
}

function applyI18n(root) {
  const r = root || document;
  if (!r || !r.querySelectorAll) return;
  r.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  r.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  r.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  r.querySelectorAll("[data-i18n-aria-label]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAriaLabel));
  });
}

function initI18n() {
  if (i18nPromise) return i18nPromise;
  i18nPromise = (async () => {
    i18nFallback = (await i18nLoad("en")) || {};
    i18nLang = i18nPick();
    i18nStrings = i18nLang == "en" ? i18nFallback : (await i18nLoad(i18nLang)) || {};
    document.documentElement.lang = i18nLang;
    applyI18n(document);
    return i18nLang;
  })();
  return i18nPromise;
}

function i18nWhenReady(fn) {
  return initI18n()
    .then(fn)
    .catch(() => {});
}

function setLang(lang) {
  const l = i18nBase(lang) || "en";
  try {
    localStorage.setItem("lang", l);
  } catch (e) {}
  location.reload();
}
