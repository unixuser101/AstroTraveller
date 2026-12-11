#!/usr/bin/env bash
# Build the Astro Traveller Android APK: copies the web app into a Capacitor Android project and builds it.
# Needs Node 20+, JDK 21 and the Android SDK (ANDROID_HOME). Output: tools/android/AstroTraveller.apk
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
cd "$here"

# 1. The web app, as served on GitHub Pages, with its sky data. The APK runs this copy (2.52 on), so it opens with
# no signal; capacitor.config.json serves it as https://unixuser101.github.io/, the web app's own address, so the
# plans and settings saved by earlier versions (which loaded the live site) are still there.
rm -rf www && mkdir www
cp -r "$root"/{index.html,app.js,sky.js,sat.js,meteors.js,events.js,darksky.js,data.js,extra.js,quasars.js,example-trip.js,wmm.js,sw.js,manifest.webmanifest,favicon.ico,comets.json,asteroids.json,satellites.json,starlink.json,stars2.json,icons,vendor,planets} www/

# 2. A fresh Android project
npm ci --no-audit --no-fund
rm -rf android
npx cap add android
npx cap sync android

# 3. Location permission (GPS), camera (horizon photos), keep the screen on, app icon
man=android/app/src/main/AndroidManifest.xml
perl -0pi -e 's#(<manifest[^>]*>)#$1\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />\n    <uses-feature android:name="android.hardware.sensor.compass" android:required="false" />\n    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />#' "$man"
perl -0pi -e 's#android:name=".MainActivity"#android:name=".MainActivity"\n            android:screenOrientation="portrait"#' "$man"
res=android/app/src/main/res
# plain black launch screen instead of the Capacitor logo
perl -pi -e 's#\@drawable/splash#\@android:color/black#' "$res/values/styles.xml"
# Adaptive app icon: the artwork as the background layer (from tools/icon/make.py); legacy icons for old Android
cp -r "$here"/res/mipmap-* "$res"/

# 4. Version from the git commit count, so each build installs over the last one
code=$(git -C "$root" rev-list --count HEAD 2>/dev/null || echo 1)
# version.txt holds "MAJOR BASE": the name is MAJOR.(commit count - BASE), e.g. 2.0 for the first 2.x build
read major base < "$here/version.txt"
name="$major.$((code - base))"
perl -pi -e "s/versionCode \d+/versionCode $code/; s/versionName \"[^\"]*\"/versionName \"$name\"/" android/app/build.gradle

# 5. Build and sign. The signing key is kept in this folder so every build can update the installed app.
(cd android && ./gradlew --no-daemon assembleRelease)
bt=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
"$bt/zipalign" -f -p 4 android/app/build/outputs/apk/release/app-release-unsigned.apk aligned.apk
"$bt/apksigner" sign --ks myskyview.keystore --ks-pass pass:myskyview --key-pass pass:myskyview --ks-key-alias myskyview --out AstroTraveller.apk aligned.apk
"$bt/apksigner" verify AstroTraveller.apk
rm -f aligned.apk
echo "Built $here/AstroTraveller.apk"
