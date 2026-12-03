#!/bin/bash
# Settings the generated Xcode project needs for this game. Run from native/ after "npx cap add ios".
set -euo pipefail
PL=ios/App/App/Info.plist
pb() { /usr/libexec/PlistBuddy -c "$1" "$PL"; }
put() { pb "Set :$1 $3" 2>/dev/null || pb "Add :$1 $2 $3"; }
# iPhone and iPad. The iPhone is held upright only; the iPad may be turned any way (sideways, the panels sit beside the map).
# To go back to an iPhone-only app (allowed only until the first App Store release), restore the two lines marked "iPhone only".
pb "Delete :UISupportedInterfaceOrientations" 2>/dev/null || true
pb "Add :UISupportedInterfaceOrientations array"
pb "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationPortrait"
pb "Delete :UISupportedInterfaceOrientations~ipad" 2>/dev/null || true
pb "Add :UISupportedInterfaceOrientations~ipad array"
i=0; for o in UIInterfaceOrientationPortrait UIInterfaceOrientationPortraitUpsideDown UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight; do pb "Add :UISupportedInterfaceOrientations~ipad:$i string $o"; i=$((i+1)); done
# iPhone only: pb "Delete :UISupportedInterfaceOrientations~ipad"   (and remove the four lines above)
# iPhone only: sed -i '' -E 's/TARGETED_DEVICE_FAMILY = "?1,2"?;/TARGETED_DEVICE_FAMILY = 1;/g' ios/App/App.xcodeproj/project.pbxproj
sed -i '' -E 's/TARGETED_DEVICE_FAMILY = "?1"?;/TARGETED_DEVICE_FAMILY = "1,2";/g' ios/App/App.xcodeproj/project.pbxproj
# the name under the icon: the initials of the store name, "Sword & Succession", which is too long to show whole.
# Set here and not as appName in capacitor.config.json, so that the "&" is written into the file correctly.
put CFBundleDisplayName string 'S&S'
[ "$(pb "Print :CFBundleDisplayName")" = 'S&S' ] || { echo "::error::the name under the icon was not set"; exit 1; }
# the game is dark: the clock and battery at the top are drawn light
put UIUserInterfaceStyle string Dark
put UIRequiresFullScreen bool true
# no encryption of its own, so Apple does not ask at every upload
put ITSAppUsesNonExemptEncryption bool false
echo "settings applied:"; /usr/libexec/PlistBuddy -c "Print" "$PL" | grep -E "UIUserInterfaceStyle|ITSApp|CFBundleDisplayName|Portrait" || true
echo "device families:"; grep -E "TARGETED_DEVICE_FAMILY" ios/App/App.xcodeproj/project.pbxproj | sort | uniq -c
grep -q 'TARGETED_DEVICE_FAMILY = "1,2";' ios/App/App.xcodeproj/project.pbxproj || { echo "::error::the project is not set for both iPhone and iPad"; exit 1; }
