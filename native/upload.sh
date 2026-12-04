#!/bin/bash
# Archive the app and send it to App Store Connect (TestFlight). Run from native/ on a Mac build machine.
# Needs four values from the Apple Developer account, kept as repository secrets:
#   ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (an App Store Connect API key with the Admin role) and APPLE_TEAM_ID.
set -euo pipefail
: "${ASC_KEY_ID:?missing}" "${ASC_ISSUER_ID:?missing}" "${ASC_KEY_P8:?missing}" "${APPLE_TEAM_ID:?missing}"
# the screen tour (tour.js) is a test aid for the simulator: a page that holds it must never go to Apple
for f in www/index.html ios/App/App/public/index.html; do if [ -f "$f" ] && grep -q "SCREEN-TOUR" "$f"; then echo "::error::$f holds the screen tour; build again without the tour box ticked"; exit 1; fi; done
TMP="${RUNNER_TEMP:-/tmp}"; KEY="$TMP/AuthKey_${ASC_KEY_ID}.p8"; printf '%s\n' "$ASC_KEY_P8" > "$KEY"
if [ -d ios/App/App.xcworkspace ]; then P=(-workspace ios/App/App.xcworkspace); else P=(-project ios/App/App.xcodeproj); fi
AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$KEY" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
VERSION="${APP_VERSION:-1.0.0}"; BUILD="${GITHUB_RUN_NUMBER:-1}"
echo "archiving $VERSION ($BUILD)"
# the archive is made unsigned; Apple's own signing service signs it at export, so no certificate is kept here
xcodebuild "${P[@]}" -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath "$TMP/App.xcarchive" archive \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" DEVELOPMENT_TEAM="$APPLE_TEAM_ID" MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$BUILD" | tail -30
cat > "$TMP/export.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>signingStyle</key><string>automatic</string>
  <key>teamID</key><string>$APPLE_TEAM_ID</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$TMP/App.xcarchive" -exportOptionsPlist "$TMP/export.plist" -exportPath "$TMP/out" "${AUTH[@]}" | tail -40
rm -f "$KEY"; echo "sent to App Store Connect: version $VERSION build $BUILD"
