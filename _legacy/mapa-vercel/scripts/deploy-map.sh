#!/bin/sh
# Bundle the map inside the server function. No public static HTML copy.
set -eu
root=$(CDPATH= cd "$(dirname "$0")/.." && pwd)
source_file="$root/docs/mapa-cadena-de-valor.html"
test -s "$source_file"
staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
mkdir "$staging/api"
cp "$root/scripts/map-login.js" "$staging/api/map.js"
node -e 'console.log("const mapHtml = " + JSON.stringify(require("fs").readFileSync(process.argv[1],"utf8")) + ";")' "$source_file" >> "$staging/api/map.js"
cd "$staging"
printf '%s\n' '{"rewrites":[{"source":"/","destination":"/api/map"},{"source":"/index.html","destination":"/api/map"}]}' > vercel.json
vercel deploy --project mapa-dinamita-cchc --scope carlos-projects-ed645173 --prod --yes
