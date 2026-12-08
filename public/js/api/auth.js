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

// auth.js - oauth login.. hey thats my name :o

const b64 = (b) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

async function login() {
  if (!C.cid) {
    msg(t("auth.no_client"));
    return;
  }
  const v = b64(crypto.getRandomValues(new Uint8Array(32))),
    s = b64(crypto.getRandomValues(new Uint8Array(16)));
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  try {
    localStorage.setItem("pv", v);
    localStorage.setItem("ps", s);
  } catch (e) {
    msg(t("auth.needs_storage"));
    return;
  }
  location.href =
    C.web +
    "/oauth2/authorize?" +
    new URLSearchParams({
      client_id: C.cid,
      redirect_uri: location.origin + "/",
      response_type: "code",
      scope: "read_prefs write_api read_gpx write_notes",
      state: s,
      code_challenge: b64(h),
      code_challenge_method: "S256",
    });
}

function logout() {
  if (pending()) {
    msg(t("auth.upload_first"));
    return;
  }
  fetch(C.web + "/oauth2/revoke", {
    method: "POST",
    body: new URLSearchParams({ token: tok, client_id: C.cid }),
  }).catch(() => {});
  tok = "";
  user = "";
  try {
    localStorage.removeItem("tk");
    localStorage.removeItem("un");
  } catch (e) {}
  showUser();
  mlClear();
}

function showUser() {
  document.querySelectorAll(".us").forEach((s) => {
    s.textContent = tok ? t("auth.user", { name: user || "?" }) : t("auth.not_logged_in");
  });
  document.querySelectorAll("[data-a=login]").forEach((b) => {
    b.textContent = t(tok ? "app.logout" : "app.login");
  });
}

async function whoami() {
  try {
    const j = await (
      await call("GET", "/user/details.json", {
        auth: 1,
        timeout: 30000,
      })
    ).json();
    user = j.user.display_name;
    try {
      localStorage.setItem("un", user);
    } catch (e) {}
  } catch (x) {
    if (x.s == 401) {
      tok = "";
      localStorage.removeItem("tk");
    }
    msg(t("auth.whoami_failed", { msg: x.message }), 0, 1);
  }
  showUser();
}

async function oauthReturn() {
  const p = new URLSearchParams(location.search);
  if (!p.has("code") && !p.has("error")) return;
  history.replaceState(null, "", location.pathname + location.hash);
  if (p.has("error")) {
    msg(t("auth.failed", { msg: p.get("error") }), 0, 1);
    return;
  }
  if (p.get("state") !== localStorage.getItem("ps")) {
    msg(t("auth.state_mismatch"), 0, 1);
    return;
  }
  try {
    const r = await fetch(C.web + "/oauth2/token", {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: p.get("code"),
        redirect_uri: location.origin + "/",
        client_id: C.cid,
        code_verifier: localStorage.getItem("pv"),
      }),
      ...fetchTimeout(30000),
    });
    const j = await r.json();
    if (!j.access_token)
      throw new Error(j.error_description || j.error || t("auth.no_token"));
    tok = j.access_token;
    // a session can still work without persistent storage (private mode,
    // full quota); losing it on reload is better than failing the login after
    // the server already issued the token
    try {
      localStorage.setItem("tk", tok);
      localStorage.removeItem("pv");
      localStorage.removeItem("ps");
    } catch (e) {}
    await whoami();
    msg(t("auth.logged_in"));
    mlStart();
  } catch (x) {
    msg(t("auth.failed", { msg: x.message }), 0, 1);
  }
}
