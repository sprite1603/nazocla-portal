# NAZOCLA Portal

ボードゲーム部用のレーティング・戦績サイトです。画面は GitHub Pages、データは Google スプレッドシート(Google Apps Script 経由)に保存されます。

- `index.html` / `config.js` … GitHub Pages で公開されるサイト本体
- `gas/Code.gs` … スプレッドシートに紐づける Apps Script (API)。`gas/` を変更して push すると GitHub Actions が自動でデプロイします

## セットアップ(最初の1回)

1. データを入れているスプレッドシートを開く → 「拡張機能」→「Apps Script」
2. 既定の `コード.gs` の中身を全部消して、このリポジトリの `Code.gs` を貼り付けて保存
3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
   - 次のユーザーとして実行: **自分**
   - アクセスできるユーザー: **全員**
4. 初回は権限の承認を求められるので承認(「詳細」→「(プロジェクト名)に移動」)
5. 発行された `https://script.google.com/macros/s/…/exec` をコピー
6. このリポジトリの `config.js` の `apiUrl` に貼り付けてコミット

## 更新のしかた

- `Code.gs` を直したとき: Apps Script で貼り替え →「デプロイを管理」→ 鉛筆 → 新バージョン →「デプロイ」(URLは変わりません)
- サイトを直したとき: `index.html` をコミットすれば GitHub Pages に反映されます

## 仕組みと注意

- 書き込みはすべて Apps Script 側でログインを確認し、本人・管理者だけが許された範囲に限って書き込めます。パスワードは SHA-256 のハッシュで保存され、画面側には返されません(以前に平文で保存されたパスワードは、初回ログイン時に自動でハッシュへ移行します)。
- 本格的な認証ではないため、他サービスと同じパスワードは使わないでください。
- アイコン画像は小さくリサイズしてスプレッドシートの `icons` シートに保存されます。変動係数(K値)は `settings` シートです。
- `members` シートの G 列が、メンバーごとの「レートを非公開にするゲーム」です(ここは自動で使われます)。

## スマホへのプッシュ通知(任意)

新しい投稿・日程の確定のときに、通知をオンにした端末へ通知します。仕組み: Apps Script → GitHub Actions(`push.yml`) → Webプッシュ。

1. GitHub の Settings → Secrets and variables → Actions に追加
   - `VAPID_PRIVATE_KEY`: 通知用の秘密鍵(公開鍵は `config.js` の `vapidKey`)
   - `PUSH_TOKEN`: 任意の長いランダム文字列
2. GitHub の Settings → Developer settings → Fine-grained tokens で、このリポジトリだけに **Contents: Read and write** を付けたトークンを作る
3. Apps Script の「プロジェクトの設定」→「スクリプト プロパティ」に追加
   - `GITHUB_PAT`: 手順2のトークン
   - `PUSH_TOKEN`: 手順1と同じ文字列
4. Apps Script のエディタで関数 `authorizeNotify_` を1回実行し、外部通信を許可する
5. 各メンバーが マイページ →「通知をオンにする」(iPhone は先に「ホーム画面に追加」して、そのアイコンから開く)
