# Trex Goal Tracker Android updates

The Android app checks the public `latest.json` feed about every six hours and when the app opens. Android may defer background checks to save battery. The feed address is built into the app and is not editable in Settings.

When a newer `versionCode` appears, Trex downloads the release APK in the background and shows an update notice. Settings shows an **Update** button after the download completes. Tapping it opens Android’s installer; the user must confirm installation there. Android does not let an ordinary app silently replace itself. The first install may also ask the user to allow installs from Trex Goal Tracker.

For each release, attach `Trex-Goal-Tracker-vX.Y.Z.apk` to a GitHub Release, then update `latest.json` with that asset’s URL and a higher `versionCode`. The current feed is `https://raw.githubusercontent.com/trevis-tech/trex-goal-tracker/main/latest.json`.

## Task and goal reminders

When reminders are enabled in Settings, the app schedules a local Android reminder for 9:00 a.m. on days with unfinished items due or overdue. Android can delay alarms due to battery controls. On Android 13 and newer, notification permission must be allowed. Force-stopping the app in Android settings stops background work until the app is opened again.

## Build and signing key

Run `npm.cmd run build`, then `android-wrapper/build-offline.ps1`. The APK is written to `Trex-Goal-Tracker.apk`. Every release must use the same password-protected `android-wrapper/trex-goal-tracker-release.keystore` and a higher version code. Back up the key and its password separately; never publish either.
