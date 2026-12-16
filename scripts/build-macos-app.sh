#!/bin/bash
# Build a structural macOS .app bundle on Windows via WSL.
# This produces a valid bundle structure but cannot runtime-verify without macOS.
# Run: wsl.exe -d Ubuntu -u root -- bash <this-file>
set -euo pipefail

PROJ="$(cd "$(dirname "$0")/.." && pwd)"
ELECTRON_ZIP="${ELECTRON_ZIP:-/mnt/c/Users/J1/AppData/Local/Temp/electron-v43.9.2-darwin-x64.zip}"
OUT_DIR="${OUT_DIR:-release-macos}"
APP_NAME="minitok"
BUNDLE_ID="com.minitok.desktop"
MIN_MACOS="11.0"

test -f "$ELECTRON_ZIP" || { echo "[mac-build] missing $ELECTRON_ZIP"; exit 2; }

rm -rf "$PROJ/$OUT_DIR"
mkdir -p "$PROJ/$OUT_DIR"
cd "$PROJ/$OUT_DIR"

echo "[mac-build] extracting electron dist (excluding default_app.asar — host Qoder locks .asar)"
unzip -q "$ELECTRON_ZIP" -x '*default_app.asar'
test -d "Electron.app" || { echo "[mac-build] Electron.app not found after extract"; exit 3; }

echo "[mac-build] copying to $APP_NAME.app (mv fails on drvfs with symlinks)"
cp -a "Electron.app" "$APP_NAME.app"
rm -rf "Electron.app"

echo "[mac-build] renaming executable"
mv "$APP_NAME.app/Contents/MacOS/Electron" "$APP_NAME.app/Contents/MacOS/$APP_NAME"

echo "[mac-build] writing Info.plist"
cat > "$APP_NAME.app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleIdentifier</key>
    <string>$BUNDLE_ID</string>
    <key>CFBundleName</key>
    <string>$APP_NAME</string>
    <key>CFBundleExecutable</key>
    <string>$APP_NAME</string>
    <key>CFBundleVersion</key>
    <string>0.2.0</string>
    <key>CFBundleShortVersionString</key>
    <string>0.2.0</string>
    <key>LSMinimumSystemVersion</key>
    <string>$MIN_MACOS</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
PLIST

echo "[mac-build] copying app.asar from linux build"
LINUX_UNPACKED="$PROJ/release-linux-v3/linux-unpacked"
test -d "$LINUX_UNPACKED/resources" || { echo "[mac-build] missing $LINUX_UNPACKED/resources"; exit 4; }
mkdir -p "$APP_NAME.app/Contents/Resources"
cp -r "$LINUX_UNPACKED/resources/app.asar" "$APP_NAME.app/Contents/Resources/"
cp -r "$LINUX_UNPACKED/resources/app.asar.unpacked" "$APP_NAME.app/Contents/Resources/" 2>/dev/null || true
cp -r "$LINUX_UNPACKED/resources/application-icons" "$APP_NAME.app/Contents/Resources/" 2>/dev/null || true
cp -f "$LINUX_UNPACKED/resources/app-icon.ico" "$APP_NAME.app/Contents/Resources/" 2>/dev/null || true

echo "[mac-build] injecting darwin node-pty prebuilds"
PTY_PRE="$PROJ/scripts/native/darwin-x64"
test -f "$PTY_PRE/pty.node" || { echo "[mac-build] missing $PTY_PRE/pty.node"; exit 8; }
PTY_U="$APP_NAME.app/Contents/Resources/app.asar.unpacked/node_modules/node-pty"
mkdir -p "$PTY_U/build/Release" "$PTY_U/prebuilds/darwin-x64"
cp "$PTY_PRE/pty.node" "$PTY_U/build/Release/pty.node"
cp "$PTY_PRE/pty.node" "$PTY_U/prebuilds/darwin-x64/pty.node"
test -f "$PTY_PRE/spawn-helper" && cp "$PTY_PRE/spawn-helper" "$PTY_U/build/Release/spawn-helper" && chmod 755 "$PTY_U/build/Release/spawn-helper"
test -f "$PTY_PRE/spawn-helper" && cp "$PTY_PRE/spawn-helper" "$PTY_U/prebuilds/darwin-x64/spawn-helper" && chmod 755 "$PTY_U/prebuilds/darwin-x64/spawn-helper"
chmod 755 "$PTY_U/build/Release/pty.node" "$PTY_U/prebuilds/darwin-x64/pty.node"

echo "[mac-build] verifying structure"
test -x "$APP_NAME.app/Contents/MacOS/$APP_NAME" || { echo "[mac-build] executable not executable"; exit 5; }
file "$APP_NAME.app/Contents/MacOS/$APP_NAME" | grep -q "Mach-O" || { echo "[mac-build] not Mach-O binary"; exit 6; }
python3 -c "import xml.dom.minidom,sys; xml.dom.minidom.parse(sys.argv[1])" "$APP_NAME.app/Contents/Info.plist" || { echo "[mac-build] Info.plist invalid XML"; exit 7; }

echo "[mac-build] OK -> $PROJ/$OUT_DIR/$APP_NAME.app"
ls -lh "$APP_NAME.app/Contents/MacOS/$APP_NAME"
du -sh "$APP_NAME.app"