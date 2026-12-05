#!/usr/bin/env bash
# Builds an installable release APK locally (no EAS account needed).
# Requires: Node 20+, JDK 17+, Android SDK (ANDROID_HOME). Reads EXPO_PUBLIC_* from .env.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
: "${EXPO_PUBLIC_SCOUT_PROXY_URL:?Set EXPO_PUBLIC_SCOUT_PROXY_URL in .env to your deployed proxy URL}"
export NODE_ENV=production
npx expo prebuild -p android --no-install
echo "sdk.dir=${ANDROID_HOME:?Set ANDROID_HOME}" > android/local.properties
(cd android && ./gradlew assembleRelease --console=plain -PreactNativeArchitectures=arm64-v8a,x86_64)
mkdir -p dist
cp android/app/build/outputs/apk/release/app-release.apk dist/scout.apk
echo "APK ready: dist/scout.apk"
