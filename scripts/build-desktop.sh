#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
platform="${1:-macos}"
case "$platform" in
  macos|windows) ;;
  *) printf 'Usage: %s macos|windows\n' "$0" >&2; exit 2 ;;
esac
out="$PWD/desktop-out"
mkdir -p "$out"
npm run build -- --mode desktop
if [[ "$platform" == "macos" ]]; then
  test "$(uname -s)" = Darwin
  macarch="$(go env GOARCH)"
  app="$out/SmartSchedule.app"
  mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
  MACOSX_DEPLOYMENT_TARGET=13.0 CGO_ENABLED=1 go build -trimpath -tags desktop,production \
    -ldflags '-s -w' -o "$app/Contents/MacOS/SmartSchedule" .
  cp desktop.Info.plist "$app/Contents/Info.plist"
  codesign --force --sign - "$app"
  codesign --verify --strict "$app"
  ditto -c -k --sequesterRsrc --keepParent "$app" "$out/SmartSchedule-macOS-$macarch.zip"
  printf '%s\n' "$app" "$out/SmartSchedule-macOS-$macarch.zip"
else
  win="$out/windows-x64"
  mkdir -p "$win"
  CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -tags desktop,production \
    -ldflags '-H=windowsgui -s -w' -o "$win/SmartSchedule.exe" .
  cp docs/desktop.md "$win/README.md"
  (cd "$win" && zip -q "$out/SmartSchedule-Windows-x64.zip" SmartSchedule.exe README.md)
  printf '%s\n' "$out/SmartSchedule-Windows-x64.zip"
fi
