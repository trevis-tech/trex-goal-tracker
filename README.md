# Trex Goal Tracker

Trex Goal Tracker is a local-first goal and daily task app built with React and Vite. Goals and tasks are saved on the device. The Android wrapper packages the web app for offline use and can notify users when an update is available.

## Run the app

Install Node.js, then run `npm install` and `npm run dev`. To create the production web build, run `npm run build`.

## Build Android APK

On the configured Windows computer with Android build tools installed, build the web app and run:

```powershell
npm.cmd run build
.\android-wrapper\build-offline.ps1 -UpdateFeedUrl 'https://raw.githubusercontent.com/trevis-tech/trex-goal-tracker/main/latest.json'
```

The APK is written to `Trex-Goal-Tracker.apk`. The signing key and its password are local secrets. Back up both and never upload them. Every later APK must use the same key and a higher version code.

## Android updates

The Android app checks `latest.json` periodically while connected to the internet. A release publishes its APK as a GitHub release asset and updates the JSON file’s `versionCode`, `versionName`, and `downloadUrl`. Users receive a notification and confirm installation through Android. Details are in [android-wrapper/UPDATE-RELEASES.md](android-wrapper/UPDATE-RELEASES.md).

The first installed APK used a temporary signing key that is no longer available. To install the replacement APK, uninstall the older app first. This deletes goals and tasks stored in that old installation.
