#!/usr/bin/env bash
set -euo pipefail
: "${AAB:?exact EAS AAB file required}" "${AAB_SHA256:?independently verified SHA256 required}" "${EXPECTED_CERT_SHA256:?trusted EAS upload certificate digest required}" "${BUNDLETOOL:?official pinned bundletool jar path required}" "${OUT:?isolated output directory required}"
[[ "$AAB_SHA256" =~ ^[0-9a-f]{64}$ ]] && [[ "$EXPECTED_CERT_SHA256" =~ ^[0-9a-f]{64}$ ]]
mkdir -p "$OUT"
printf '%s  %s\n' "$AAB_SHA256" "$AAB" | sha256sum -c -
java scripts/android/VerifyAab.java "$AAB" "$EXPECTED_CERT_SHA256"
java -jar "$BUNDLETOOL" validate --bundle="$AAB"
java -jar "$BUNDLETOOL" dump manifest --bundle="$AAB" --module=base > "$OUT/manifest.xml"
java -jar "$BUNDLETOOL" dump config --bundle="$AAB" > "$OUT/bundleconfig.txt"
grep -Eq 'PAGE_ALIGNMENT_16K' "$OUT/bundleconfig.txt"
python3 scripts/android/check_native_aab.py "$AAB" "$OUT/manifest.xml"
# Ephemeral debug key ONLY for derived test APK, never release signing.
keytool -genkeypair -alias afroeat-qa -keystore "$OUT/qa-only.jks" -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 1 -dname 'CN=AfroEat isolated QA' >/dev/null 2>&1
java -jar "$BUNDLETOOL" build-apks --bundle="$AAB" --output="$OUT/derived.apks" --mode=universal --ks="$OUT/qa-only.jks" --ks-pass=pass:android --ks-key-alias=afroeat-qa --key-pass=pass:android
unzip -p "$OUT/derived.apks" universal.apk > "$OUT/afroeat-derived-TEST.apk"
test -s "$OUT/afroeat-derived-TEST.apk"
zipalign="$(find "$ANDROID_HOME/build-tools" -name zipalign -type f | sort -V | tail -1)"
apksigner="$(find "$ANDROID_HOME/build-tools" -name apksigner -type f | sort -V | tail -1)"
"$zipalign" -c -P 16 4 "$OUT/afroeat-derived-TEST.apk"
"$apksigner" verify --print-certs "$OUT/afroeat-derived-TEST.apk" | grep -F 'CN=AfroEat isolated QA'
printf '%s  %s\n' "$AAB_SHA256" "$AAB" | sha256sum -c -
sha256sum "$OUT/afroeat-derived-TEST.apk"
echo 'PASS: AAB unchanged, universal APK derived without recompilation or release credentials'
