#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
dir=Assets/Plugins/macOS/AcreInterface.bundle/Contents
mkdir -p "$dir/MacOS"
clang -arch arm64 -arch x86_64 -mmacosx-version-min=12.0 -bundle -fobjc-arc -fblocks -O2 \
  -framework Cocoa -framework WebKit Mac/Interface.m -o "$dir/MacOS/AcreInterface"
cat > "$dir/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>AcreInterface</string>
<key>CFBundleIdentifier</key><string>com.benjdd.axeandacre.interface</string>
<key>CFBundlePackageType</key><string>BNDL</string>
<key>CFBundleVersion</key><string>1</string>
</dict></plist>
PLIST
codesign --force -s - "$dir/.."
