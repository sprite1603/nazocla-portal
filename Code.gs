/*
 * 謎クラ（仮）BOARDGAME Log - Google Apps Script バックエンド
 * GitHub Pages 上のサイトから呼ばれる API です。スプレッドシートに紐づけて(拡張機能 → Apps Script)使います。
 * セットアップ手順は README.md を参照してください。
 */
const TZ = Session.getScriptTimeZone();
const COLS = { members: 7, matches: 3, games: 4, ratings: 5, accounts: 3 };

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheet_(name, header) {
  const s = ss_();
  let sh = s.getSheetByName(name);
  if (!sh) { sh = s.insertSheet(name); if (header) sh.appendRow(header); }
  return sh;
}
function cell_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, "yyyy-MM-dd");
  return v;
}
function readAll_(name, width) {
  const sh = sheet_(name, name === "icons" ? ["type", "name", "dataUrl"] : name === "settings" ? ["key", "value"] : null);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  return sh.getRange(2, 1, lastRow - 1, width || Math.max(1, sh.getLastColumn())).getValues().map(r => r.map(cell_));
}
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

function sha256Hex_(s) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return raw.map(b => ((b < 0 ? b + 256 : b).toString(16).padStart(2, "0"))).join("");
}
function isHex64_(s) { return /^[0-9a-f]{64}$/i.test(String(s || "")); }

function findAccount_(u) {
  const rows = readAll_("accounts", 3);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === u) return { row: i + 2, u: u, pass: String(rows[i][1] || ""), m: String(rows[i][2] || "").trim() };
  }
  return null;
}
// パスワード(SHA-256)を検証する。平文で保存されていた古いデータはハッシュへ自動移行する。
var WHY = "";
function verify_(u, passHash) {
  u = String(u || "").trim(); passHash = String(passHash || "").toLowerCase();
  if (!u || !isHex64_(passHash)) { WHY = "no_credentials"; return null; }
  const acc = findAccount_(u);
  if (!acc) { WHY = "no_account"; return null; }
  if (isHex64_(acc.pass)) { if (acc.pass.toLowerCase() === passHash) return acc; WHY = "bad_password"; return null; }
  if (sha256Hex_(acc.pass) === passHash) { sheet_("accounts").getRange(acc.row, 2).setValue(passHash); acc.pass = passHash; return acc; }
  WHY = "bad_password"; return null;
}
function memberRows_() {
  return readAll_("members", 7).map((r, i) => ({ name: String(r[0] || "").trim(), admin: String(r[5] || "").trim().toUpperCase() === "TRUE", row: i + 2 }));
}
function isAdmin_(acc) { const m = memberRows_().find(x => x.name === acc.m); return !!(m && m.admin); }

function doGet(e) {
  const action = e && e.parameter && e.parameter.action;
  if (action !== "data") return json_({ ok: true, message: "謎クラ BOARDGAME Log API" });
  const accounts = readAll_("accounts", 3).map(r => [r[0], "", r[2]]); // パスワードは返さない
  return json_({
    ok: true,
    members: readAll_("members", 7), matches: readAll_("matches", 3), games: readAll_("games", 4),
    ratings: readAll_("ratings", 5), accounts: accounts,
    icons: readAll_("icons", 3), settings: readAll_("settings", 2)
  });
}

function doPost(e) {
  let b = {};
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "bad_json" }); }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    switch (b.action) {
      case "login": { const a = verify_(b.u, b.passHash); return json_(a ? { ok: true, name: a.m } : { ok: false, error: "invalid_login" }); }
      case "signup": return json_(signup_(b));
      case "write": return json_(write_(b));
      case "append": return json_(append_(b));
      case "setDoc": return json_(setDoc_(b));
      default: return json_({ ok: false, error: "unknown_action" });
    }
  } catch (err) {
    return json_({ ok: false, error: "server_error", message: String(err) });
  } finally { lock.releaseLock(); }
}

function signup_(b) {
  const u = String(b.u || "").trim(), passHash = String(b.passHash || "").toLowerCase();
  if (!u || u.length > 40 || !isHex64_(passHash)) return { ok: false, error: "invalid" };
  if (findAccount_(u)) return { ok: false, error: "user_exists" };
  if (memberRows_().some(m => m.name === u)) return { ok: false, error: "name_exists" };
  sheet_("accounts").appendRow([u, passHash, u]);
  sheet_("members").appendRow([u, "", "", "", "", "", ""]);
  return { ok: true, name: u };
}

