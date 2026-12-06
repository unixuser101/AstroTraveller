#!/usr/bin/env bash
# Build the Astro Traveller Windows installer: copies the web app into a Tauri project and builds it.
# Runs on Windows (Git Bash, as on the GitHub Actions windows runner). Needs Node 20+ and Rust (MSVC).
# Output: tools/windows/AstroTraveller-Setup.exe
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
cd "$here"

# 1. The web app, as served on GitHub Pages (the offline fallback), plus the launcher page that opens the live one
rm -rf www && mkdir www
cp -r "$root"/{index.html,app.js,sky.js,sat.js,meteors.js,events.js,darksky.js,data.js,extra.js,quasars.js,example-trip.js,wmm.js,sw.js,manifest.webmanifest,icons,vendor,planets} www/
cp launcher.html www/

# 2. Tools, and the app icon in every size Windows wants
npm ci --no-audit --no-fund
npx tauri icon "$root/icons/icon-512.png" -o src-tauri/icons

# 3. Version from the git commit count, the same as the Android app (e.g. 2.51 becomes 2.51.0)
code=$(git -C "$root" rev-list --count HEAD 2>/dev/null || echo 1)
# (tr: Git on Windows may check the file out with CRLF line endings)
read major base < <(tr -d '\r' < "$root/tools/android/version.txt")
version="$major.$((code - base)).0"
node -e '
  const fs = require("fs"), f = "src-tauri/tauri.conf.json", c = JSON.parse(fs.readFileSync(f));
  c.version = process.argv[1]; fs.writeFileSync(f, JSON.stringify(c, null, 2) + "\n");' "$version"

# 4. Build the installer
npx tauri build --ci
rm -f AstroTraveller-Setup.exe
cp src-tauri/target/release/bundle/nsis/*-setup.exe AstroTraveller-Setup.exe
git -C "$root" checkout -- tools/windows/src-tauri/tauri.conf.json 2>/dev/null || true
echo "Built $here/AstroTraveller-Setup.exe ($version)"
