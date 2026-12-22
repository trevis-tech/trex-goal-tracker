package com.trex.goaltracker;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.FileNotFoundException;
import java.io.InputStream;
import java.util.Collections;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

public final class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final int NOTIFICATION_PERMISSION_REQUEST = 5301;
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(false);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 26) settings.setSafeBrowsingEnabled(true);
        webView.addJavascriptInterface(new TrexNativeBridge(), "TrexNative");
        webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocalApp(request.getUrl());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!isLocalApp(uri) || !"GET".equalsIgnoreCase(request.getMethod())) {
                    return response("text/plain", 403, "Forbidden");
                }
                String path = uri.getPath();
                if (path == null || path.isEmpty() || "/".equals(path)) path = "/index.html";
                if (path.contains("..") || path.contains("\\")) return response("text/plain", 403, "Forbidden");
                try {
                    InputStream input = getAssets().open("www" + path);
                    return new WebResourceResponse(mimeType(path), "UTF-8", 200, "OK",
                        Collections.singletonMap("Cache-Control", "no-store"), input);
                } catch (FileNotFoundException missing) {
                    return response("text/plain", 404, "Not found");
                } catch (Exception failure) {
                    return response("text/plain", 500, "Unable to load bundled app");
                }
            }
        });
        UpdateCheckService.schedule(this);
        setContentView(webView, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView.loadUrl("https://" + APP_HOST + "/");
    }

    @Override
    protected void onResume() {
        super.onResume();
        UpdateCheckService.scheduleNow(this);
    }

    private final class TrexNativeBridge {
        @JavascriptInterface
        public void syncReminderData(String json) {
            ReminderScheduler.syncFromJson(MainActivity.this, json);
        }

        @JavascriptInterface
        public boolean hasNotificationPermission() {
            return ReminderScheduler.hasNotificationPermission(MainActivity.this);
        }

        @JavascriptInterface
        public boolean requestNotificationPermission() {
            if (ReminderScheduler.hasNotificationPermission(MainActivity.this)) return true;
            if (Build.VERSION.SDK_INT < 33) return false;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, NOTIFICATION_PERMISSION_REQUEST);
                }
            });
            return false;
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Intent settingsIntent;
                    if (Build.VERSION.SDK_INT >= 26) {
                        settingsIntent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                            .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    } else {
                        settingsIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package", getPackageName(), null));
                    }
                    startActivity(settingsIntent);
                }
            });
        }

        @JavascriptInterface
        public String getUpdateStatus() {
            return UpdateManager.getStatusJson(MainActivity.this);
        }

        @JavascriptInterface
        public boolean retryUpdateDownload() {
            return UpdateManager.retryDownload(MainActivity.this);
        }

        @JavascriptInterface
        public String installDownloadedUpdate() {
            final AtomicReference<String> result = new AtomicReference<String>("failed");
            final CountDownLatch complete = new CountDownLatch(1);
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        result.set(UpdateManager.installDownloadedUpdate(MainActivity.this));
                    } finally {
                        complete.countDown();
                    }
                }
            });
            try {
                complete.await(4, TimeUnit.SECONDS);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            }
            return result.get();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NOTIFICATION_PERMISSION_REQUEST) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted) ReminderScheduler.schedule(this);
            if (webView != null) {
                webView.evaluateJavascript("if(window.onTrexNotificationPermissionResult){window.onTrexNotificationPermissionResult(" + granted + ");}", null);
            }
        }
    }

    private static boolean isLocalApp(Uri uri) {
        return "https".equals(uri.getScheme()) && APP_HOST.equals(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private static String mimeType(String path) {
        String lower = path.toLowerCase(java.util.Locale.ROOT);
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".js")) return "text/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/manifest+json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    private static WebResourceResponse response(String mime, int code, String message) {
        byte[] body = message.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        return new WebResourceResponse(mime, "UTF-8", code, message, Collections.emptyMap(),
            new java.io.ByteArrayInputStream(body));
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}
