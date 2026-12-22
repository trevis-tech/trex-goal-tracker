package com.trex.goaltracker;

import android.app.DownloadManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import org.json.JSONObject;

public final class UpdateManager {
    private static final String PREFS = "update-checks";
    private static final String CHANNEL_ID = "app_updates";
    private static final int NOTIFICATION_ID = 5203;

    private UpdateManager() {}

    public static void updateAvailable(Context context, int versionCode, String versionName, String downloadUrl, String releaseNotes) {
        if (versionCode <= 0 || !isSafeReleaseUrl(downloadUrl)) return;
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        int currentCode = prefs.getInt("available-version", 0);
        long oldId = prefs.getLong("download-id", -1L);
        String oldStatus = getDownloadState(context, oldId);
        if (versionCode == currentCode && ("downloading".equals(oldStatus) || "ready".equals(oldStatus))) return;
        if (oldId > 0 && versionCode != currentCode) {
            DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
            if (manager != null) manager.remove(oldId);
        }
        prefs.edit().putBoolean("available", true)
            .putInt("available-version", versionCode)
            .putString("available-name", versionName == null ? Integer.toString(versionCode) : versionName)
            .putString("download-url", downloadUrl)
            .putString("release-notes", releaseNotes == null ? "" : releaseNotes)
            .putString("download-state", "queued")
            .putLong("download-id", -1L)
            .apply();
        startDownload(context);
        if (prefs.getInt("notified-version", 0) < versionCode) {
            notifyApp(context, versionName, "A new release is downloading in the background.");
            prefs.edit().putInt("notified-version", versionCode).apply();
        }
    }

    public static String getStatusJson(Context context) {
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject result = new JSONObject();
        try {
            boolean available = prefs.getBoolean("available", false);
            result.put("available", available);
            if (available) {
                long id = prefs.getLong("download-id", -1L);
                String state = getDownloadState(context, id);
                result.put("versionCode", prefs.getInt("available-version", 0));
                result.put("versionName", prefs.getString("available-name", ""));
                result.put("releaseNotes", prefs.getString("release-notes", ""));
                result.put("status", state);
            }
        } catch (Exception ignored) {}
        return result.toString();
    }

    public static boolean retryDownload(Context context) {
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("available", false)) return false;
        String state = getDownloadState(context, prefs.getLong("download-id", -1L));
        if ("downloading".equals(state) || "ready".equals(state)) return false;
        return startDownload(context);
    }

    public static void clearIfInstalled(Context context, int installedVersionCode) {
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        int availableCode = prefs.getInt("available-version", 0);
        if (availableCode > 0 && availableCode <= installedVersionCode) {
            long id = prefs.getLong("download-id", -1L);
            DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
            if (manager != null && id > 0) manager.remove(id);
            prefs.edit().clear().apply();
        }
    }

    private static boolean startDownload(Context context) {
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String url = prefs.getString("download-url", "");
        if (!isSafeReleaseUrl(url)) return false;
        DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) {
            prefs.edit().putString("download-state", "failed").apply();
            return false;
        }
        try {
            String name = prefs.getString("available-name", "update").replaceAll("[^A-Za-z0-9._-]", "_");
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle("Trex Goal Tracker " + name);
            request.setDescription("Downloading the app update");
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            request.setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, "Trex-Goal-Tracker-" + name + ".apk");
            long id = manager.enqueue(request);
            prefs.edit().putLong("download-id", id).putString("download-state", "downloading").apply();
            return true;
        } catch (Exception failure) {
            prefs.edit().putString("download-state", "failed").apply();
            return false;
        }
    }

    public static void onDownloadComplete(Context context, long id) {
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("available", false) || id != prefs.getLong("download-id", -1L)) return;
        String state = getDownloadState(context, id);
        prefs.edit().putString("download-state", state).apply();
        if ("ready".equals(state)) {
            notifyApp(context, prefs.getString("available-name", ""), "The update is downloaded. Open Trex and tap Update in Settings.");
        }
    }

    public static String installDownloadedUpdate(Activity activity) {
        android.content.SharedPreferences prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("available", false)) return "not-ready";
        long id = prefs.getLong("download-id", -1L);
        if (!"ready".equals(getDownloadState(activity, id))) return "not-ready";
        DownloadManager manager = (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
        Uri apkUri = manager == null ? null : manager.getUriForDownloadedFile(id);
        if (apkUri == null) return "not-ready";

        if (Build.VERSION.SDK_INT >= 26 && !activity.getPackageManager().canRequestPackageInstalls()) {
            Intent settingsIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + activity.getPackageName()));
            activity.startActivity(settingsIntent);
            return "permission";
        }

        Intent install = new Intent(Intent.ACTION_INSTALL_PACKAGE);
        install.setDataAndType(apkUri, "application/vnd.android.package-archive");
        install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            activity.startActivity(install);
            return "opened";
        } catch (Exception failure) {
            return "failed";
        }
    }

    private static String getDownloadState(Context context, long id) {
        if (id <= 0) return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("download-state", "queued");
        DownloadManager manager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) return "failed";
        android.database.Cursor cursor = null;
        try {
            cursor = manager.query(new DownloadManager.Query().setFilterById(id));
            if (cursor == null || !cursor.moveToFirst()) return "failed";
            int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (status == DownloadManager.STATUS_SUCCESSFUL) return "ready";
            if (status == DownloadManager.STATUS_PENDING || status == DownloadManager.STATUS_RUNNING || status == DownloadManager.STATUS_PAUSED) return "downloading";
            return "failed";
        } catch (Exception ignored) {
            return "failed";
        } finally {
            if (cursor != null) cursor.close();
        }
    }

    private static boolean isSafeReleaseUrl(String url) {
        try {
            Uri uri = Uri.parse(url);
            String host = uri.getHost();
            String path = uri.getPath();
            return "https".equalsIgnoreCase(uri.getScheme())
                && "github.com".equalsIgnoreCase(host)
                && uri.getUserInfo() == null
                && path != null
                && path.startsWith("/trevis-tech/trex-goal-tracker/releases/download/");
        } catch (Exception invalid) {
            return false;
        }
    }

    private static void notifyApp(Context context, String versionName, String body) {
        if (!ReminderScheduler.hasNotificationPermission(context)) return;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL_ID, "App updates", NotificationManager.IMPORTANCE_DEFAULT));
        }
        Intent openApp = new Intent(context, MainActivity.class);
        openApp.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(context, NOTIFICATION_ID, openApp,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL_ID)
            : new Notification.Builder(context);
        manager.notify(NOTIFICATION_ID, builder.setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle("Trex Goal Tracker " + (versionName == null ? "update" : versionName))
            .setContentText(body)
            .setContentIntent(pending)
            .setAutoCancel(true)
            .build());
    }
}
