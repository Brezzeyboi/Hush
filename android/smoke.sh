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
sleep 3
adb shell pidof "$app"
adb shell uiautomator dump /sdcard/window.xml
adb shell cat /sdcard/window.xml | grep -Ei 'Listen together|Join Jam|Jam invite' > /dev/null || {
  adb logcat -d -s AndroidRuntime:E chromium:E
  adb shell cat /sdcard/window.xml
  exit 1
}
echo 'Hush opened the local Jam prompt without fetching audio.'
