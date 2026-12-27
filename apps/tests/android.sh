#!/usr/bin/env bash
# Installe l'app sur l'émulateur et vérifie qu'elle affiche le site, joue un son et enregistre un fichier.
set -euo pipefail
pkg=io.github.edolorax.soundboard
adb install -r apps/android/build/Soundboard-En-Ligne-Android.apk
adb logcat -c
adb shell am start -W -n $pkg/.MainActivity
sleep 12
adb forward tcp:9333 "localabstract:webview_devtools_remote_$(adb shell pidof $pkg)"
adb shell pm grant $pkg android.permission.POST_NOTIFICATIONS
node apps/tests/android.mjs fond || { adb exec-out screencap -p > android.png; adb logcat -d | tail -200; exit 1; }
adb exec-out screencap -p > android.png
adb shell ls -la /sdcard/Download/ | tee downloads.txt
grep -q "essai é.wav" downloads.txt
if adb logcat -d | grep "FATAL EXCEPTION"; then exit 1; fi
echo "Android OK"
