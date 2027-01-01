/*
 * 謎クラ（仮）BOARDGAME Log - Google Apps Script バックエンド
 * GitHub Pages 上のサイトから呼ばれる API です。スプレッドシートに紐づけて(拡張機能 → Apps Script)使います。
 * セットアップ手順は README.md を参照してください。
 */
const TZ = Session.getScriptTimeZone();
const TEXT_SHEETS = { board: 13, achkw: 2, achkeys: 2, votes: 4, comments: 5, images: 2 };
const HDR = { achkw: ["member", "id"], achkeys: ["id", "keyword"], board: ["id", "by", "text", "game", "wants", "at", "status", "cands", "final", "reactions", "tag", "image", "title"], comments: ["id", "postId", "by", "text", "at"], themes: ["member", "color"], colors: ["名前", "カラーコード", "文字色(任意)"], images: ["id", "data"], votes: ["pollId", "member", "answers", "at"], achievements: ["グループ", "条件の種類", "対象タグ", "必要数", "アイコン", "タイトル", "条件の説明", "詳細説明"] };
const COLS = { members: 7, matches: 3, games: 4, ratings: 5, events: 9 };
// members シート: A名前 B ひとこと C好きなゲーム D レート非公開設定 E持っているゲーム F管理者フラグ G非公開ゲーム H ユーザー名 I パスワード(SHA-256) ← ログイン情報もこのシートで一括管理(accounts シートは使わない)
const EVH = ["date", "title", "time", "place", "by", "game", "members", "tag", "end"];
const EV_TAGS = ["謎解き公演", "持ち帰り謎", "ボードゲーム", "マダミス", "旅行", "その他"];
function cleanTag_(x) { x = String(x == null ? "" : x).trim(); return EV_TAGS.indexOf(x) >= 0 ? x : ""; }
function memList_(x) {
  const names = memberRows_().map(m => m.name), seen = {};
  return String(x == null ? "" : x).split(/[,、|]/).map(t => t.trim()).filter(t => t && names.indexOf(t) >= 0 && !seen[t] && (seen[t] = 1)).join(",");
}

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheet_(name, header) {
  const s = ss_();
  let sh = s.getSheetByName(name);
  if (!sh) { sh = s.insertSheet(name); if (header) sh.appendRow(header); if (TEXT_SHEETS[name]) sh.getRange(1, 1, sh.getMaxRows(), TEXT_SHEETS[name]).setNumberFormat("@"); }
  return sh;
}
function cell_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, "yyyy-MM-dd");
  return v;
}
function readAll_(name, width) {
  const sh = sheet_(name, HDR[name] ? HDR[name] : name === "events" ? EVH : name === "icons" ? ["type", "name", "dataUrl"] : name === "settings" ? ["key", "value"] : null);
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

// ログイン情報は members シートの H(ユーザー名)・I(パスワード)。ユーザー名がある行だけがアカウント。
function accountRows_() {
  const sh = sheet_("members"), last = sh.getLastRow();
  if (last < 2) return [];
  const out = [];
  sh.getRange(2, 1, last - 1, 9).getValues().forEach((r, i) => {
    const u = String(r[7] == null ? "" : r[7]).trim();
    if (u) out.push({ row: i + 2, u: u, pass: String(r[8] == null ? "" : r[8]), m: String(r[0] || "").trim() });
  });
  return out;
}
function findAccount_(u) {
  const a = accountRows_().find(x => x.u === u);
  return a ? { row: a.row, u: a.u, pass: a.pass, m: a.m } : null;
}
// パスワード(SHA-256)を検証する。平文で保存されていた古いデータはハッシュへ自動移行する。
var WHY = "";
function verify_(u, passHash) {
  u = String(u || "").trim(); passHash = String(passHash || "").toLowerCase();
  if (!u || !isHex64_(passHash)) { WHY = "no_credentials"; return null; }
  const acc = findAccount_(u);
  if (!acc) { WHY = "no_account"; return null; }
  if (isHex64_(acc.pass)) { if (acc.pass.toLowerCase() === passHash) return acc; WHY = "bad_password"; return null; }
  if (sha256Hex_(acc.pass) === passHash) { sheet_("members").getRange(acc.row, 9).setNumberFormat("@").setValue(passHash); acc.pass = passHash; return acc; }
  WHY = "bad_password"; return null;
}
function memberRows_() {
  return readAll_("members", 7).map((r, i) => ({ name: String(r[0] || "").trim(), admin: String(r[5] || "").trim().toUpperCase() === "TRUE", row: i + 2 }));
}
function isAdmin_(acc) { const m = memberRows_().find(x => x.name === acc.m); return !!(m && m.admin); }

// ---- 読み込み高速化: 版つきの分割キャッシュ(1キー100KB制限を越える大きなデータも入れられる)。書き込みのたびに bust_() で全て無効にする。
function cver_() { const c = CacheService.getScriptCache(); let v = c.get("ver"); if (!v) { v = String(Date.now()); c.put("ver", v, 21600); } return v; }
function bust_() { CacheService.getScriptCache().put("ver", String(Date.now()) + Math.floor(Math.random() * 1000), 21600); }
function cget_(key) {
  try {
    const c = CacheService.getScriptCache(), k = cver_() + "_" + key, head = c.get(k);
    if (head == null) return null;
    const n = parseInt(head, 10), keys = [];
    for (let i = 0; i < n; i++) keys.push(k + "_" + i);
    const all = n ? c.getAll(keys) : {};
    let str = "";
    for (let i = 0; i < n; i++) { const part = all[k + "_" + i]; if (part == null) return null; str += part; }
    return JSON.parse(str);
  } catch (e) { return null; }
}
function cput_(key, val, ttl) {
  try {
    const c = CacheService.getScriptCache(), k = cver_() + "_" + key, str = JSON.stringify(val), size = 30000, o = {};
    const n = Math.ceil(str.length / size);
    for (let i = 0; i < n; i++) o[k + "_" + i] = str.substr(i * size, size);
    o[k] = String(n);
    c.putAll(o, ttl || 600);
  } catch (e) {}
}
// シートの内容をキャッシュ経由で読む(読み取り専用の経路で使う)
function readC_(name, width, fresh) {
  const key = "s_" + name + "_" + width;
  if (!fresh) { const h = cget_(key); if (h) return h; }
  const v = readAll_(name, width); cput_(key, v, 120); return v;
}
// 全データをまとめて返す(キャッシュ付き)。fresh: スプレッドシートを直接編集したあとなど、キャッシュを使わず読み直す
function core_(fresh) {
  if (!fresh) { const h = cget_("core"); if (h) return h; }
  const core = {
    members: readAll_("members", 7), matches: readAll_("matches", 3), games: readAll_("games", 4),
    ratings: readAll_("ratings", 5), themes: readAll_("themes", 2), colors: colorRows_(), accounts: accountRows_().map(a => [a.u, "", a.m]), // パスワードは返さない
    events: readAll_("events", 9), board: readAll_("board", 13), comments: readAll_("comments", 5), votes: readAll_("votes", 4), settings: readAll_("settings", 2)
  };
  cput_("core", core, 120);
  return core;
}
function snapshot_(fresh) { const c = core_(fresh); c.icons = readC_("icons", 3, fresh); c.achievements = readC_("achievements", 8, fresh); c.ok = true; return c; }
// 読み取り専用のログイン確認: キャッシュしたアカウント一覧で照合し、合わなければ最新のシートで確認し直す
function verifyRead_(u, passHash, fresh) {
  u = String(u || "").trim(); passHash = String(passHash || "").toLowerCase();
  if (u && isHex64_(passHash) && !fresh) {
    const rows = readC_("members", 9, false);
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][7] == null ? "" : rows[i][7]).trim() === u) {
        const ps = String(rows[i][8] == null ? "" : rows[i][8]);
        if (isHex64_(ps) && ps.toLowerCase() === passHash) return { row: i + 2, u: u, pass: ps, m: String(rows[i][0] || "").trim() };
        break;
      }
    }
  }
  return verify_(u, passHash);
}
function privRead_(snap, acc) {
  snap.mine = mineOf_(snap, acc);
  const pm = {}; readC_("notifyprefs", 2, false).forEach(r => { pm[String(r[0])] = String(r[1]) === "-" ? [] : String(r[1]).split(",").filter(Boolean); });
  snap.notif = pm[acc.m] || NOTIF_KINDS.slice();
  snap.seenUpd = seenUpdOf_(readC_("updateseen", 2, false), acc.m);
  snap.kwAch = readC_("achkw", 2, false).filter(x => String(x[0]) === acc.m).map(x => String(x[1]));
  if (isAdmin_(acc)) snap.kwAll = readC_("achkw", 2, false).map(x => [String(x[0]), String(x[1])]);
  const me = (snap.members || []).find(r => String(r[0] || "").trim() === acc.m);
  if (me && String(me[5] || "").trim().toUpperCase() === "TRUE") snap.anonBy = anonWho_(snap);
}
function doGet(e) {
  const action = e && e.parameter && e.parameter.action;
  if (action === "img") return json_(imageOf_(e.parameter.id));
  if (action !== "data") return json_({ ok: true, message: "謎クラ BOARDGAME Log API" });
  return json_(snapshot_(e.parameter.fresh === "1"));
}

