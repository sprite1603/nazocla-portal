// GitHub Actions から呼ばれ、登録済みの端末へWebプッシュ通知を送る。
// 必要なSecrets: VAPID_PRIVATE_KEY, PUSH_TOKEN  /  通知の中身は合言葉(client_payload.n)を使ってApps Scriptから受け取る(公開リポジトリに内容が残らないように)
const fs = require("fs"), webpush = require("web-push");
const ev = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")), pl = ev.client_payload || {};
const DEV = ev.action === "notify-dev"; // 開発環境からの通知は dev/config.js の接続先を使う
const cfg = fs.readFileSync(DEV ? "dev/config.js" : "config.js", "utf8");
const API = (/apiUrl:\s*"([^"]+)"/.exec(cfg) || [])[1], PUB = (/vapidKey:\s*"([^"]+)"/.exec(cfg) || [])[1];
const PRIV = process.env.VAPID_PRIVATE_KEY, TOKEN = (DEV && process.env.DEV_PUSH_TOKEN) || process.env.PUSH_TOKEN;
if (!API || !PUB || !PRIV || !TOKEN) { console.error("設定が足りません(config.js の apiUrl/vapidKey、Secrets の VAPID_PRIVATE_KEY/PUSH_TOKEN)"); process.exit(1); }
webpush.setVapidDetails("https://sprite1603.github.io/nazocla-portal/", PUB, PRIV);
(async () => {
  const r = await fetch(API, { method: "POST", redirect: "follow", body: JSON.stringify({ action: "pushSubs", token: TOKEN, n: pl.n || "" }) });
  const j = await r.json();
  if (!j.ok) { console.error("購読情報を取得できませんでした:", j.error); process.exit(1); }
  const body = JSON.stringify({ title: (j.msg && j.msg.title) || "NAZOCLA Portal", body: (j.msg && j.msg.body) || "掲示板が更新されました", tag: "board", url: "./" });
  const dead = []; let ok = 0;
  for (const s of j.subs) {
    try { await webpush.sendNotification(s.sub, body, { TTL: 86400 }); ok++; }
    catch (e) { console.error("送信失敗", e.statusCode); if (e.statusCode === 404 || e.statusCode === 410) dead.push(s.sub.endpoint); }
  }
  console.log("送信 " + ok + " 件 / 失効 " + dead.length + " 件");
  if (dead.length) await fetch(API, { method: "POST", redirect: "follow", body: JSON.stringify({ action: "pushPrune", token: TOKEN, endpoints: dead }) });
})();
