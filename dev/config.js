// 開発用環境の設定。apiUrl は「開発用のスプレッドシート」に紐づけた Apps Script のウェブアプリURL(…/exec)にする。
// 本番のURLは絶対に入れないこと(本番データを書き換えてしまいます)。
window.APP_CONFIG = { dev: true, apiUrl: "https://script.google.com/macros/s/AKfycbzgDlcnqYNxa9uZOt7Rlr4Wib-vWWf36OISbYH7t-4DcbW4lU3bhdz3bJaHOTddHQ7khA/exec", vapidKey: "", devAssets: ["theme.css", "theme.js", "seed.js"] };