function doPost(e) {
  let b = {};
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "bad_json" }); }
  // 読み取り(data・login)はロックを待たずに返す。書き込み中の別操作に足止めされない。
  try {
    if (b.action === "kt") return json_(kt_(b));
    if (b.action === "data") { const fr = b.fresh === 1, s = snapshot_(fr), a = verifyRead_(b.u, b.passHash, fr); if (a) privRead_(s, a); return json_(s); }
    if (b.action === "login") { const a = verifyRead_(b.u, b.passHash, false); return json_(a ? { ok: true, name: a.m } : { ok: false, error: "invalid_login" }); }
  } catch (err) { return json_({ ok: false, error: "server_error", message: String(err) }); }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    try { repairNames_(); } catch (err) {}
    let res;
    switch (b.action) {
      case "signup": res = signup_(b); break;
      case "write": res = write_(b); break;
      case "append": res = append_(b); break;
      case "setDoc": res = setDoc_(b); break;
      case "pushSub": res = pushSub_(b); break;
      case "pushPrefs": res = pushPrefs_(b); break;
      case "ackUpdate": res = ackUpdate_(b); break;
      case "achKeyword": res = achKeyword_(b); break;
      case "pushTest": res = pushTest_(b); break;
      case "pushSubs": return json_(pushSubs_(b));
      case "pushPrune": return json_(pushPrune_(b));
      case "addPost": res = addPost_(b); break;
      case "deletePost": res = deletePost_(b); break;
      case "reactPost": res = reactPost_(b); break;
      case "addComment": res = addComment_(b); break;
      case "deleteComment": res = deleteComment_(b); break;
      case "setTheme": res = setTheme_(b); break;
      case "changeUser": res = changeUser_(b); break;
      case "createAccount": res = createAccount_(b); break;
      case "changePass": res = changePass_(b); break;
      case "startPoll": res = startPoll_(b); break;
      case "cancelPoll": res = cancelPoll_(b); break;
      case "votePost": res = votePost_(b); break;
      case "finalizePost": res = finalizePost_(b); break;
      case "editEvent": res = editEvent_(b); break;
      case "deleteEvent": res = deleteEvent_(b); break;
      default: return json_({ ok: false, error: "unknown_action" });
    }
    if (res && res.ok) { bust_(); if (!b.slim) { res.data = snapshot_(); const a2 = verify_(b.u, b.passHash); if (a2) priv_(res.data, a2); } }
    return json_(res);
  } catch (err) {
    return json_({ ok: false, error: "server_error", message: String(err) });
  } finally { lock.releaseLock(); }
}

