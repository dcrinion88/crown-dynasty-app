# The App Store shell

The game is a web page. Apple's store takes native apps, so this folder wraps the built page in a small
native iPhone app with Capacitor. Nothing here is built on a Mac at home: GitHub builds it on one of its own.

| File | What it does |
| --- | --- |
| `capacitor.config.json` | the app's identifier (`com.lanternfall.swordandsuccession`). The name under the icon, "S&S", is set in `settings.sh` |
| `prepare.mjs` | copies the built game into `www/` and packs the fonts in, so the app needs no network |
| `assets/` | the icon and the splash screen, from which every size is generated. Redrawn by `tools/make_icons.py` and `tools/make_splash.py` |
| (plugins) | installed by the workflow, held at Capacitor 8. `@capacitor/haptics`: the small vibrations on great moments. `@capacitor/filesystem`: a second copy of every save as a file in the app's Library folder, which the phone does not clear (the game's `save.js`) |
| `settings.sh` | the privacy manifest (why the app reads file dates: its own saves), the name under the icon, iPhone (upright only) and iPad (any way up), light status bar text, no export-compliance question |
| `upload.sh` | archives the app and sends it to App Store Connect (TestFlight) |
| `workflow-ios.yml` | the GitHub Actions workflow; lives at `.github/workflows/ios.yml` in the app repository |

To send a build to TestFlight: in the app repository on GitHub, Actions, "iPhone app", Run workflow, tick the box.
It needs four repository secrets from the Apple Developer account: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`
(an App Store Connect API key with the Admin role) and `APPLE_TEAM_ID`.

`www/`, `ios/` and `node_modules/` are made by the build and are not kept.
