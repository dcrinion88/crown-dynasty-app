#!/bin/bash
# Settings the generated Xcode project needs for this game. Run from native/ after "npx cap add ios".
set -euo pipefail
PL=ios/App/App/Info.plist
pb() { /usr/libexec/PlistBuddy -c "$1" "$PL"; }
put() { pb "Set :$1 $3" 2>/dev/null || pb "Add :$1 $2 $3"; }
# portrait only, on the iPhone only
pb "Delete :UISupportedInterfaceOrientations" 2>/dev/null || true
pb "Add :UISupportedInterfaceOrientations array"
pb "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationPortrait"
pb "Delete :UISupportedInterfaceOrientations~ipad" 2>/dev/null || true
sed -i '' -E 's/TARGETED_DEVICE_FAMILY = "?1,2"?;/TARGETED_DEVICE_FAMILY = 1;/g' ios/App/App.xcodeproj/project.pbxproj
# the game is dark: the clock and battery at the top are drawn light
put UIUserInterfaceStyle string Dark
put UIRequiresFullScreen bool true
# no encryption of its own, so Apple does not ask at every upload
put ITSAppUsesNonExemptEncryption bool false
echo "settings applied:"; /usr/libexec/PlistBuddy -c "Print" "$PL" | grep -E "UIUserInterfaceStyle|ITSApp|CFBundleDisplayName|Portrait" || true
grep -c "TARGETED_DEVICE_FAMILY = 1;" ios/App/App.xcodeproj/project.pbxproj