// 限定公開のため、アカウントの新規登録は止めている(アカウントは管理者が members シートの H・I列に追加する)。再開するときは true にする。
const SIGNUP_ENABLED = false;
function signup_(b) {
  if (!SIGNUP_ENABLED) return { ok: false, error: "signup_disabled" };
  const u = String(b.u || "").trim(), passHash = String(b.passHash || "").toLowerCase();
  if (!u || u.length > 40 || !isHex64_(passHash)) return { ok: false, error: "invalid" };
  if (findAccount_(u)) return { ok: false, error: "user_exists" };
  if (memberRows_().some(m => m.name === u)) return { ok: false, error: "name_exists" };
  const msh = sheet_("members");
  msh.appendRow([u, "", "", "", "", "", "", "", ""]);
  const row = msh.getLastRow();
  msh.getRange(row, 8, 1, 2).setNumberFormat("@").setValues([[u, passHash]]);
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
    case "games": return admin && p.c1 >= 2 && p.c2 <= 4;
    case "members": {
      const me = memberRows_().find(x => x.name === acc.m);
      return !!me && p.r1 === me.row && p.r2 === me.row && p.c2 <= 7 && !(p.c1 <= 6 && p.c2 >= 6);
    }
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
  // 自分の表示名を変えたら、予定・掲示板・投票などに残っている旧名も新しい名前に直す
  ops.forEach((o, i) => {
    const p = parsed[i];
    if (p.sheet === "members" && p.c1 === 1 && p.c2 === 1 && p.r1 === p.r2) {
      const nn = String(o.values[0][0] || "").trim();
      if (nn && nn !== acc.m) { const mp = {}; mp[acc.m] = nn; renameEverywhere_(mp); }
    }
  });
  return { ok: true };
}
// 過去に表示名を変えた人の分: アカウントのユーザー名(登録時の名前)と今の表示名が違えば、旧名を今の名前に直す(1回だけ実行)
function repairNames_() {
  const sp = PropertiesService.getScriptProperties();
  if (sp.getProperty("names_repaired_v1")) return;
  const names = {}; memberRows_().forEach(m => { names[m.name] = 1; });
  const mp = {}; let any = false;
  accountRows_().forEach(a => { const u = a.u, m = a.m; if (u && m && u !== m && !names[u] && names[m]) { mp[u] = m; any = true; } });
  if (any) renameEverywhere_(mp);
  sp.setProperty("names_repaired_v1", "1");
}
function renameEverywhere_(mp) {
  const nm = x => (Object.prototype.hasOwnProperty.call(mp, String(x)) ? mp[String(x)] : x);
  const lastCol = (sh, c) => { const l = sh.getLastRow(); return l < 2 ? null : sh.getRange(2, c, l - 1, 1); };
  const mapList = v => String(v == null ? "" : v).split(/[,、]/).map(x => x.trim()).filter(Boolean).map(nm).join(",");
  // 予定: 登録者(E列)・参加者(G列)
  const ev = sheet_("events", EVH);
  const eb = lastCol(ev, 5), em = lastCol(ev, 7);
  if (eb) eb.setNumberFormat("@").setValues(eb.getValues().map(r => [nm(r[0])]));
  if (em) em.setNumberFormat("@").setValues(em.getValues().map(r => [mapList(r[0])]));
  // 掲示板: 投稿者(B列、匿名は印を作り直す)・リアクション(J列)
  const bd = sheet_("board", HDR.board), bl = bd.getLastRow();
  if (bl >= 2) {
    const rg = bd.getRange(2, 1, bl - 1, 10), vals = rg.getValues();
    vals.forEach(r => {
      const id = String(r[0]);
      if (Object.prototype.hasOwnProperty.call(mp, String(r[1]))) r[1] = mp[String(r[1])];
      else Object.keys(mp).some(o => { if (String(r[1]) === anonTag_(o, id)) { r[1] = anonTag_(mp[o], id); return true; } return false; });
      try {
        const rx = JSON.parse(String(r[9] || "{}")); let ch = false;
        Object.keys(rx).forEach(k => { if (Array.isArray(rx[k])) { const a = rx[k].map(x => { const y = nm(x); if (y !== x) ch = true; return y; }); rx[k] = a; } });
        if (ch) r[9] = JSON.stringify(rx);
      } catch (e) {}
    });
    rg.setNumberFormat("@").setValues(vals);
  }
  // 投票(B列)
  const vt = sheet_("votes", HDR.votes), vm = lastCol(vt, 2);
  if (vm) vm.setNumberFormat("@").setValues(vm.getValues().map(r => [nm(r[0])]));
  // 通知の購読・通知設定(A列)
  ["push", "notifyprefs"].forEach(n => { const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n); if (!sh) return; const c = lastCol(sh, 1); if (c) c.setNumberFormat("@").setValues(c.getValues().map(r => [nm(r[0])])); });
  // レーティング(A列)
  const rt = sheet_("ratings"), rm = lastCol(rt, 1);
  if (rm) rm.setValues(rm.getValues().map(r => [nm(r[0])]));
}
function append_(b) {
  const acc = verify_(b.u, b.passHash);
  if (!acc) return { ok: false, error: "auth", message: "auth:" + WHY };
  if (b.sheet !== "matches" && b.sheet !== "games" && b.sheet !== "events") return { ok: false, error: "forbidden" };
  const cols = Array.isArray(b.cols) ? b.cols.slice(0, COLS[b.sheet]).map(x => (typeof x === "string" && /^[=+\-@]/.test(x) ? "'" + x : x)) : [];
  if (!cols.length || !cols[0]) return { ok: false, error: "invalid" };
  if (b.sheet === "events") { cols[0] = String(cols[0] || ""); while (cols.length < 9) cols.push(""); cols[8] = endDate_(cols[0], cols[8]); cols[4] = acc.m; cols[6] = memList_(cols[6]); cols[7] = cleanTag_(cols[7]); if (!/^\d{4}-\d{2}-\d{2}$/.test(cols[0]) || !cols[1]) return { ok: false, error: "invalid" }; }
  const sh = sheet_(b.sheet, b.sheet === "events" ? EVH : null), last = sh.getLastRow();
  let n = 1;
  if (last >= 1) { const a = sh.getRange(1, 1, last, 1).getValues(); for (let i = a.length - 1; i >= 0; i--) if (String(a[i][0]) !== "") { n = i + 2; break; } }
  if (b.sheet === "events") sh.getRange(n, 1, 1, 9).setNumberFormat("@");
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

// ---- 予定(カレンダー) ----
function eventOwnerCheck_(b, acc) {
  const sh = sheet_("events", EVH), row = parseInt(b.row, 10);
  if (!(row >= 2) || row > sh.getLastRow()) return { err: "not_found" };
  const cur = sh.getRange(row, 1, 1, 6).getValues()[0].map(cell_);
  if (String(cur[0]) !== String(b.date0) || String(cur[1]) !== String(b.title0)) return { err: "stale" };
  if (String(cur[4]) !== acc.m && !isAdmin_(acc)) return { err: "forbidden" };
  return { sh: sh, row: row, by: String(cur[4]) };
}
// 日をまたぐ予定の終了日。開始日より後の正しい日付だけ受け付け、それ以外は空(1日だけの予定)
function endDate_(start, end) { end = String(end || ""); return /^\d{4}-\d{2}-\d{2}$/.test(end) && end > String(start) ? end : ""; }
function clean_(x) { x = String(x == null ? "" : x).slice(0, 200); return /^[=+\-@]/.test(x) ? "'" + x : x; }
function editEvent_(b) {
  const acc = verify_(b.u, b.passHash);
  if (!acc) return { ok: false, error: "auth", message: "auth:" + WHY };
  const c = eventOwnerCheck_(b, acc);
  if (c.err) return { ok: false, error: c.err };
  const date = String(b.date || ""), title = clean_(b.title);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) return { ok: false, error: "invalid" };
  c.sh.getRange(c.row, 1, 1, 9).setNumberFormat("@");
  c.sh.getRange(c.row, 1, 1, 9).setValues([[date, title, clean_(b.time), clean_(b.place), c.by, clean_(b.game), memList_(b.members), cleanTag_(b.tag), endDate_(date, b.end)]]);
  return { ok: true };
}
function deleteEvent_(b) {
  const acc = verify_(b.u, b.passHash);
  if (!acc) return { ok: false, error: "auth", message: "auth:" + WHY };
  const c = eventOwnerCheck_(b, acc);
  if (c.err) return { ok: false, error: c.err };
  c.sh.deleteRow(c.row);
  return { ok: true };
}

