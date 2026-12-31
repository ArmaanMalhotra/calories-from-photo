#!/bin/bash
# Double-click this file in Finder to start the app's development server.
# A QR code will appear — scan it with your iPhone's Camera app to open the app in Expo Go.
# Close this window (or press Ctrl+C) to stop.

cd "$(dirname "$0")/app" || exit 1
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js isn't installed. Install Node.js and npm, then reopen this launcher."
  read -r -p "Press Enter to close."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Installing dependencies (first run only)…"
  npm install
fi

echo ""
echo "Starting… if your iPhone can't connect, close this window and run:  npx expo start --tunnel"
echo ""
npx expo start
