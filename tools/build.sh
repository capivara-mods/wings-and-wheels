#!/usr/bin/env bash
# Gera dist/wings-and-wheels-<versão>.mcaddon (para o CurseForge e para importar no Bedrock)
# e dist/wings-and-wheels-server.tgz (pastas aviao_bp/aviao_rp para o servidor).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

npm test >/dev/null
VER=$(python3 -c "import json;print('.'.join(map(str,json.load(open('Aviaobe/manifest.json'))['header']['version'])))")

rm -rf dist
mkdir -p "dist/mcaddon/Wings & Wheels BP" "dist/mcaddon/Wings & Wheels RP" dist/server
cp -R Aviaobe/. "dist/mcaddon/Wings & Wheels BP/"
cp -R Aviaore/. "dist/mcaddon/Wings & Wheels RP/"
cp -R Aviaobe dist/server/aviao_bp
cp -R Aviaore dist/server/aviao_rp
find dist -name '._*' -delete
find dist -name '.DS_Store' -delete

(
  cd dist/mcaddon
  COPYFILE_DISABLE=1 zip -X -r "../wings-and-wheels-$VER.mcaddon" "Wings & Wheels BP" "Wings & Wheels RP" >/dev/null
)
(
  cd dist/server
  COPYFILE_DISABLE=1 tar --no-xattrs -czf ../wings-and-wheels-server.tgz aviao_bp aviao_rp
)
rm -rf dist/mcaddon dist/server

echo "Pacotes em dist/:"
ls -1 dist/
