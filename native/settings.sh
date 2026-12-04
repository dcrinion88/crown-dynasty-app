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
# The picture of a house's story can be saved to the player's photos, from the share sheet or by pressing and holding it.
# iOS closes an app at once if it adds to the photo library without having said why, so the reason is given here. It is the
# only permission the app can ever ask for, and it is asked only at that moment.
plutil -replace NSPhotoLibraryAddUsageDescription -string "Saves the picture of the story of your house to your photos, when you choose to." "$PL"
[ -n "$(pb "Print :NSPhotoLibraryAddUsageDescription")" ] || { echo "::error::the reason for saving to the photo library was not set"; exit 1; }
# The privacy manifest. The Filesystem plug-in (the second copy of every save) reads the dates of files, and Capacitor itself
# keeps a setting or two in the app's defaults; Apple asks every app to give its reason for both. Nothing is collected or tracked.
cat > ios/App/App/PrivacyInfo.xcprivacy <<'XML'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>NSPrivacyTracking</key>
	<false/>
	<key>NSPrivacyTrackingDomains</key>
	<array/>
	<key>NSPrivacyCollectedDataTypes</key>
	<array/>
	<key>NSPrivacyAccessedAPITypes</key>
	<array>
		<dict>
			<key>NSPrivacyAccessedAPIType</key>
			<string>NSPrivacyAccessedAPICategoryFileTimestamp</string>
			<key>NSPrivacyAccessedAPITypeReasons</key>
			<array>
				<string>C617.1</string>
			</array>
		</dict>
		<dict>
			<key>NSPrivacyAccessedAPIType</key>
			<string>NSPrivacyAccessedAPICategoryUserDefaults</string>
			<key>NSPrivacyAccessedAPITypeReasons</key>
			<array>
				<string>CA92.1</string>
			</array>
		</dict>
	</array>
</dict>
</plist>
XML
plutil -lint ios/App/App/PrivacyInfo.xcprivacy
# put the file into the app: a project that gathers its folder by itself needs nothing more; an older kind of project must be told
if grep -q "PBXFileSystemSynchronizedRootGroup" ios/App/App.xcodeproj/project.pbxproj; then echo "privacy manifest: the project gathers its own folder"; else
  ruby -rxcodeproj -e 1 2>/dev/null || sudo gem install xcodeproj --no-document
  ruby -rxcodeproj -e '
    p = Xcodeproj::Project.open("ios/App/App.xcodeproj"); t = p.targets.find { |x| x.name == "App" } or abort("no App target")
    g = p.main_group["App"] or abort("no App group")
    unless t.resources_build_phase.files_references.any? { |f| f && f.path == "PrivacyInfo.xcprivacy" }
      f = g.files.find { |x| x.path == "PrivacyInfo.xcprivacy" } || g.new_file("PrivacyInfo.xcprivacy"); t.add_resources([f])
    end
    p.save; puts "privacy manifest: added to the project"'
  grep -q "PrivacyInfo.xcprivacy in Resources" ios/App/App.xcodeproj/project.pbxproj || { echo "::error::the privacy manifest was not added to the project"; exit 1; }
fi
echo "settings applied:"; /usr/libexec/PlistBuddy -c "Print" "$PL" | grep -E "UIUserInterfaceStyle|ITSApp|CFBundleDisplayName|Portrait" || true
echo "device families:"; grep -E "TARGETED_DEVICE_FAMILY" ios/App/App.xcodeproj/project.pbxproj | sort | uniq -c
grep -q 'TARGETED_DEVICE_FAMILY = "1,2";' ios/App/App.xcodeproj/project.pbxproj || { echo "::error::the project is not set for both iPhone and iPad"; exit 1; }
