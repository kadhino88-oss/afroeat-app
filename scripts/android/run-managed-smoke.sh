#!/usr/bin/env bash
set -eu
test "$(adb -s emulator-5554 shell getprop ro.build.version.sdk | tr -d '\r')" = 35
test "$(adb -s emulator-5554 shell getprop sys.boot_completed | tr -d '\r')" = 1
test "$(adb -s emulator-5554 shell getprop ro.kernel.qemu | tr -d '\r')" = 1
echo 'PASS: managed API35 emulator booted'
curl -fsS --max-time 25 "$EXPO_PUBLIC_API_URL/restaurants/commerce-status" > "$RUNNER_TEMP/commerce-status.json"
jq -e '.marketplaceCommerceEnabled == false' "$RUNNER_TEMP/commerce-status.json" >/dev/null
if ! python3 scripts/android/native-smoke.py "$RUNNER_TEMP/afroeat-qa/afroeat-TEST.apk"; then
  echo 'Exact APK UI smoke failed; selected emulator diagnostics:'
  adb -s emulator-5554 shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' | tail -5 || true
  adb -s emulator-5554 logcat -d -s AndroidRuntime:E | tail -40 || true
  exit 1
fi
