# Trex Goal Tracker update releases

The Android app checks for a newer version about every six hours while Android has network access. Android may defer checks to save battery. Set the HTTPS feed URL in Settings → App Updates, or preconfigure it at build time. Leaving the field blank disables update checks.

This app uses the public repository at `https://github.com/trevis-tech/trex-goal-tracker`. Put the current update metadata in `latest.json` on the default branch and attach each APK to a GitHub Release. Example:

```json
{
  "versionCode": 3,
  "versionName": "1.2.0",
  "downloadUrl": "https://github.com/trevis-tech/trex-goal-tracker/releases/download/v1.2.0/Trex-Goal-Tracker-v1.2.0.apk",
  "releaseNotes": "Adds Light, Dark, and Use phone setting appearance options."
}
```

The feed URL is `https://raw.githubusercontent.com/trevis-tech/trex-goal-tracker/main/latest.json`. Increase `versionCode` for each release. The app posts one notification per higher version; tapping it opens the APK download in Android, where the user confirms installation. Android 13 and newer require notification permission. The download host must match the feed host, or the feed must use `raw.githubusercontent.com` and the download URL must be a GitHub release asset.

Build with `android-wrapper/build-offline.ps1 -UpdateFeedUrl 'https://raw.githubusercontent.com/trevis-tech/trex-goal-tracker/main/latest.json'`. The update URL can also be set later in the Android app’s Settings screen.

## Signing key

The installed first APK was signed with a temporary key that no longer exists. Android cannot update that installation with a different signing key. Replace the old app by uninstalling it before installing this version; uninstalling deletes its local goals and tasks. The build script keeps one password-protected key at `android-wrapper/trex-goal-tracker-release.keystore` and reuses it for future releases. Keep the key backed up and private; never publish it with an APK. Losing it means Android cannot install future releases over this version.
