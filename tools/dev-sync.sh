#!/bin/sh
# 本番(ルート)の内容を開発用(dev/)にそろえる。dev/config.js と dev/manifest.webmanifest は触らない。
set -e
cd "$(dirname "$0")/.."
cp index.html sw.js icon-192.png icon-512.png loading.webp loading2.webp dev/
cp gas/Code.gs gas/appsscript.json dev/gas/
echo "本番 → dev に反映しました"
