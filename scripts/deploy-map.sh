#!/bin/sh
# Publish just the standalone map to the existing team URL.
set -eu
root=$(CDPATH= cd "$(dirname "$0")/.." && pwd)
source_file="$root/docs/mapa-cadena-de-valor.html"
test -s "$source_file"
staging=$(mktemp -d)
trap 'rm "$staging/index.html"; rmdir "$staging"' EXIT
cp "$source_file" "$staging/index.html"
cd "$staging"
vercel deploy --project mapa-dinamita-cchc --scope carlos-projects-ed645173 --prod --yes