// "members!B5:E5" → {sheet, c1, r1, c2, r2}
function parseRange_(range) {
  const m = /^([a-z]+)!([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(String(range));
  if (!m) return null;
  const col = s => s.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  return { sheet: m[1], c1: col(m[2]), r1: +m[3], c2: col(m[4] || m[2]), r2: +(m[5] || m[3]) };
}
function allowedWrite_(p, acc, admin) {
  if (!p || p.r1 < 2 || p.c1 > p.c2 || p.r1 > p.r2) return false;
  if (admin && (p.sheet === "matches")) return p.c2 <= 3;
  switch (p.sheet) {
    case "ratings": return p.c2 <= 5;
    case "games": return p.c1 >= 2 && p.c2 <= 4 && (admin || p.c1 !== 4 && p.c2 <= 3);
    case "members": {
      const me = memberRows_().find(x => x.name === acc.m);
      return !!me && p.r1 === me.row && p.r2 === me.row && p.c2 <= 7 && !(p.c1 <= 6 && p.c2 >= 6);
    }
    case "accounts": return p.r1 === acc.row && p.r2 === acc.row && p.c1 === 3 && p.c2 === 3;
    default: return false;
  }
}
function write_(b) {
  const acc = verify_(b.u, b.passHash);
  if (!acc) return { ok: false, error: "auth", message: "auth:" + WHY };
  const admin = isAdmin_(acc), ops = Array.isArray(b.ops) ? b.ops : [];
  const parsed = ops.map(o => parseRange_(o.range));
  for (let i = 0; i < ops.length; i++) {
    const p = parsed[i], v = ops[i].values;
    if (!allowedWrite_(p, acc, admin) || !Array.isArray(v) || v.length !== p.r2 - p.r1 + 1 || v.some(r => !Array.isArray(r) || r.length !== p.c2 - p.c1 + 1)) return { ok: false, error: "forbidden" };
  }
  ops.forEach((o, i) => {
    const p = parsed[i];
    // 会員名を変えたら、アカウント行の名前もこの後の操作で変わる。ここでは範囲どおりに書き込むだけ。
    const clean = o.values.map(r => r.map(x => (typeof x === "string" && /^[=+\-@]/.test(x) ? "'" + x : x)));
    sheet_(p.sheet).getRange(p.r1, p.c1, p.r2 - p.r1 + 1, p.c2 - p.c1 + 1).setValues(clean);
  });
  return { ok: true };
}
function append_(b) {
  const acc = verify_(b.u, b.passHash);
  if (!acc) return { ok: false, error: "auth", message: "auth:" + WHY };
  if (b.sheet !== "matches" && b.sheet !== "games") return { ok: false, error: "forbidden" };
  const cols = Array.isArray(b.cols) ? b.cols.slice(0, COLS[b.sheet]).map(x => (typeof x === "string" && /^[=+\-@]/.test(x) ? "'" + x : x)) : [];
  if (!cols.length || !cols[0]) return { ok: false, error: "invalid" };
  const sh = sheet_(b.sheet), last = sh.getLastRow();
  let n = 1;
  if (last >= 1) { const a = sh.getRange(1, 1, last, 1).getValues(); for (let i = a.length - 1; i >= 0; i--) if (String(a[i][0]) !== "") { n = i + 2; break; } }
  sh.getRange(n, 1, 1, cols.length).setValues([cols]);
  return { ok: true, row: n };
}
function setDoc_(b) {
  const acc = verify_(b.u, b.passHash);
  if (!acc) return { ok: false, error: "auth", message: "auth:" + WHY };
  const name = String(b.name || "").trim(), value = String(b.value == null ? "" : b.value);
  if (!name) return { ok: false, error: "invalid" };
  let sh, key1, key2;
  if (b.coll === "profiles" || b.coll === "gameIcons") {
    if (value.length > 45000) return { ok: false, error: "too_large" };
    if (b.coll === "profiles" && name !== acc.m && !isAdmin_(acc)) return { ok: false, error: "forbidden" };
    sh = sheet_("icons", ["type", "name", "dataUrl"]); key1 = b.coll === "profiles" ? "member" : "game"; key2 = name;
    const rows = readAll_("icons", 3);
    for (let i = 0; i < rows.length; i++) if (String(rows[i][0]).trim() === key1 && String(rows[i][1]).trim() === key2) { sh.getRange(i + 2, 3).setValue(value); return { ok: true }; }
    sh.appendRow([key1, key2, value]); return { ok: true };
  }
  if (b.coll === "settings") {
    if (!isAdmin_(acc)) return { ok: false, error: "forbidden" };
    if (name !== "kFactor" || !(parseFloat(value) > 0)) return { ok: false, error: "invalid" };
    sh = sheet_("settings", ["key", "value"]);
    const rows = readAll_("settings", 2);
    for (let i = 0; i < rows.length; i++) if (String(rows[i][0]).trim() === name) { sh.getRange(i + 2, 2).setValue(parseFloat(value)); return { ok: true }; }
    sh.appendRow([name, parseFloat(value)]); return { ok: true };
  }
  return { ok: false, error: "invalid" };
}
