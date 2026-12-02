#!/bin/sh
# Builds every app icon from background.svg + foreground.svg (1024 px = the 108 dp Android adaptive canvas;
# the middle 72 dp is what launchers show). Needs Node with Playwright + Chrome, and ImageMagick.
set -e
here="$(cd "$(dirname "$0")" && pwd)"; root="$here/../.."; t="$(mktemp -d)"
CHROME="${CHROME:-/usr/bin/google-chrome}" node "$here/render.js" "$t"
convert "$t/icon-background.png" "$t/icon-foreground.png" -composite "$t/full.png"
convert "$t/full.png" -gravity center -crop 683x683+0+0 +repage "$t/visible.png"
round() { convert "$t/visible.png" -resize "$1x$1" \( -size "$1x$1" xc:none -fill white -draw "circle $(($1/2)),$(($1/2)) $(($1/2)),0" \) -compose copy_opacity -composite "$2"; }
squircle() { r=$(($1*22/100)); convert "$t/visible.png" -resize "$1x$1" \( -size "$1x$1" xc:none -fill white -draw "roundrectangle 0,0 $(($1-1)),$(($1-1)) $r,$r" \) -compose copy_opacity -composite "$2"; }
for d in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  n=${d%%:*}; s=${d##*:}; a=$((s*108/48)); o="$root/tools/android/res/mipmap-$n"
  convert "$t/icon-background.png" -resize "${a}x${a}" "$o/ic_launcher_background.png"
  convert "$t/icon-foreground.png" -resize "${a}x${a}" "$o/ic_launcher_foreground.png"
  squircle "$s" "$o/ic_launcher.png"; round "$s" "$o/ic_launcher_round.png"
done
squircle 192 "$root/icons/icon-192.png"; squircle 512 "$root/icons/icon-512.png"
convert "$t/visible.png" -resize 512x512 "$root/icons/maskable-512.png"
rm -rf "$t"; echo "icons written"