// ---- 掲示板(やりたいこと)・リアクション・日程調整 ----
// board: id, by, text, game, wants(旧), at, status("" / poll / done), cands("|"区切り), final, reactions(JSON)
const EMOJIS = ["🙋", "👍", "❤️", "🎉", "😂"];
function nid_() { return Utilities.getUuid().replace(/-/g, "").slice(0, 10); }
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm"); }
function txt_(x, n) { x = String(x == null ? "" : x).slice(0, n); return /^[=+\-@]/.test(x) ? "'" + x : x; }
function authFail_() { return { ok: false, error: "auth", message: "auth:" + WHY }; }
function findById_(name, width, id) {
  const sh = sheet_(name, HDR[name]), rows = readAll_(name, width);
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === String(id)) return { sh: sh, row: i + 2, vals: rows[i] };
  return null;
}
function appendText_(name, vals) {
  const sh = sheet_(name, HDR[name]), n = sh.getLastRow() + 1;
  sh.getRange(n, 1, 1, vals.length).setNumberFormat("@").setValues([vals]);
}
// 匿名投稿: 投稿者名は保存せず、サーバーだけが持つ秘密鍵から作った印(HMAC)を保存する。本人確認はこの印で行う。
function secret_() { const sp = PropertiesService.getScriptProperties(); let s = sp.getProperty("anon_secret"); if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); sp.setProperty("anon_secret", s); } return s; }
function anonTag_(name, id) {
  const raw = Utilities.computeHmacSha256Signature(String(name) + "|" + String(id), secret_());
  return "匿名:" + raw.map(x => ((x < 0 ? x + 256 : x).toString(16).padStart(2, "0"))).join("").slice(0, 16);
}
// ログイン中の人だけに付ける情報: 自分の匿名投稿のid、管理者には匿名投稿の投稿者
function priv_(snap, acc) {
  snap.mine = mineOf_(snap, acc);
  snap.notif = prefsOf_(acc.m);
  snap.seenUpd = seenUpdOf_(readAll_("updateseen", 2), acc.m);
  snap.kwAch = readAll_("achkw", 2).filter(x => String(x[0]) === acc.m).map(x => String(x[1]));
  if (isAdmin_(acc)) snap.kwAll = readAll_("achkw", 2).map(x => [String(x[0]), String(x[1])]);
  if (isAdmin_(acc)) snap.anonBy = anonWho_(snap);
}
function anonWho_(snap) {
  // 照合する名前の候補: 今のメンバー名・アカウントのユーザー名/表示名・予定や投票などに出てくる名前
  const set = {}, add = x => { x = String(x == null ? "" : x).trim(); if (x && x.indexOf("匿名") !== 0) set[x] = 1; };
  memberRows_().forEach(m => add(m.name));
  accountRows_().forEach(a => { add(a.u); add(a.m); });
  (snap.events || []).forEach(e => { add(e[4]); String(e[6] || "").split(/[,、]/).forEach(add); });
  (snap.votes || []).forEach(v => add(v[1]));
  (snap.board || []).forEach(r => { add(r[1]); try { const rx = JSON.parse(String(r[9] || "{}")); Object.keys(rx).forEach(k => Array.isArray(rx[k]) && rx[k].forEach(add)); } catch (e) {} });
  const names = Object.keys(set), out = {};
  (snap.board || []).forEach(r => {
    const by = String(r[1]);
    if (by.indexOf("匿名:") !== 0) return;
    const id = String(r[0]), hit = names.find(n => anonTag_(n, id) === by);
    if (hit) out[id] = hit;
  });
  return out;
}
function mineOf_(snap, acc) { return (snap.board || []).filter(r => String(r[1]) === anonTag_(acc.m, r[0])).map(r => String(r[0])); }
function isOwner_(by, id, acc) { by = String(by); return by === acc.m || by === anonTag_(acc.m, id); }
function cleanCands_(cands) {
  cands = Array.isArray(cands) ? cands.map(String) : [];
  return cands.filter((c, i) => /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(-\d{2}:\d{2})?)?$/.test(c) && cands.indexOf(c) === i).slice(0, 20);
}
function postOf_(b, acc, needOwner) {
  const f = findById_("board", 13, b.id);
  if (!f) return { err: { ok: false, error: "not_found" } };
  if (needOwner && !isOwner_(f.vals[1], f.vals[0], acc) && !isAdmin_(acc)) return { err: { ok: false, error: "forbidden" } };
  return { f: f };
}
function postLabel_(vals) { return String(vals[12] || vals[2] || ""); }
function addPost_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const title = txt_(b.title, 60).trim(), text = txt_(b.text, 300).trim(); if (!title && !text) return { ok: false, error: "invalid" };
  const id = nid_(), cands = cleanCands_(b.cands);
  const list = (Array.isArray(b.images) ? b.images : (b.image ? [b.image] : [])).slice(0, 4), imgIds = [];
  for (let i = 0; i < list.length; i++) { const d = String(list[i]); if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(d) || d.length > 49000) return { ok: false, error: "image_too_large" }; }
  list.forEach(d => { const iid = nid_(); appendText_("images", [iid, String(d)]); imgIds.push(iid); });
  const bsh = sheet_("board", HDR.board); if (!String(bsh.getRange(1, 13).getValue() || "")) bsh.getRange(1, 13).setValue("title");
  appendText_("board", [id, b.anon ? anonTag_(acc.m, id) : acc.m, text, txt_(b.game, 60), "", now_(), cands.length ? "poll" : "", cands.join("|"), "", "", cands.length ? cleanTag_(b.tag) : "", imgIds.join(","), title]);
  const who = (b.anon || isAdminName_(acc)) ? "匿名" : acc.m, lab = title || text;
  notify_("post", "新しい投稿", who + ": " + (lab.length > 60 ? lab.slice(0, 60) + "…" : lab) + (cands.length ? "(日程調整あり)" : "") + (imgIds.length ? " 📷" : ""), acc.m);
  return { ok: true };
}
function deletePost_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const r = postOf_(b, acc, true); if (r.err) return r.err;
  const imgIds = String(r.f.vals[11] || "").split(",").filter(Boolean);
  r.f.sh.deleteRow(r.f.row);
  deleteVotes_(b.id);
  deleteBy_("comments", 5, 1, b.id);
  imgIds.forEach(iid => deleteBy_("images", 2, 0, iid));
  return { ok: true };
}
// 指定した列の値が一致する行を消す(コメント・画像の後始末)
function deleteBy_(name, width, col, val) {
  const sh = sheet_(name, HDR[name]), rows = readAll_(name, width);
  for (let i = rows.length - 1; i >= 0; i--) if (String(rows[i][col]) === String(val)) sh.deleteRow(i + 2);
}
function imageOf_(id) {
  id = String(id || ""); if (!/^[0-9a-f]{10}$/.test(id)) return { ok: false, error: "invalid" };
  const cache = CacheService.getScriptCache(), hit = cache.get("img_" + id);
  if (hit) return { ok: true, data: hit };
  const sh = sheet_("images", HDR.images), last = sh.getLastRow();
  if (last < 2) return { ok: false, error: "not_found" };
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) { const d = String(sh.getRange(i + 2, 2).getValue()); try { if (d.length < 90000) cache.put("img_" + id, d, 3600); } catch (e) {} return { ok: true, data: d }; }
  return { ok: false, error: "not_found" };
}
// ---- コメント(投稿への返信) ----
function addComment_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const text = txt_(b.text, 200).trim(); if (!text) return { ok: false, error: "invalid" };
  const r = postOf_(b, acc, false); if (r.err) return r.err;
  appendText_("comments", [nid_(), String(b.id), acc.m, text, now_()]);
  try {
    const vals = r.f.vals, id = String(vals[0]), by = String(vals[1]);
    let owner = by;
    if (by.indexOf("匿名:") === 0) { owner = ""; memberRows_().some(m => { if (anonTag_(m.name, id) === by) { owner = m.name; return true; } return false; }); }
    if (owner && owner !== acc.m) {
      const t = postLabel_(vals), brief = t.length > 30 ? t.slice(0, 30) + "…" : t;
      notify_("comment", "投稿に返信がありました", acc.m + "さん: " + (text.length > 60 ? text.slice(0, 60) + "…" : text) + "(" + brief + ")", "", owner);
    }
  } catch (e) {}
  return { ok: true };
}
// ---- ログインID・パスワードの変更(本人のみ。現在のパスワードの確認が必要) ----
function changeUser_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const nu = String(b.newU || "").trim();
  if (!nu || nu.length > 40 || /[\s,|]/.test(nu) || nu.toLowerCase() === "admin" || acc.u.toLowerCase() === "admin") return { ok: false, error: "invalid" };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const low = nu.toLowerCase();
    if (accountRows_().some(a => a.row !== acc.row && a.u.toLowerCase() === low)) return { ok: false, error: "user_exists" };
    if (memberRows_().some(m => m.name.toLowerCase() === low && m.name !== acc.m)) return { ok: false, error: "name_exists" };
    sheet_("members").getRange(acc.row, 8).setNumberFormat("@").setValue(nu);
  } finally { lock.releaseLock(); }
  return { ok: true, name: acc.m };
}
// 管理者がアカウントを作る(限定公開用)。members シートに1行足す: A 表示名 / H ログインID / I パスワード(SHA-256)
function createAccount_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  if (!isAdmin_(acc)) return { ok: false, error: "forbidden" };
  const name = String(b.name || "").trim(), nu = String(b.newU || "").trim(), ph = String(b.newPassHash || "").toLowerCase();
  const bad = s => !s || s.length > 40 || /[\s,、|]/.test(s) || s.toLowerCase() === "admin";
  if (bad(name) || bad(nu) || !isHex64_(ph)) return { ok: false, error: "invalid" };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const ln = name.toLowerCase(), lu = nu.toLowerCase();
    const accs = accountRows_(), mems = memberRows_();
    if (accs.some(a => a.u.toLowerCase() === lu || a.u.toLowerCase() === ln)) return { ok: false, error: "user_exists" };
    if (mems.some(m => m.name.toLowerCase() === ln || m.name.toLowerCase() === lu)) return { ok: false, error: "name_exists" };
    const sh = sheet_("members");
    sh.appendRow([name, "", "", "", "", "", "", "", ""]);
    sh.getRange(sh.getLastRow(), 8, 1, 2).setNumberFormat("@").setValues([[nu, ph]]);
  } finally { lock.releaseLock(); }
  return { ok: true, name: name };
}
function changePass_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const np = String(b.newPassHash || "").toLowerCase();
  if (!isHex64_(np)) return { ok: false, error: "invalid" };
  sheet_("members").getRange(acc.row, 9).setNumberFormat("@").setValue(np);
  return { ok: true };
}
// アカウントごとのテーマ色(管理者だけが設定できる)。themes シート: A メンバー名 / B 色名(Red…Pink か orig)
// 色の一覧は colors シート(A 名前 / B カラーコード / C 文字色(空なら自動))。空のときは初期の8色を書き込む。
const DEFAULT_COLORS = [["Red", "#FF0033", "#ffffff"], ["Orange", "#FF7A00", "#2a1200"], ["Yellow", "#F5FF3B", "#262a00"], ["Green", "#00FF66", "#00260f"], ["Cyan", "#00E5FF", "#00262b"], ["Blue", "#005BFF", "#ffffff"], ["Purple", "#BF5FFF", "#ffffff"], ["Pink", "#FF4FDB", "#2b0026"]];
function colorRows_() {
  let rows = readAll_("colors", 3).filter(r => String(r[0]).trim());
  if (!rows.length) {
    const sh = sheet_("colors", HDR.colors);
    sh.getRange(2, 1, DEFAULT_COLORS.length, 3).setNumberFormat("@").setValues(DEFAULT_COLORS);
    rows = DEFAULT_COLORS.slice();
  }
  return rows;
}
function setTheme_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  if (!isAdmin_(acc)) return { ok: false, error: "forbidden" };
  const name = String(b.member || "").trim(), color = String(b.color || "");
  const okColor = color === "" || color === "orig" || /^#[0-9a-fA-F]{6}$/.test(color) || colorRows_().some(r => String(r[0]).trim() === color);
  if (!okColor || !memberRows_().some(m => m.name === name)) return { ok: false, error: "invalid" };
  const sh = sheet_("themes", HDR.themes), rows = readAll_("themes", 2);
  const i = rows.findIndex(r => String(r[0]).trim() === name);
  if (i >= 0) sh.getRange(i + 2, 2).setValue(color); else sh.appendRow([name, color]);
  return { ok: true };
}
function deleteComment_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const f = findById_("comments", 5, b.cid);
  if (!f) return { ok: false, error: "not_found" };
  if (String(f.vals[2]) !== acc.m && !isAdmin_(acc)) return { ok: false, error: "forbidden" };
  f.sh.deleteRow(f.row);
  return { ok: true };
}
function deleteVotes_(id) {
  const vs = sheet_("votes", HDR.votes), rows = readAll_("votes", 4);
  for (let i = rows.length - 1; i >= 0; i--) if (String(rows[i][0]) === String(id)) vs.deleteRow(i + 2);
}
function reactPost_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  if (EMOJIS.indexOf(b.emoji) < 0) return { ok: false, error: "invalid" };
  const r = postOf_(b, acc, false); if (r.err) return r.err;
  let R = {};
  try { R = JSON.parse(String(r.f.vals[9] || "{}")) || {}; } catch (e) { R = {}; }
  const legacy = String(r.f.vals[4] || "").split(",").map(x => x.trim()).filter(Boolean);
  if (legacy.length) { R["🙋"] = (R["🙋"] || []).concat(legacy.filter(x => (R["🙋"] || []).indexOf(x) < 0)); r.f.sh.getRange(r.f.row, 5).setValue(""); }
  const list = R[b.emoji] || [];
  R[b.emoji] = list.indexOf(acc.m) >= 0 ? list.filter(x => x !== acc.m) : list.concat([acc.m]);
  if (!R[b.emoji].length) delete R[b.emoji];
  r.f.sh.getRange(r.f.row, 10).setValue(JSON.stringify(R));
  if (R[b.emoji] && R[b.emoji].indexOf(acc.m) >= 0) notifyReact_(r.f.vals, acc, b.emoji);
  return { ok: true };
}
// 自分の投稿にリアクションがついたことを、投稿者に通知する(自分自身のリアクション・短時間の連打は除く)
function notifyReact_(vals, acc, emoji) {
  try {
    const id = String(vals[0]), by = String(vals[1]);
    let owner = by;
    if (by.indexOf("匿名:") === 0) { owner = ""; memberRows_().some(m => { if (anonTag_(m.name, id) === by) { owner = m.name; return true; } return false; }); }
    if (!owner || owner === acc.m) return;
    const cache = CacheService.getScriptCache(), key = "rxn_" + id + "_" + Utilities.base64EncodeWebSafe(acc.m).slice(0, 40);
    if (cache.get(key)) return;
    cache.put(key, "1", 600);
    const who = isAdminName_(acc) ? "だれか" : acc.m + "さん", t = postLabel_(vals), brief = t.length > 40 ? t.slice(0, 40) + "…" : t;
    notify_("react", "リアクション", who + "があなたの投稿に" + emoji + "しました: " + brief, "", owner);
  } catch (e) {}
}
// 投稿者(または管理者)が日程調整を始める: ステータスを「日程調整中」にして候補日を登録する
function startPoll_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const r = postOf_(b, acc, true); if (r.err) return r.err;
  if (String(r.f.vals[6])) return { ok: false, error: "closed" };
  const uniq = cleanCands_(b.cands);
  if (uniq.length < 1) return { ok: false, error: "invalid" };
  deleteVotes_(b.id);
  r.f.sh.getRange(r.f.row, 7, 1, 3).setNumberFormat("@").setValues([["poll", uniq.join("|"), ""]]);
  r.f.sh.getRange(r.f.row, 11).setNumberFormat("@").setValue(cleanTag_(b.tag));
  notifyPollStart_(r.f.vals, acc, uniq);
  return { ok: true };
}
// 日程調整が始まったことを、その投稿に「参加したい(🙋)」と答えたメンバーに通知する(開始した本人は除く)
function notifyPollStart_(vals, acc, cands) {
  try {
    let R = {};
    try { R = JSON.parse(String(vals[9] || "{}")) || {}; } catch (e) { R = {}; }
    const legacy = String(vals[4] || "").split(",").map(x => x.trim()).filter(Boolean);
    const to = (R["🙋"] || []).concat(legacy).filter((x, i, a) => x && x !== acc.m && a.indexOf(x) === i);
    if (!to.length) return;
    const t = postLabel_(vals), brief = t.length > 40 ? t.slice(0, 40) + "…" : t;
    notify_("final", "日程調整が始まりました", "「" + brief + "」の候補日(" + cands.length + "件)に回答してください", "", to);
  } catch (e) {}
}
function cancelPoll_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const r = postOf_(b, acc, true); if (r.err) return r.err;
  if (String(r.f.vals[6]) !== "poll") return { ok: false, error: "closed" };
  deleteVotes_(b.id);
  r.f.sh.getRange(r.f.row, 7, 1, 3).setNumberFormat("@").setValues([["", "", ""]]);
  return { ok: true };
}
function votePost_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const r = postOf_(b, acc, false); if (r.err) return r.err;
  if (String(r.f.vals[6]) !== "poll") return { ok: false, error: "closed" };
  const n = String(r.f.vals[7]).split("|").length, a = Array.isArray(b.answers) ? b.answers.map(String) : [];
  if (a.length !== n || a.some(x => x !== "o" && x !== "t" && x !== "x")) return { ok: false, error: "invalid" };
  const sh = sheet_("votes", HDR.votes), rows = readAll_("votes", 4);
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === String(b.id) && String(rows[i][1]) === acc.m) {
    sh.getRange(i + 2, 3, 1, 2).setNumberFormat("@").setValues([[a.join(","), now_()]]); return { ok: true };
  }
  appendText_("votes", [String(b.id), acc.m, a.join(","), now_()]);
  return { ok: true };
}
// 確定すると、ステータスが「確定」になり、その日がカレンダーの予定に入る
function finalizePost_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const r = postOf_(b, acc, true); if (r.err) return r.err;
  if (String(r.f.vals[6]) !== "poll") return { ok: false, error: "closed" };
  const c = String(r.f.vals[7]).split("|")[parseInt(b.index, 10)];
  if (!c) return { ok: false, error: "invalid" };
  r.f.sh.getRange(r.f.row, 7).setValue("done");
  r.f.sh.getRange(r.f.row, 9).setNumberFormat("@").setValue(c);
  const ev = sheet_("events", EVH), n = ev.getLastRow() + 1;
  const ci = parseInt(b.index, 10), yes = readAll_("votes", 4).filter(v => String(v[0]) === String(r.f.vals[0]) && String(v[2]).split(",")[ci] === "o").map(v => String(v[1]));
  ev.getRange(n, 1, 1, 8).setNumberFormat("@").setValues([[c.slice(0, 10), postLabel_(r.f.vals).slice(0, 60), c.slice(11), "", String(r.f.vals[1]).indexOf("匿名:") === 0 ? "匿名" : String(r.f.vals[1]), String(r.f.vals[3] || ""), memList_(yes.join(",")), cleanTag_(r.f.vals[10])]]);
  notify_("final", "予定が決まりました", c.slice(0, 10).replace(/-/g, "/") + (c.slice(11) ? " " + c.slice(11) : "") + " " + postLabel_(r.f.vals).slice(0, 50), "");
  return { ok: true };
}


