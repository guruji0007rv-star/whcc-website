#!/usr/bin/env bash
# Naya Firebase project, database, Google login, rules aur website, sab ek saath.
# Use: bash auto-setup.sh [OWNER_GMAIL]   (dobara chalana safe hai)
set -e
cd "$(dirname "$0")"
MAIL="${1:-$(firebase login:list 2>/dev/null | grep -oE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]+' | head -1)}"
[ -n "$MAIL" ] || { echo "Pehle: firebase login"; exit 1; }
echo "Owner Gmail: $MAIL"
if [ -f .project ]; then P="$(cat .project)"; else
  P="whcc-sports-$(date +%y%m%d%H%M)"
  firebase projects:create "$P" --display-name "WHCC Sports"
  echo "$P" > .project
fi
echo "Project: $P"
if ! firebase firestore:databases:list --project "$P" 2>/dev/null | grep -q '(default)'; then
  firebase firestore:databases:create "(default)" --location=asia-south1 --project "$P" \
    || { echo "Ek minute ruk kar yahi command dobara chalao."; exit 1; }
fi
bash firebase-setup.sh "$P" "$MAIL"
GH="$(gh api user -q .login | tr 'A-Z' 'a-z')"
cat > firebase.json <<JSON
{
  "firestore": { "rules": "firestore.rules" },
  "auth": { "providers": { "googleSignIn": {
    "oAuthBrandDisplayName": "WHCC Sports",
    "supportEmail": "$MAIL",
    "authorizedRedirectUris": ["https://$GH.github.io"]
  } } }
}
JSON
AUTH_OK=1
firebase deploy --only auth --project "$P" || AUTH_OK=0
bash deploy.sh
echo
[ "$AUTH_OK" = 1 ] || echo "Google sign-in yahan se chalu nahi hua: https://console.firebase.google.com/project/$P/authentication/providers"
echo "Aakhri kaam: is page par Authorized domains mein $GH.github.io hona chahiye:"
echo "https://console.firebase.google.com/project/$P/authentication/settings"
