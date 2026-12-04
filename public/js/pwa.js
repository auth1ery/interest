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

// pwa.js - the app shell

let installEvt = null;

const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone === true;

// ios safari has no install prompt, only share > add to home screen
const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform == "MacIntel" && navigator.maxTouchPoints > 1);

function showInstall() {
  const b = $("pwa-install");
  if (!b) return;
  b.hidden = standalone() || !(installEvt || isIOS());
}

// wired to the "install app" button through acts.install in main.js
async function pwaInstall() {
  if (installEvt) {
    installEvt.prompt();
    try {
      await installEvt.userChoice;
    } catch (e) {}
    installEvt = null;
    showInstall();
  } else if (isIOS()) {
    toast("tap the share button, then add to home screen", 7000);
  }
}

addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvt = e;
  showInstall();
});

addEventListener("appinstalled", () => {
  installEvt = null;
  showInstall();
  toast("installed");
});

function netState() {
  const off = !navigator.onLine;
  $("net").hidden = !off;
  return off;
}

addEventListener("offline", () => {
  netState();
  toast("offline. the map you loaded still works, saving needs a connection");
});

addEventListener("online", () => {
  netState();
  toast("back online");
  if (!READY) return;
  if (typeof failCount !== "undefined") failCount = 0;
  hold = 0;
  refresh();
});

async function pwaInit() {
  $("ver").textContent = "interest " + C.ver;
  showInstall();
  netState();

  // drafts live in localstorage: ask the browser not to evict them
  try {
    if (navigator.storage && navigator.storage.persist)
      navigator.storage.persist();
  } catch (e) {}

  if (!("serviceWorker" in navigator)) return;
  try {
    const had = !!navigator.serviceWorker.controller;
    await navigator.serviceWorker.register("/sw.js");
    // a new sw took over while this page was open: the page itself is still
    // the old code. do not reload by itself, there may be an edit in progress.
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!had) return;
      toast("a new version is ready", 0, {
        label: "reload",
        fn: () => location.reload(),
      });
    });
  } catch (e) {
    // no https, private mode, blocked: the app still works without it
  }
}
