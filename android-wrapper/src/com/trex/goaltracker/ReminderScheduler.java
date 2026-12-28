package com.trex.goaltracker;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public final class ReminderScheduler {
    private static final String PREFS = "task-reminders";
    private static final String CHANNEL_ID = "task_goal_alarms";
    private static final int ALARM_ID = 4101;
    private static final int NOTIFICATION_ID = 4102;

    private ReminderScheduler() {}

    public static boolean hasNotificationPermission(Context context) {
        if (Build.VERSION.SDK_INT >= 33
            && context.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) return false;
        if (Build.VERSION.SDK_INT >= 24) {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            return manager != null && manager.areNotificationsEnabled();
        }
        return true;
    }

    public static void syncFromJson(Context context, String payload) {
        if (payload == null || payload.length() > 65536) return;
        try {
            JSONObject data = new JSONObject(payload);
            JSONArray source = data.optJSONArray("items");
            JSONArray safeItems = new JSONArray();
            if (source != null) {
                for (int index = 0; index < source.length() && index < 200; index++) {
                    JSONObject item = source.optJSONObject(index);
                    if (item == null) continue;
                    String name = item.optString("name", "").trim();
                    String deadline = item.optString("deadline", "");
                    String type = item.optString("type", "Task");
                    if (name.isEmpty() || name.length() > 160 || (!deadline.isEmpty() && !deadline.matches("\\d{4}-\\d{2}-\\d{2}"))) continue;
                    JSONObject safe = new JSONObject();
                    safe.put("id", item.optString("id", Integer.toString(index)));
                    safe.put("name", name);
                    safe.put("type", "Goal".equals(type) ? "Goal" : "Task");
                    safe.put("deadline", deadline);
                    safeItems.put(safe);
                }
            }
            String time = data.optString("time", "09:00");
            if (!time.matches("([01]\\d|2[0-3]):[0-5]\\d")) time = "09:00";
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putBoolean("enabled", data.optBoolean("enabled", false))
                .putString("time", time)
                .putString("items", safeItems.toString())
                .apply();
            schedule(context);
        } catch (Exception ignored) {
            // Invalid local reminder data must not affect normal app use.
        }
    }

    public static void schedule(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        PendingIntent operation = alarmIntent(context);
        if (!hasNotificationPermission(context) || !hasItems(context)) {
            alarms.cancel(operation);
            return;
        }

        long triggerAt = nextTrigger(context);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, operation);
    }

    public static void onAlarm(Context context) {
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!prefs.getBoolean("enabled", false) || !hasNotificationPermission(context)) return;

        String today = todayKey();
        List<JSONObject> dueItems = dueItems(context, today);
        if (!dueItems.isEmpty() && !today.equals(prefs.getString("last-notified-day", ""))) {
            showReminder(context, dueItems);
            prefs.edit().putString("last-notified-day", today).apply();
        }
        schedule(context);
    }

    private static long nextTrigger(Context context) {
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Calendar now = Calendar.getInstance();
        String time = prefs.getString("time", "09:00");
        if (!time.matches("([01]\\d|2[0-3]):[0-5]\\d")) time = "09:00";
        String[] parts = time.split(":");
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, Integer.parseInt(parts[0]));
        next.set(Calendar.MINUTE, Integer.parseInt(parts[1]));
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= now.getTimeInMillis()) next.add(Calendar.DAY_OF_YEAR, 1);
        return next.getTimeInMillis();
    }

    private static boolean hasItems(Context context) {
        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return prefs.getBoolean("enabled", false) && !readItems(context).isEmpty();
    }

    private static List<JSONObject> dueItems(Context context, String today) {
        List<JSONObject> due = new ArrayList<JSONObject>();
        for (JSONObject item : readItems(context)) {
            String deadline = item.optString("deadline", "");
            if (deadline.isEmpty() || deadline.compareTo(today) <= 0) due.add(item);
        }
        return due;
    }

    private static List<JSONObject> readItems(Context context) {
        List<JSONObject> result = new ArrayList<JSONObject>();
        try {
            String raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("items", "[]");
            JSONArray items = new JSONArray(raw);
            for (int index = 0; index < items.length(); index++) {
                JSONObject item = items.optJSONObject(index);
                if (item != null) result.add(item);
            }
        } catch (Exception ignored) {}
        return result;
    }

    private static void showReminder(Context context, List<JSONObject> items) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Task and goal alarms", NotificationManager.IMPORTANCE_HIGH);
            AudioAttributes audio = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
            channel.setSound(sound, audio);
            manager.createNotificationChannel(channel);
        }
        StringBuilder names = new StringBuilder();
        int shown = Math.min(3, items.size());
        for (int index = 0; index < shown; index++) {
            if (index > 0) names.append(", ");
            names.append(items.get(index).optString("name", "Due item"));
        }
        if (items.size() > shown) names.append(" and ").append(items.size() - shown).append(" more");
        String body = items.size() + " due or overdue: " + names;
        Intent openApp = new Intent(context, MainActivity.class);
        openApp.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(context, NOTIFICATION_ID, openApp,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL_ID)
            : new Notification.Builder(context);
        if (Build.VERSION.SDK_INT < 26) builder.setSound(sound);
        Notification notification = builder.setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Trex Goal Tracker reminder")
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setContentIntent(pending)
            .setAutoCancel(true)
            .build();
        manager.notify(NOTIFICATION_ID, notification);
    }

    private static PendingIntent alarmIntent(Context context) {
        Intent intent = new Intent(context, ReminderReceiver.class);
        return PendingIntent.getBroadcast(context, ALARM_ID, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String todayKey() {
        Calendar now = Calendar.getInstance();
        return String.format(Locale.US, "%04d-%02d-%02d", now.get(Calendar.YEAR),
            now.get(Calendar.MONTH) + 1, now.get(Calendar.DAY_OF_MONTH));
    }
}
