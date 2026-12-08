let strings = {};
let fallback = {};

async function load(lang) {
  const res = await fetch(`/locales/${lang}.json`);
  return res.ok ? res.json() : {};
}

export async function initI18n() {
  const lang = (
    localStorage.getItem("lang") ||
    navigator.language ||
    "en"
  ).split("-")[0];
  fallback = await load("en");
  strings = lang === "en" ? fallback : await load(lang);
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
}

export function t(key, vars = {}) {
  const s = strings[key] ?? fallback[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}
