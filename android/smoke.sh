#!/usr/bin/env bash
set -euo pipefail
app=app.hush.player.community
adb install -r android/build/Hush.apk
adb shell svc wifi disable
adb shell svc data disable
adb logcat -c
adb shell am start -W -n "$app/.Main"
sleep 6
adb shell pidof "$app" || { adb logcat -d -s AndroidRuntime:E chromium:E; exit 1; }
adb shell am start -W -a android.intent.action.VIEW -d 'hush://jam/0123456789abcdef01234567' -p "$app"
for _ in {1..25}; do
  adb shell pidof "$app" > /dev/null || break
  adb logcat -d -s HushUI:I AndroidRuntime:E > android/build/boot.log
  if grep -q "Jam form matched: true" android/build/boot.log; then
    echo "Hush showed the supplied Jam code in the offline Android WebView."
    exit 0
  fi
  sleep 1
done
adb logcat -d -s AndroidRuntime:E HushUI:I chromium:E
exit 1
