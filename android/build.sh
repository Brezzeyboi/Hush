#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tools="$ANDROID_HOME/build-tools/${BUILD_TOOLS_VERSION:-35.0.0}"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
assets=../web/dist
if [[ "${HUSH_USE_BUILT_WEB:-0}" != 1 ]]; then
  (cd ../web && npm ci && npm run build)
fi
test -s "$assets/index.html"
out=build
rm -rf "$out"
mkdir -p "$out"/{gen,dex,classes,res/drawable}
cp -R res/. "$out/res/"
cp "$assets/icon-512.png" "$out/res/drawable/cover.png"
"$tools/aapt2" compile --dir "$out/res" -o "$out/res.zip"
"$tools/aapt2" link -I "$platform" -A "$assets" --manifest AndroidManifest.xml \
    -o "$out/base.apk" --java "$out/gen" "$out/res.zip"
javac --release 17 -encoding UTF-8 -cp "$platform" -d "$out/classes" $(find src "$out/gen" -name '*.java')
jar cf "$out/classes.jar" -C "$out/classes" .
"$tools/d8" --min-api 28 --lib "$platform" --output "$out/dex" "$out/classes.jar"
(cd "$out/dex" && zip -q ../base.apk classes*.dex)
"$tools/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
key="${HUSH_KEYSTORE:-$HOME/.android/hush-community.jks}"
if [[ -z "${HUSH_KEYSTORE:-}" ]]; then
  mkdir -p "$(dirname "$key")"
  export HUSH_PASSWORD=android
  if [[ ! -e "$key" ]]; then
    keytool -genkeypair -keystore "$key" -storepass:env HUSH_PASSWORD -keypass:env HUSH_PASSWORD \
      -alias hush -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Hush Community Test"
  fi
fi
"$tools/apksigner" sign --ks "$key" --ks-pass env:HUSH_PASSWORD --out "$out/Hush.apk" "$out/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$out/Hush.apk"
"$tools/zipalign" -c 4 "$out/Hush.apk"
"$tools/aapt" dump badging "$out/Hush.apk" | grep -E '^(package:|application-label:|launchable-activity:)'
(cd "$out" && sha256sum Hush.apk > SHA256SUMS)
