package com.trex.goaltracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public final class UpdateCheckService extends JobService {
    private static final int PERIODIC_JOB_ID = 5201;
    private static final int STARTUP_JOB_ID = 5202;
    private static final long CHECK_INTERVAL_MS = 6L * 60L * 60L * 1000L;
    private static final String CHANNEL_ID = "app_updates";

    public static boolean isConfigured(Context context) {
        return !readFeedUrl(context).isEmpty();
    }

    public static String getConfiguredFeedUrl(Context context) {
        return readFeedUrl(context);
    }

    public static boolean saveFeedUrl(Context context, String rawUrl) {
        String value = rawUrl == null ? "" : rawUrl.trim();
        if (value.length() > 2048) return false;
        if (!value.isEmpty()) {
            try {
                URL parsed = new URL(value);
                if (!"https".equalsIgnoreCase(parsed.getProtocol()) || parsed.getHost() == null
                    || parsed.getUserInfo() != null || (parsed.getPort() != -1 && parsed.getPort() != 443)) return false;
            } catch (Exception invalid) {
                return false;
            }
        }
        context.getSharedPreferences("update-checks", MODE_PRIVATE).edit().putString("feed-url", value).apply();
        schedule(context);
        return true;
    }

    public static void schedule(Context context) {
        JobScheduler scheduler = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (scheduler == null) return;
        if (readFeedUrl(context).isEmpty()) {
            scheduler.cancel(PERIODIC_JOB_ID);
            scheduler.cancel(STARTUP_JOB_ID);
            return;
        }
        ComponentName service = new ComponentName(context, UpdateCheckService.class);
        JobInfo periodic = new JobInfo.Builder(PERIODIC_JOB_ID, service)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true)
            .setPeriodic(CHECK_INTERVAL_MS)
            .build();
        scheduler.schedule(periodic);
        JobInfo startup = new JobInfo.Builder(STARTUP_JOB_ID, service)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(false)
            .build();
        scheduler.schedule(startup);
    }

    private static String readFeedUrl(Context context) {
        android.content.SharedPreferences prefs = context.getSharedPreferences("update-checks", MODE_PRIVATE);
        if (prefs.contains("feed-url")) return prefs.getString("feed-url", "");
        try (InputStream input = context.getAssets().open("update-feed-url.txt")) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[512];
            int count;
            while ((count = input.read(buffer)) != -1 && output.size() < 2048) output.write(buffer, 0, count);
            String value = output.toString("UTF-8").trim();
            URL parsed = new URL(value);
            return "https".equalsIgnoreCase(parsed.getProtocol()) && parsed.getUserInfo() == null ? value : "";
        } catch (Exception missingOrInvalid) {
            return "";
        }
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    checkForUpdate();
                } finally {
                    jobFinished(params, false);
                }
            }
        }, "trex-update-check").start();
        return true;
    }

    private void checkForUpdate() {
        HttpURLConnection connection = null;
        try {
            URL feed = new URL(readFeedUrl(this));
            if (!"https".equalsIgnoreCase(feed.getProtocol())) return;
            connection = (HttpURLConnection) feed.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(8000);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "TrexGoalTracker-Android/1.2.0");
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return;
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                byte[] buffer = new byte[1024];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > 16384) return;
                    output.write(buffer, 0, count);
                }
                showIfNewer(feed, new JSONObject(new String(output.toByteArray(), StandardCharsets.UTF_8)));
            }
        } catch (Exception ignored) {
            // Update checks are optional and must not interrupt normal app use.
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void showIfNewer(URL feed, JSONObject update) throws Exception {
        int latestCode = update.getInt("versionCode");
        PackageInfo installed = getPackageManager().getPackageInfo(getPackageName(), 0);
        if (latestCode <= installed.versionCode) return;
        String downloadUrl = update.getString("downloadUrl");
        URL download = new URL(downloadUrl);
        if (!"https".equalsIgnoreCase(download.getProtocol()) || download.getUserInfo() != null) return;
        String feedHost = feed.getHost().toLowerCase(java.util.Locale.ROOT);
        String downloadHost = download.getHost().toLowerCase(java.util.Locale.ROOT);
        boolean sameHost = feedHost.equals(downloadHost);
        boolean githubReleaseAsset = "raw.githubusercontent.com".equals(feedHost)
            && ("github.com".equals(downloadHost) || downloadHost.endsWith(".githubusercontent.com"));
        if (!sameHost && !githubReleaseAsset) return;

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL_ID, "App updates", NotificationManager.IMPORTANCE_DEFAULT));
        }
        android.content.SharedPreferences prefs = getSharedPreferences("update-checks", MODE_PRIVATE);
        if (prefs.getInt("notified-version", 0) >= latestCode) return;

        Intent openDownload = new Intent(Intent.ACTION_VIEW, Uri.parse(downloadUrl));
        openDownload.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pending = PendingIntent.getActivity(this, latestCode, openDownload,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);
        Notification notification = builder
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle("Trex Goal Tracker update available")
            .setContentText("Version " + update.optString("versionName", Integer.toString(latestCode)) + " is ready to download.")
            .setContentIntent(pending)
            .setAutoCancel(true)
            .build();
        manager.notify(latestCode, notification);
        prefs.edit().putInt("notified-version", latestCode).apply();
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
