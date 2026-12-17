#!/bin/sh
# dev/ で試した画面とサーバーコードを本番(ルート・gas/)に反映する。config.js は本番のものを残す。
set -e
cd "$(dirname "$0")/.."
cp dev/index.html dev/sw.js dev/loading.webp dev/loading2.webp dev/updates.js .
sed -i.bak 's#href="dev-icon-192.png"#href="icon-192.png"#' index.html && rm -f index.html.bak
cp dev/gas/Code.gs dev/gas/appsscript.json gas/
sed -i.bak 's#const PUSH_EVENT = "notify-dev";#const PUSH_EVENT = "notify";#' gas/Code.gs && rm -f gas/Code.gs.bak
echo "dev → 本番 に反映しました(コミット・pushすると公開されます)"
