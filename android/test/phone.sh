#!/usr/bin/env bash
# Opens the app on an emulator, takes pictures, and fails if it does not start or if it crashes.
# usage: phone.sh   (needs one running emulator, and out/app-debug.apk)
set -u
mkdir -p shots; P=in.vrisama.vakiliq; SITE=https://vakiliq.vrisama.in; bad=0
say() { echo "$*" | tee -a shots/result.txt; echo "::notice title=Phone test::$*"; } # shows on the run's summary page
shot() { sleep "${2:-6}"; adb exec-out screencap -p > "shots/$1.png"; }
top() { adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' ; }
adb shell getprop ro.build.version.release | { read -r v; say "Android $v"; }
adb shell dumpsys package com.android.chrome | grep -m1 versionName | { read -r v; say "Chrome $v"; }
# Until the site's link file is live, tell this test browser to trust the site. A real phone checks the link file instead.
adb shell "echo '_ --disable-fre --no-default-browser-check --no-first-run --disable-digital-asset-link-verification-for-url=\"$SITE\"' > /data/local/tmp/chrome-command-line"
adb shell am set-debug-app --persistent com.android.chrome
adb install -r out/app-debug.apk || { say "FAIL install"; exit 1; }
adb logcat -c
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null
shot 0-splash 1; shot 1-start 14; say "start: $(top)"
say "tasks: $(adb shell dumpsys activity activities | grep -E "\* Task\{|\* Hist " | head -4 | cut -c1-170 | tr -s " " | tr "\n" "|")"
for u in signin old-new privacy; do
  adb shell am start -W -a android.intent.action.VIEW -d "$SITE/#/$u" -n $P/.LauncherActivity >/dev/null; shot "2-$u" 9; say "$u: $(top)"
done
adb shell input keyevent KEYCODE_BACK; shot 3-back 4; say "back: $(top)"
adb shell am force-stop com.android.chrome; adb shell am force-stop $P; adb shell svc wifi disable; adb shell svc data disable; sleep 4
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null; shot 4-offline 10; say "offline: $(top)"
adb logcat -d > shots/logcat.txt
crash=$(grep -A60 "FATAL EXCEPTION" shots/logcat.txt | grep -A60 "Process: $P" | grep -E "Process:|Exception|Error|Caused by" | cut -c1-400 | head -8 | tr '\n' '|')
[ -n "$crash" ] && { say "FAIL the app crashed: $crash"; bad=1; }
# the site runs in Chrome's activity inside this app's own task, so look for the app's name on the task that is on screen
grep -q "^start: .*\(CustomTab\|TrustedWeb\|$P\)" shots/result.txt || { say "FAIL the site did not open in the app"; bad=1; }
[ $bad = 0 ] && say "PASS"
exit $bad
