#!/usr/bin/env bash
# Website Firebase Hosting par: https://NAAM.web.app
# Use: bash web.sh NAAM   (pehli baar), baad mein sirf: bash web.sh
set -e
cd "$(dirname "$0")"
SITE="${1:-$(cat .site 2>/dev/null || true)}"
[ -n "$SITE" ] || { echo "Use: bash web.sh whcc-sports"; exit 1; }
P="$(cat .project)"
[ -s config.js ] || { echo "config.js nahi mila. Pehle auto-setup.sh chalao."; exit 1; }
if ! firebase hosting:sites:list --project "$P" 2>/dev/null | grep -qE "(^|[^a-z0-9-])$SITE([^a-z0-9-]|$)"; then
  firebase hosting:sites:create "$SITE" --project "$P" \
    || { echo "Ye naam nahi mila. Doosra naam try karo: bash web.sh naya-naam"; exit 1; }
fi
# Sirf website ki files upload hoti hain (rules aur scripts nahi).
rm -rf public_build && mkdir public_build
cp -r index.html styles.css config.js js public_build/
printf '{"hosting":{"site":"%s","public":"public_build","headers":[{"source":"**","headers":[{"key":"Cache-Control","value":"no-cache"}]}]}}\n' "$SITE" > hosting.json
firebase deploy --config hosting.json --only hosting --project "$P"
echo "$SITE" > .site
echo
echo "Website: https://$SITE.web.app"
echo "Authorized domains mein $SITE.web.app jodo:"
echo "https://console.firebase.google.com/project/$P/authentication/settings"
