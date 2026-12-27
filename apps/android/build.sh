#!/usr/bin/env bash
# Construit l'APK signé, sans Gradle : l'app n'a aucune dépendance.
# ANDROID_HOME        SDK avec platforms;android-35 et build-tools;35.0.0
# KEYSTORE_PROPERTIES fichier avec storeFile, storePassword (jamais dans le dépôt)
# Pour publier une mise à jour, augmenter VERSION_CODE et garder la même clé.
set -euo pipefail
VERSION_CODE=1 VERSION_NAME=1.0.0
cd "$(dirname "$0")"
bt="$ANDROID_HOME/build-tools/35.0.0" jar="$ANDROID_HOME/platforms/android-35/android.jar"
prop() { sed -n "s/^$1=//p" "$KEYSTORE_PROPERTIES"; }
rm -rf build && mkdir -p build/classes build/gen build/dex
"$bt/aapt2" compile --dir res -o build/res.zip
"$bt/aapt2" link -o build/base.apk -I "$jar" --manifest AndroidManifest.xml -A assets --java build/gen \
  --min-sdk-version 29 --target-sdk-version 35 --version-code $VERSION_CODE --version-name $VERSION_NAME ${AAPT_FLAGS:-} build/res.zip
find java build/gen -name '*.java' > build/sources.txt
javac -nowarn -encoding UTF-8 --release 17 -classpath "$jar" -d build/classes @build/sources.txt
find build/classes -name '*.class' > build/classes.txt
"$bt/d8" --release --min-api 29 --lib "$jar" --output build/dex @build/classes.txt
(cd build/dex && zip -q ../base.apk classes.dex)
"$bt/zipalign" -f -p 4 build/base.apk build/aligned.apk
STORE_PASS="$(prop storePassword)" "$bt/apksigner" sign --ks "$(prop storeFile)" --ks-pass env:STORE_PASS \
  --out build/Soundboard-En-Ligne-Android.apk build/aligned.apk
"$bt/apksigner" verify --print-certs build/Soundboard-En-Ligne-Android.apk | grep SHA-256
