#!/bin/bash
# Structural verification of the cross-assembled macOS .app (no runtime).
# Usage: bash scripts/verify-macos-app.sh   (OUT_DIR env optional, default release-macos-v4)
set -uo pipefail
PROJ="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${OUT_DIR:-release-macos-v4}"
A="$PROJ/$OUT_DIR/minitok.app"
rc=0

echo "=== Contents ==="
ls -la "$A/Contents/" || rc=1
echo "=== MacOS ==="
ls -la "$A/Contents/MacOS/"
file "$A/Contents/MacOS/minitok" || rc=1
echo "=== Frameworks top ==="
ls -la "$A/Contents/Frameworks/" || rc=1
echo "=== symlinks ==="
for l in "Versions/Current" "Resources"; do
  p="$A/Contents/Frameworks/Electron Framework.framework/$l"
  if [ -L "$p" ]; then
    echo "LINK $l -> $(readlink "$p")"
  else
    echo "MISS $l"; rc=1
  fi
done
for fw in "Mantle.framework" "ReactiveObjC.framework" "Squirrel.framework"; do
  [ -e "$A/Contents/Frameworks/$fw" ] && echo "OK $fw" || { echo "MISS $fw"; rc=1; }
done
echo "=== helper executables ==="
for h in "Electron Helper.app" "Electron Helper (GPU).app" "Electron Helper (Plugin).app" "Electron Helper (Renderer).app"; do
  bin="$A/Contents/Frameworks/$h/Contents/MacOS"
  if [ -d "$bin" ]; then
    for exe in "$bin"/*; do
      [ -f "$exe" ] || continue
      file "$exe" | grep -q "Mach-O 64-bit x86_64" || { echo "NOT Mach-O: $exe"; rc=1; }
      echo "OK Mach-O: $(basename "$exe")"
    done
  else
    echo "MISS dir: $h"; rc=1
  fi
done
echo "=== Info.plist ==="
python3 - "$A/Contents/Info.plist" <<'PY' || rc=1
import plistlib, sys
with open(sys.argv[1], 'rb') as f:
    p = plistlib.load(f)
for k in ("CFBundleIdentifier","CFBundleName","CFBundleExecutable","CFBundleVersion","CFBundleShortVersionString","LSMinimumSystemVersion","CFBundlePackageType","NSHighResolutionCapable"):
    print(f"  {k} = {p.get(k)}")
assert p.get("CFBundleIdentifier") == "com.minitok.desktop"
assert p.get("CFBundleExecutable") == "minitok"
assert p.get("CFBundleVersion") == "0.2.0"
PY
echo "=== pty natives (darwin Mach-O) ==="
for p in \
  "$A/Contents/Resources/app.asar.unpacked/node_modules/node-pty/build/Release/pty.node" \
  "$A/Contents/Resources/app.asar.unpacked/node_modules/node-pty/prebuilds/darwin-x64/pty.node"; do
  file "$p" | grep -q "Mach-O 64-bit x86_64" && echo "OK $(basename "$(dirname "$p")")/pty.node" || { echo "NOT Mach-O: $p"; rc=1; }
done
ls "$A/Contents/Resources/app.asar.unpacked/node_modules/node-pty/build/Release/spawn-helper" >/dev/null 2>&1 && echo "OK spawn-helper" || { echo "MISS spawn-helper"; rc=1; }
echo "=== extra resources ==="
[ -f "$A/Contents/Resources/app-icon.ico" ] && echo "OK app-icon.ico" || { echo "MISS app-icon.ico"; rc=1; }
icons=$(ls "$A/Contents/Resources/application-icons/" 2>/dev/null | wc -l)
echo "application-icons count=$icons (expect 8)"
[ "$icons" -eq 8 ] || rc=1
echo "=== packaged asar brand ==="
NODE_BIN=/usr/bin/node
command -v "$NODE_BIN" >/dev/null || NODE_BIN=node
(cd "$PROJ" && "$NODE_BIN" scripts/verify-asar-brand.mjs "$A/Contents/Resources/app.asar") || rc=1

if [ "$rc" -eq 0 ]; then
  echo "MACOS_STRUCT_VERIFY=PASS"
else
  echo "MACOS_STRUCT_VERIFY=FAIL"
fi
exit $rc
