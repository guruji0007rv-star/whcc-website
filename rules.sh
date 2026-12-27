#!/usr/bin/env bash
# Firestore rules ko naye template se update karta hai.
# Owner email purane firestore.rules se hi le liya jata hai, type nahi karna padta.
set -e
cd "$(dirname "$0")"
P="$(cat .project 2>/dev/null || echo whcc-sports-2612260654)"
M="$(grep -o "token.email == '[^']*'" firestore.rules 2>/dev/null | head -1 | cut -d"'" -f2)"
[ -n "$M" ] || { echo "Owner email nahi mila. Chalao: bash firebase-setup.sh PROJECT_ID OWNER_GMAIL"; exit 1; }
sed "s/__OWNER_EMAIL__/$M/" firestore.rules.template > firestore.rules
echo '{"firestore":{"rules":"firestore.rules"}}' > firebase.json
firebase deploy --only firestore:rules --project "$P"
echo "Rules deploy ho gaye."