// ---- スマホへのプッシュ通知 ----
// 購読情報は push シートに保存(画面には出さない)。送信はGitHub Actions(push.yml)が行い、ここからはその起動だけを依頼する。
// Script Properties に GITHUB_PAT(リポジトリの Contents 書き込み権限つきトークン)と PUSH_TOKEN(Secrets と同じ文字列)が必要。
const PUSH_EVENT = "notify-dev"; // 開発用。本番反映時(tools/promote.sh)に "notify" へ置き換わる
const PUSH_HDR = ["member", "endpoint", "sub", "at"];
function isAdminName_(acc) { return String(acc.m).toLowerCase() === "admin" || String(acc.u || "").toLowerCase() === "admin"; }
function pushSub_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const sub = b.sub && typeof b.sub === "object" ? b.sub : null;
  const ep = sub && typeof sub.endpoint === "string" ? sub.endpoint : "";
  if (!/^https:\/\//.test(ep) || ep.length > 600) return { ok: false, error: "invalid" };
  const sh = sheet_("push", PUSH_HDR), last = sh.getLastRow();
  if (last >= 2) { const rows = sh.getRange(2, 1, last - 1, 2).getValues(); for (let i = rows.length - 1; i >= 0; i--) if (String(rows[i][1]) === ep) sh.deleteRow(i + 2); }
  if (b.on !== false) {
    const l2 = sh.getLastRow(), mine = l2 >= 2 ? sh.getRange(2, 1, l2 - 1, 1).getValues().filter(r => String(r[0]) === acc.m).length : 0;
    if (mine >= 5) return { ok: false, error: "too_many" };
    appendText_("push", [acc.m, ep, JSON.stringify({ endpoint: ep, keys: { p256dh: String((sub.keys || {}).p256dh || ""), auth: String((sub.keys || {}).auth || "") } }), now_()]);
  }
  return { ok: true };
}
// 通知の種類ごとのオン/オフ(利用者ごと)。行がない人は全部オン
const NOTIF_KINDS = ["post", "final", "react", "comment", "remind"];
// アップデート告知: メンバーごとに「最後に見た告知のID」を保存する
function seenUpdOf_(rows, name) { const r = rows.find(x => String(x[0]) === name); return r ? String(r[1] || "") : ""; }
function ackUpdate_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const id = String(b.id || "").slice(0, 60);
  if (!id) return { ok: false, error: "invalid" };
  const sh = sheet_("updateseen", ["member", "id"]), last = sh.getLastRow();
  let row = 0;
  if (last >= 2) { const rows = sh.getRange(2, 1, last - 1, 1).getValues(); for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === acc.m) { row = i + 2; break; } }
  if (!row) row = Math.max(last, 1) + 1;
  sh.getRange(row, 1, 1, 2).setNumberFormat("@").setValues([[acc.m, id]]);
  return { ok: true };
}
// キーワードで獲得する実績: achkeys シート(id=実績の「対象タグ」欄の値, keyword)に正解を置く。正解はサーバーだけが持つ。
function kwNorm_(x) { return String(x == null ? "" : x).normalize("NFKC").replace(/\s+/g, "").toLowerCase(); }
function achKeyword_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const kw = kwNorm_(b.keyword).slice(0, 100);
  if (!kw) return { ok: false, error: "invalid" };
  const cache = CacheService.getScriptCache(), ck = "kwtry_" + Utilities.base64EncodeWebSafe(acc.m).slice(0, 40), tries = Number(cache.get(ck) || 0);
  if (tries >= 10) return { ok: false, error: "too_many" };
  const key = readAll_("achkeys", 2).find(x => kwNorm_(x[1]) && kwNorm_(x[1]) === kw);
  if (!key) { cache.put(ck, String(tries + 1), 600); return { ok: true, correct: false }; }
  const id = String(key[0]);
  const have = readAll_("achkw", 2).some(x => String(x[0]) === acc.m && String(x[1]) === id);
  if (!have) { appendText_("achkw", [acc.m, id]); bust_(); }
  return { ok: true, correct: true, id: id, already: have };
}
function prefsMap_() {
  const m = {}; readAll_("notifyprefs", 2).forEach(r => { m[String(r[0])] = String(r[1]) === "-" ? [] : String(r[1]).split(",").filter(Boolean); }); return m;
}
function prefsOf_(name) { const m = prefsMap_(); return m[name] || NOTIF_KINDS.slice(); }
function pushPrefs_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  const kinds = (Array.isArray(b.kinds) ? b.kinds : []).filter(k => NOTIF_KINDS.indexOf(k) >= 0), val = kinds.join(",") || "-";
  const sh = sheet_("notifyprefs", ["member", "kinds"]), last = sh.getLastRow();
  let row = 0;
  if (last >= 2) { const rows = sh.getRange(2, 1, last - 1, 1).getValues(); for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === acc.m) { row = i + 2; break; } }
  if (!row) { row = last < 1 ? 2 : last + 1; }
  sh.getRange(row, 1, 1, 2).setNumberFormat("@").setValues([[acc.m, val]]);
  return { ok: true };
}
// 自分の端末にだけテスト通知を送る(通知の種類の設定に関係なく届く)
function pushTest_(b) {
  const acc = verify_(b.u, b.passHash); if (!acc) return authFail_();
  if (!PropertiesService.getScriptProperties().getProperty("GITHUB_PAT")) return { ok: false, error: "no_pat" };
  notify_("test", "テスト通知", "開発環境からのテスト通知です(" + now_() + ")", "", acc.m);
  return { ok: true };
}
function pushTokenOk_(b) { const t = PropertiesService.getScriptProperties().getProperty("PUSH_TOKEN"); return !!t && String(b.token || "") === t; }
function pushSubs_(b) {
  if (!pushTokenOk_(b)) return { ok: false, error: "auth" };
  const raw = CacheService.getScriptCache().get("pm_" + String(b.n || ""));
  if (!raw) return { ok: false, error: "expired" };
  const msg = JSON.parse(raw), subs = [], pm = prefsMap_();
  readAll_("push", 4).forEach(r => {
    if (msg.exclude && String(r[0]) === msg.exclude) return;
    if (msg.only && [].concat(msg.only).indexOf(String(r[0])) < 0) return;
    const k = pm[String(r[0])]; if (msg.kind !== "test" && k && k.indexOf(msg.kind) < 0) return;
    try { subs.push({ m: String(r[0]), sub: JSON.parse(String(r[2])) }); } catch (e) {}
  });
  return { ok: true, subs: subs, msg: { title: msg.title, body: msg.body } };
}
function pushPrune_(b) {
  if (!pushTokenOk_(b)) return { ok: false, error: "auth" };
  const dead = {}; (Array.isArray(b.endpoints) ? b.endpoints : []).forEach(e => { dead[String(e)] = 1; });
  const sh = sheet_("push", PUSH_HDR), last = sh.getLastRow();
  if (last >= 2) { const rows = sh.getRange(2, 1, last - 1, 2).getValues(); for (let i = rows.length - 1; i >= 0; i--) if (dead[String(rows[i][1])]) sh.deleteRow(i + 2); }
  return { ok: true };
}
// 通知の内容はここに一時保存し、GitHub側には合言葉(n)だけを渡す(リポジトリが公開でも内容が見えないように)
function notify_(kind, title, body, excludeMember, onlyMember) {
  try {
    const pat = PropertiesService.getScriptProperties().getProperty("GITHUB_PAT");
    if (!pat) return;
    const n = Utilities.getUuid();
    CacheService.getScriptCache().put("pm_" + n, JSON.stringify({ kind: kind, title: title, body: body, exclude: excludeMember || "", only: onlyMember || "" }), 600);
    UrlFetchApp.fetch("https://api.github.com/repos/sprite1603/nazocla-portal/dispatches", {
      method: "post", muteHttpExceptions: true, contentType: "application/json",
      headers: { Authorization: "Bearer " + pat, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "nazocla-portal" },
      payload: JSON.stringify({ event_type: PUSH_EVENT, client_payload: { n: n } })
    });
  } catch (e) {}
}
// 初回だけ、Apps Script のエディタでこの関数を実行して外部通信の権限を許可する
function authorizeNotify() { UrlFetchApp.fetch("https://api.github.com/zen", { muteHttpExceptions: true }); }


