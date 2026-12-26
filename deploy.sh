#!/usr/bin/env bash
# Website GitHub Pages par daalta hai. Dobara chalane par update karta hai.
set -e
cd "$(dirname "$0")"
REPO="${1:-whcc-website}"
USER_NAME="$(gh api user -q .login)"
git config --global --add safe.directory "$PWD" 2>/dev/null || true
[ -f config.js ] || cp config.default.js config.js
[ -d .git ] || git init -q -b main
git config user.name >/dev/null || git config user.name "$USER_NAME"
git config user.email >/dev/null || git config user.email "$USER_NAME@users.noreply.github.com"
gh auth setup-git
git add -A
git commit -qm "WHCC update $(date '+%F %H:%M')" || true
if ! gh repo view "$USER_NAME/$REPO" >/dev/null 2>&1; then
  gh repo create "$REPO" --public
fi
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$USER_NAME/$REPO.git"
git push -u origin main
gh api "repos/$USER_NAME/$REPO/pages" >/dev/null 2>&1 || \
  gh api -X POST "repos/$USER_NAME/$REPO/pages" -f 'source[branch]=main' -f 'source[path]=/' >/dev/null
echo
echo "Website (1-3 minute mein chalu): https://$USER_NAME.github.io/$REPO/"
# Firebase wala address bana ho to use bhi update karo.
[ ! -f .site ] || bash web.sh
