// 開発用環境の設定。apiUrl は「開発用のスプレッドシート」に紐づけた Apps Script のウェブアプリURL(…/exec)にする。
// 本番のURLは絶対に入れないこと(本番データを書き換えてしまいます)。
window.APP_CONFIG = { dev: true, apiUrl: "", vapidKey: "" };
