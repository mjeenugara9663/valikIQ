#!/usr/bin/env bash
# Opens the app on an emulator, takes pictures, and fails if it does not start or if it crashes.
# usage: phone.sh   (needs one running emulator, and out/app-debug.apk)
set -u
mkdir -p shots; P=in.vrisama.vakiliq; SITE=https://vakiliq.vrisama.in; bad=0
say() { echo "$*" | tee -a shots/result.txt; }
shot() { sleep "${2:-6}"; adb exec-out screencap -p > "shots/$1.png"; }
top() { adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' ; }
adb shell getprop ro.build.version.release | sed 's/^/Android /' | tee -a shots/result.txt
adb shell dumpsys package com.android.chrome | grep -m1 versionName | tee -a shots/result.txt
# Until the site's link file is live, tell this test browser to trust the site. A real phone checks the link file instead.
adb shell "echo '_ --disable-fre --no-default-browser-check --no-first-run --disable-digital-asset-link-verification-for-url=\"$SITE\"' > /data/local/tmp/chrome-command-line"
adb shell am set-debug-app --persistent com.android.chrome
adb install -r out/app-debug.apk || { say "FAIL install"; exit 1; }
adb logcat -c
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null
shot 0-splash 1; shot 1-start 14; say "start: $(top)"
adb shell dumpsys activity activities | grep -E "Task\{|Hist " | head -20 >> shots/result.txt
for u in signin old-new privacy; do
  adb shell am start -W -a android.intent.action.VIEW -d "$SITE/#/$u" -n $P/.LauncherActivity >/dev/null; shot "2-$u" 9; say "$u: $(top)"
done
adb shell input keyevent KEYCODE_BACK; shot 3-back 4; say "back: $(top)"
adb shell am force-stop com.android.chrome; adb shell am force-stop $P; adb shell svc wifi disable; adb shell svc data disable; sleep 4
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null; shot 4-offline 10; say "offline: $(top)"
adb logcat -d > shots/logcat.txt
grep -A12 "FATAL EXCEPTION" shots/logcat.txt | grep -q "$P" && { say "FAIL the app crashed"; bad=1; }
grep -q "$P" <(sed -n 's/^start: //p' shots/result.txt; cat shots/result.txt) || { say "FAIL the app did not open"; bad=1; }
[ $bad = 0 ] && say "PASS"
exit $bad
