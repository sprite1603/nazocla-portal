#!/bin/sh
# 本番(ルート)の内容を開発用(dev/)にそろえる。dev/config.js・dev/manifest.webmanifest・dev/dev-icon-*.png(DEV目印つき)は触らない。
set -e
cd "$(dirname "$0")/.."
cp index.html sw.js loading.webp loading2.webp dev/
# 開発用はアイコンを別ファイル名にして、端末のアイコンキャッシュを避ける
sed -i.bak 's#href="icon-192.png"#href="dev-icon-192.png"#' dev/index.html && rm -f dev/index.html.bak
cp gas/Code.gs gas/appsscript.json dev/gas/
echo "本番 → dev に反映しました"
