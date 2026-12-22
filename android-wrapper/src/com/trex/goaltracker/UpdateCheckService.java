package com.trex.goaltracker;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageInfo;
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
    private static final String FEED_URL = "https://raw.githubusercontent.com/trevis-tech/trex-goal-tracker/main/latest.json";

    public static void schedule(Context context) {
        JobScheduler scheduler = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (scheduler == null) return;
        ComponentName service = new ComponentName(context, UpdateCheckService.class);
        JobInfo periodic = new JobInfo.Builder(PERIODIC_JOB_ID, service)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true)
            .setPeriodic(CHECK_INTERVAL_MS)
            .build();
        scheduler.schedule(periodic);
        scheduleNow(context);
    }

    public static void scheduleNow(Context context) {
        JobScheduler scheduler = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (scheduler == null) return;
        ComponentName service = new ComponentName(context, UpdateCheckService.class);
        JobInfo check = new JobInfo.Builder(STARTUP_JOB_ID, service)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .build();
        scheduler.schedule(check);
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
            URL feed = new URL(FEED_URL);
            connection = (HttpURLConnection) feed.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(10000);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "TrexGoalTracker-Android/1.3.0");
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return;
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                byte[] buffer = new byte[1024];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > 16384) return;
                    output.write(buffer, 0, count);
                }
                handleFeed(new JSONObject(new String(output.toByteArray(), StandardCharsets.UTF_8)));
            }
        } catch (Exception ignored) {
            // Update checks are optional and must not interrupt normal app use.
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void handleFeed(JSONObject update) throws Exception {
        int latestCode = update.getInt("versionCode");
        PackageInfo installed = getPackageManager().getPackageInfo(getPackageName(), 0);
        if (latestCode <= installed.versionCode) {
            UpdateManager.clearIfInstalled(this, installed.versionCode);
            return;
        }
        UpdateManager.updateAvailable(this, latestCode,
            update.optString("versionName", Integer.toString(latestCode)),
            update.getString("downloadUrl"),
            update.optString("releaseNotes", ""));
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
