#!/bin/bash
# Double-click this file in Finder to publish the free AI server and give it your Groq key.
# Your key is typed in privately here, goes straight to Cloudflare (encrypted), and is never
# saved on this Mac, shown on screen, or put in the code.
# Safe to run again any time (for example, to change the key).

cd "$(dirname "$0")/worker" || exit 1
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

fail() {
  echo ""
  echo "❌ $1"
  read -r -p "Press Enter to close."
  exit 1
}

command -v node >/dev/null 2>&1 || fail "Node.js isn't installed. Ask Claude to set it up, then try again."

if [ ! -d node_modules ]; then
  echo "Getting ready (first run only)…"
  npm install --no-fund --no-audit >/dev/null 2>&1 || fail "Couldn't install the tools. Check your internet connection."
fi

echo ""
echo "Step 1 of 3 — Sign in to Cloudflare"
if npx wrangler whoami 2>/dev/null | grep -q "You are logged in"; then
  echo "Already signed in ✓"
else
  echo "A browser window will open. Sign in and click Allow, then come back here."
  npx wrangler login || fail "Cloudflare sign-in didn't finish. Run this again to retry."
fi

echo ""
echo "Step 2 of 3 — Publishing the free AI server"
LOG="$(mktemp)"
# `script` keeps the window interactive (wrangler may ask you to pick a workers.dev name) while saving the output.
script -q "$LOG" npx wrangler deploy
URL="$(grep -oE 'https://[a-zA-Z0-9.-]+\.workers\.dev' "$LOG" | head -1)"
rm -f "$LOG"
[ -n "$URL" ] || fail "Publishing didn't finish. If it asked you to choose a workers.dev name, run this again and pick one."
echo "$URL" > deployed-url.txt
echo "Published at $URL ✓"

echo ""
echo "Step 3 of 3 — Your Groq key"
echo "Paste your Groq API key (it starts with gsk_) and press Enter."
echo "Nothing will appear as you paste — that's normal, it's hidden."
read -r -s KEY
echo ""
KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"
[ -n "$KEY" ] || fail "No key was pasted. Run this again to retry."
case "$KEY" in
  gsk_*) ;;
  *) echo "(That doesn't start with gsk_, but trying anyway.)" ;;
esac
printf '%s' "$KEY" | npx wrangler secret put GROQ_API_KEY >/dev/null 2>&1 || { unset KEY; fail "Couldn't save the key to Cloudflare. Run this again to retry."; }
unset KEY

echo "Checking…"
sleep 3
if curl -fsS "$URL/health" | grep -q '"configured":true'; then
  echo ""
  echo "✅ All done! The free AI is switched on for everyone using the app."
  echo "   Tell Claude \"done\" so it can test it."
else
  echo ""
  echo "⚠️  The key was sent, but the server doesn't see it yet. Wait a minute and tell Claude."
fi
read -r -p "Press Enter to close."
