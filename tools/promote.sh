#!/bin/sh
# dev/ で試した画面とサーバーコードを本番(ルート・gas/)に反映する。config.js は本番のものを残す。
set -e
cd "$(dirname "$0")/.."
cp dev/index.html dev/sw.js dev/icon-192.png dev/icon-512.png dev/loading.webp dev/loading2.webp .
cp dev/gas/Code.gs dev/gas/appsscript.json gas/
echo "dev → 本番 に反映しました(コミット・pushすると公開されます)"
