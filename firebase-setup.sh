#!/usr/bin/env bash
# Use: bash firebase-setup.sh PROJECT_ID OWNER_GMAIL
set -e
cd "$(dirname "$0")"
P="$1"; MAIL="$2"
[ -n "$P" ] && [ -n "$MAIL" ] || { echo "Use: bash firebase-setup.sh PROJECT_ID OWNER_GMAIL"; exit 1; }
[ "$P" = "guru-extreme" ] && { echo "Guru Extreme wala project mat do: uske rules badal jayenge."; exit 1; }
firebase apps:list WEB --project "$P" | grep -q whcc || firebase apps:create WEB whcc --project "$P"
APPID="$(firebase apps:list WEB --project "$P" | grep whcc | grep -o '1:[0-9]*:web:[0-9a-f]*' | head -1)"
OUT="$(firebase apps:sdkconfig WEB "$APPID" --project "$P")"
OUT="$OUT" python3 - <<'PY'
import os, re
o = os.environ['OUT']
keys = ['apiKey','authDomain','projectId','storageBucket','messagingSenderId','appId']
vals = {}
for k in keys:
    m = re.search(r'["\']?%s["\']?\s*:\s*["\']([^"\']*)' % k, o)
    vals[k] = m.group(1) if m else ''
if not vals['apiKey'] or not vals['projectId']:
    raise SystemExit('Config nahi mila. Output:\n' + o)
open('config.js','w').write('export const firebaseConfig = {\n' + ''.join(f'  {k}: "{v}",\n' for k,v in vals.items()) + '};\n')
PY
sed "s/__OWNER_EMAIL__/$MAIL/" firestore.rules.template > firestore.rules
echo '{"firestore":{"rules":"firestore.rules"}}' > firebase.json
firebase deploy --only firestore:rules --project "$P"
echo "Ho gaya. Ab: bash deploy.sh"