// ---- 予定のリマインド(前日の夜・当日の朝) ----
// 初回だけ、Apps Script のエディタで setupReminders を実行する(時間トリガーが作られ、権限の許可を求められる)
function setupReminders() {
  ScriptApp.getProjectTriggers().forEach(t => { const h = t.getHandlerFunction(); if (h === "remindEvening" || h === "remindMorning") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("remindEvening").timeBased().everyDays(1).atHour(19).inTimezone("Asia/Tokyo").create();
  ScriptApp.newTrigger("remindMorning").timeBased().everyDays(1).atHour(8).inTimezone("Asia/Tokyo").create();
}
function remindEvening() { sendReminders_("evening", 1); }
function remindMorning() { sendReminders_("morning", 0); }
function sendReminders_(mode, addDays) {
  const d = new Date(); d.setDate(d.getDate() + addDays);
  const target = Utilities.formatDate(d, "Asia/Tokyo", "yyyy-MM-dd");
  const sp = PropertiesService.getScriptProperties(), key = "reminded_" + mode + "_" + target;
  if (sp.getProperty(key)) return; // 同じ日に二重送信しない
  sp.setProperty(key, "1");
  const names = memberRows_().map(m => m.name), per = {};
  readAll_("events", 9).forEach(e => {
    if (String(e[0]) !== target) return;
    const who = {}; String(e[6] || "").split(/[,、|]/).forEach(n => { n = n.trim(); if (n) who[n] = 1; });
    const by = String(e[4] || "").trim(); if (by) who[by] = 1;
    const line = (e[2] ? String(e[2]).replace(/-.*/, "") + " " : "") + String(e[1]) + (e[3] ? "(" + e[3] + ")" : "");
    Object.keys(who).forEach(n => { if (names.indexOf(n) >= 0) (per[n] = per[n] || []).push(line); });
  });
  Object.keys(per).forEach(n => {
    const lines = per[n], head = mode === "evening" ? "明日の予定" : "今日の予定";
    notify_("remind", head, lines.length === 1 ? lines[0] : lines.length + "件: " + lines.join(" / "), "", n);
  });
  // 古い送信済みの印を掃除する
  try { const all = sp.getProperties(); Object.keys(all).forEach(k => { if (k.indexOf("reminded_") === 0 && k.split("_")[2] < Utilities.formatDate(new Date(Date.now() - 10 * 86400000), "Asia/Tokyo", "yyyy-MM-dd")) sp.deleteProperty(k); }); } catch (e) {}
}


// ---- Notion「謎解き予定」→ 予定への自動反映 ----
// 準備: Notion の内部インテグレーションのトークンを、スクリプトプロパティ NOTION_TOKEN に保存し、
//       Notion の「謎解き予定」DB にそのインテグレーションを接続する。
//       その後、Apps Script のエディタで setupNotionSync を1回実行すると、5分おきに自動反映される。
// events シートの J列(nid)=NotionページID、K列(nsig)=最後に反映した内容の印。Notionで変わったときだけ上書きする。
const NOTION_DB = "371b37ad-bf34-809b-a194-d9dfd55d8f2b";
function setupNotionSync() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === "syncNotion") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("syncNotion").timeBased().everyMinutes(5).create();
  syncNotion();
}
function notionPages_(tok) {
  const out = []; let cursor = null;
  for (let i = 0; i < 30; i++) {
    const res = UrlFetchApp.fetch("https://api.notion.com/v1/databases/" + NOTION_DB + "/query", {
      method: "post", muteHttpExceptions: true, contentType: "application/json",
      headers: { Authorization: "Bearer " + tok, "Notion-Version": "2022-06-28" },
      payload: JSON.stringify(cursor ? { page_size: 100, start_cursor: cursor } : { page_size: 100 })
    });
    if (res.getResponseCode() !== 200) throw new Error("notion " + res.getResponseCode() + " " + res.getContentText().slice(0, 200));
    const j = JSON.parse(res.getContentText());
    j.results.forEach(p => out.push(p));
    if (!j.has_more) return out;
    cursor = j.next_cursor;
  }
  throw new Error("notion: too many pages");
}
function notionEvent_(p, names, byName) {
  const pr = p.properties || {};
  const txt = a => (a || []).map(x => x.plain_text || "").join("").trim();
  const title = txt((pr["公演名"] || {}).title), d = (pr["日付"] || {}).date;
  if (!title || !d || !d.start) return null;
  const jd = s => Utilities.formatDate(new Date(s), TZ, "yyyy-MM-dd"), jt = s => Utilities.formatDate(new Date(s), TZ, "HH:mm");
  const hasT = String(d.start).length > 10;
  const date = hasT ? jd(d.start) : String(d.start).slice(0, 10);
  let time = "", end = "";
  if (hasT) {
    let e = d.end || "";
    if (!e) { const mins = (pr["所要時間（分）"] || {}).number; if (mins > 0) e = new Date(new Date(d.start).getTime() + mins * 60000).toISOString(); }
    if (e && String(e).length > 10 && jd(e) === date) time = jt(d.start) + "-" + jt(e);
    else { time = jt(d.start); if (e && jd(e) > date) end = jd(e); }
  } else if (d.end && String(d.end).slice(0, 10) > date) end = String(d.end).slice(0, 10);
  const sel = k => ((pr[k] || {}).select || {}).name || "";
  const inner = [sel("団体名"), sel("形式")].filter(Boolean).join("・"), pl = sel("場所");
  const place = pl ? pl + (inner ? "(" + inner + ")" : "") : (inner ? "(" + inner + ")" : "");
  const seen = {}, mem = ((pr["メンバー"] || {}).multi_select || []).map(o => o.name).map(n => names.indexOf(n) >= 0 ? n : names.indexOf(n + "_dev") >= 0 ? n + "_dev" : "").filter(n => n && !seen[n] && (seen[n] = 1)).join(",");
  const row = [date, clean_(title).slice(0, 60), time, clean_(place), byName, "", mem, "謎解き公演", end];
  return { nid: String(p.id), row: row, sig: "s" + sha256Hex_(JSON.stringify(row.filter((_, i) => i !== 4))).slice(0, 16) };
}
function syncNotion() {
  const tok = PropertiesService.getScriptProperties().getProperty("NOTION_TOKEN");
  if (!tok) return { ok: false, error: "no_token" };
  let pages;
  try { pages = notionPages_(tok); } catch (e) { console.error(String(e)); return { ok: false, error: String(e) }; }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: "busy" };
  try {
    const names = memberRows_().map(m => m.name);
    const byName = names.indexOf("ヒロ") >= 0 ? "ヒロ" : names.indexOf("ヒロ_dev") >= 0 ? "ヒロ_dev" : (names[0] || "");
    const sh = sheet_("events", EVH);
    sh.getRange(1, 10, 1, 2).setValues([["nid", "nsig"]]);
    const last = sh.getLastRow(), rows = last >= 2 ? sh.getRange(2, 1, last - 1, 11).getValues().map(r => r.map(cell_)) : [];
    const nidIdx = {}; rows.forEach((r, i) => { if (r[9]) nidIdx[String(r[9])] = i; });
    const live = {}, adds = [], dels = [], norm = s => String(s).replace(/\s+/g, "").toLowerCase();
    let changed = 0;
    pages.forEach(p => {
      const ev = notionEvent_(p, names, byName); if (!ev) return;
      live[ev.nid] = 1;
      let i = nidIdx[ev.nid];
      if (i === undefined) {
        const k = rows.findIndex(r => !r[9] && String(r[0]) === ev.row[0] && norm(r[1]) === norm(ev.row[1]));
        if (k >= 0) { rows[k][9] = ev.nid; nidIdx[ev.nid] = k; sh.getRange(k + 2, 10, 1, 2).setNumberFormat("@").setValues([[ev.nid, ev.sig]]); changed++; return; }
        adds.push(ev.row.concat([ev.nid, ev.sig])); return;
      }
      if (String(rows[i][10]) === ev.sig) return;
      const keepBy = rows[i][4] || byName, vals = ev.row.slice(); vals[4] = keepBy;
      sh.getRange(i + 2, 1, 1, 9).setNumberFormat("@").setValues([vals]);
      sh.getRange(i + 2, 10, 1, 2).setNumberFormat("@").setValues([[ev.nid, ev.sig]]);
      changed++;
    });
    if (pages.length) rows.forEach((r, i) => { if (r[9] && !live[String(r[9])]) dels.push(i + 2); });
    dels.sort((a, b) => b - a).forEach(n => { sh.deleteRow(n); changed++; });
    if (adds.length) {
      const n = sh.getLastRow() + 1;
      sh.getRange(n, 1, adds.length, 11).setNumberFormat("@").setValues(adds); changed += adds.length;
    }
    if (changed) bust_();
    return { ok: true, pages: pages.length, changed: changed, added: adds.length, removed: dels.length };
  } finally { lock.releaseLock(); }
}
