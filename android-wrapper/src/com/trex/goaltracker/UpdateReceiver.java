package com.trex.goaltracker;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class UpdateReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) {
            UpdateManager.onDownloadComplete(context,
                intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L));
        }
    }
}
