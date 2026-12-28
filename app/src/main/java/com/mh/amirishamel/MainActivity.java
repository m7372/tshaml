package com.mh.amirishamel;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.database.Cursor;
import android.os.Environment;
import android.provider.Settings;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Locale;

public class MainActivity extends Activity {
    static final String HOME = "http://" + Core.VHOST + "/";
    private static final int BG = 0xFF050505;

    private WebView web;
    private Engine engine;
    private FrameLayout root;
    private ProgressBar progress;
    private View errorView;
    private long updateDownloadId = -1;
    private BroadcastReceiver downloadReceiver;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // إعادة استخدام الاتصالات بين مقاطع البث بدل فتح اتصال جديد لكل مقطع
        System.setProperty("http.keepAlive", "true");
        System.setProperty("http.maxConnections", "12");
        requestWindowFeature(android.view.Window.FEATURE_NO_TITLE);
        if (getActionBar() != null) getActionBar().hide();
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 21) {
            w.setStatusBarColor(BG);
            w.setNavigationBarColor(BG);
        }

        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        setContentView(root);

        engine = new Engine(this);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setLoadsImagesAutomatically(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setTextZoom(100);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setUserAgentString(s.getUserAgentString().replace("; wv", ""));
        if (Build.VERSION.SDK_INT >= 21) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            CookieManager.getInstance().setAcceptCookie(true);
            CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        }
        if (Build.VERSION.SDK_INT >= 26) {
            web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        }

        web.addJavascriptInterface(new Bridge(), "Android");
        web.setDownloadListener(new android.webkit.DownloadListener() {
            public void onDownloadStart(String url, String ua, String cd, String mime, long len) {
                if (url != null && url.toLowerCase(Locale.ROOT).contains(".apk")) downloadUpdate(url);
                else openExternal(url);
            }
        });
        downloadReceiver = new BroadcastReceiver() {
            public void onReceive(Context ctx, Intent intent) {
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (id == updateDownloadId && id != -1) onUpdateDownloaded(id);
            }
        };
        try {
            IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(downloadReceiver, f, Context.RECEIVER_EXPORTED);
            else registerReceiver(downloadReceiver, f);
        } catch (Exception ignored) { }

        progress = new ProgressBar(this);
        progress.setIndeterminate(true);
        FrameLayout.LayoutParams plp = new FrameLayout.LayoutParams(96, 96);
        plp.gravity = Gravity.CENTER;
        root.addView(progress, plp);

        errorView = buildErrorView();
        errorView.setVisibility(View.GONE);
        root.addView(errorView, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request == null ? null : request.getUrl();
                if (u == null) return false;
                if (Core.VHOST.equalsIgnoreCase(u.getHost())) return false;
                openExternal(u.toString());
                return true;
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url == null) return false;
                Uri u = Uri.parse(url);
                if (Core.VHOST.equalsIgnoreCase(u.getHost())) return false;
                openExternal(url);
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    Uri u = request == null ? null : request.getUrl();
                    if (u == null || !Core.VHOST.equalsIgnoreCase(u.getHost())) return null;
                    String path = u.getPath();
                    if (path == null || path.isEmpty()) path = "/";
                    if (path.equals("/") || path.equals("/index.html")) return engine.asset("index.html", "text/html");
                    if (path.equals("/style.css")) return engine.asset("style.css", "text/css");
                    if (path.equals("/app.js")) return engine.asset("app.js", "application/javascript");
                    if (path.equals("/hls.min.js")) return engine.asset("hls.min.js", "application/javascript");
                    if (path.equals("/dash.all.min.js")) return engine.asset("dash.all.min.js", "application/javascript");
                    if (path.equals("/updates.json")) return engine.asset("updates.json", "application/json");
                    if (path.equals("/icon.png") || path.equals("/icon-192.png")) return engine.asset("icon-192.png", "image/png");
                    if (path.equals("/icon-512.png")) return engine.asset("icon-512.png", "image/png");
                    if (path.startsWith("/api/")) return engine.handleApi(path, u);
                    if (path.equals("/proxy")) return engine.handleProxy(request, u);
                    return engine.simple(404, "Not Found", "text/plain", "not found");
                } catch (Exception e) {
                    return engine.simple(500, "Internal Server Error", "text/plain", String.valueOf(e.getMessage()));
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    showError();
                }
            }

            @Override
            @SuppressWarnings("deprecation")
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                if (Build.VERSION.SDK_INT < 23) showError();
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, android.net.http.SslError error) {
                String host = "";
                try { if (error != null && error.getUrl() != null) host = Uri.parse(error.getUrl()).getHost(); } catch (Exception ignored) { }
                if (Core.VHOST.equalsIgnoreCase(host) || "127.0.0.1".equals(host) || "localhost".equals(host)) handler.proceed();
                else handler.cancel();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage msg) {
                return false;
            }
        });

        web.loadUrl(HOME);
    }

    private View buildErrorView() {
        FrameLayout f = new FrameLayout(this);
        f.setBackgroundColor(BG);
        TextView tv = new TextView(this);
        tv.setText("تعذر تحميل التطبيق.\nاضغط لإعادة المحاولة");
        tv.setTextColor(Color.WHITE);
        tv.setTextSize(16);
        tv.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        f.addView(tv, lp);
        f.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                errorView.setVisibility(View.GONE);
                progress.setVisibility(View.VISIBLE);
                web.reload();
            }
        });
        return f;
    }

    private void showError() {
        progress.setVisibility(View.GONE);
        errorView.setVisibility(View.VISIBLE);
    }

    private void applyImmersive(boolean on) {
        View decor = getWindow().getDecorView();
        if (on) {
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        } else {
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    private void openExternal(String url) {
        if (url == null || url.isEmpty()) return;
        String low = url.toLowerCase(Locale.ROOT);
        if (!(low.startsWith("http://") || low.startsWith("https://"))) {
            toast("رابط غير مدعوم");
            return;
        }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            toast("تعذر فتح الرابط");
        }
    }

    private void downloadUpdate(String url) {
        if (url == null || url.isEmpty()) { toast("رابط التحديث غير متوفر"); return; }
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            toast("اسمح أولًا بتثبيت التطبيقات من الأميري شامل، ثم اضغط تنزيل التحديث مرة ثانية");
            try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { openExternal(url); }
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0) {
            try { requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7); } catch (Exception ignored) { }
        }
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setTitle("الأميري شامل — تحديث");
            req.setDescription("جاري تنزيل التحديث");
            req.setMimeType("application/vnd.android.package-archive");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setAllowedOverMetered(true);
            req.setAllowedOverRoaming(true);
            String fname = "AmiriShamel-update-" + System.currentTimeMillis() + ".apk";
            try { req.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, fname); }
            catch (Exception e) { try { req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fname); } catch (Exception ignored) { } }
            updateDownloadId = dm.enqueue(req);
            getSharedPreferences("updates", MODE_PRIVATE).edit().putLong("download_id", updateDownloadId).apply();
            toast("بدأ تنزيل التحديث، تابع الإشعار بالأعلى");
        } catch (Exception e) {
            toast("تعذر بدء التنزيل، أفتح الرابط في المتصفح");
            openExternal(url);
        }
    }

    private void checkPendingUpdate() {
        try {
            long id = getSharedPreferences("updates", MODE_PRIVATE).getLong("download_id", -1);
            if (id == -1) return;
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            Cursor c = dm.query(new DownloadManager.Query().setFilterById(id));
            int status = -1;
            if (c != null) { if (c.moveToFirst()) status = c.getInt(c.getColumnIndex(DownloadManager.COLUMN_STATUS)); c.close(); }
            if (status == DownloadManager.STATUS_SUCCESSFUL) { updateDownloadId = id; onUpdateDownloaded(id); }
            else if (status == DownloadManager.STATUS_FAILED) getSharedPreferences("updates", MODE_PRIVATE).edit().remove("download_id").apply();
        } catch (Exception ignored) { }
    }

    private void onUpdateDownloaded(long id) {
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            Cursor c = dm.query(new DownloadManager.Query().setFilterById(id));
            int status = -1;
            if (c != null) { if (c.moveToFirst()) status = c.getInt(c.getColumnIndex(DownloadManager.COLUMN_STATUS)); c.close(); }
            if (status != DownloadManager.STATUS_SUCCESSFUL) { getSharedPreferences("updates", MODE_PRIVATE).edit().remove("download_id").apply(); toast("فشل تنزيل التحديث، حاول مرة ثانية"); return; }
            getSharedPreferences("updates", MODE_PRIVATE).edit().remove("download_id").apply();
            Uri uri = dm.getUriForDownloadedFile(id);
            if (uri == null) { toast("اكتمل التنزيل، افتحه من مجلد التنزيلات"); return; }
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                toast("اسمح بتثبيت التطبيقات من الأميري شامل ثم افتح الملف من التنزيلات");
                try {
                    Intent si = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
                    startActivity(si);
                } catch (Exception ignored) { }
                return;
            }
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(i);
        } catch (Exception e) {
            toast("اكتمل التنزيل، افتح AmiriShamel.apk من مجلد التنزيلات");
        }
    }

    private void toast(String msg) {
        try { Toast.makeText(this, msg, Toast.LENGTH_SHORT).show(); } catch (Exception ignored) { }
    }

    public class Bridge {
        @JavascriptInterface
        public void setImmersive(final boolean on) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try { MainActivity.this.applyImmersive(on); } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void keepAwake(final boolean on) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void toast(final String msg) {
            runOnUiThread(new Runnable() {
                public void run() { MainActivity.this.toast(msg); }
            });
        }

        @JavascriptInterface
        public void openExternal(final String url) {
            runOnUiThread(new Runnable() {
                public void run() { MainActivity.this.openExternal(url); }
            });
        }

        @JavascriptInterface
        public void downloadUpdate(final String url) {
            runOnUiThread(new Runnable() {
                public void run() { MainActivity.this.downloadUpdate(url); }
            });
        }

        @JavascriptInterface
        public String platform() {
            return "android";
        }

        @JavascriptInterface
        public String versionName() {
            return Core.APP_VERSION;
        }

        @JavascriptInterface
        public int versionCode() {
            return Core.APP_VERSION_CODE;
        }
    }

    @Override
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        // إرجاع boolean حقيقي: evaluateJavascript يعيد النتيجة JSON-encoded (أحيانًا بين علامات تنصيص)
        web.evaluateJavascript("!!(window.__back && window.__back())", new android.webkit.ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                String v = value == null ? "" : value.replace("\"", "").trim();
                if (!"true".equals(v)) {
                    try { finish(); } catch (Exception ignored) { }
                }
            }
        });
    }

    @Override
    protected void onPause() {
        try { if (web != null) web.onPause(); } catch (Exception ignored) { }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        try { if (web != null) web.onResume(); } catch (Exception ignored) { }
        checkPendingUpdate();
    }

    @Override
    protected void onDestroy() {
        try { if (downloadReceiver != null) unregisterReceiver(downloadReceiver); } catch (Exception ignored) { }
        try {
            if (web != null) {
                web.stopLoading();
                web.removeAllViews();
                web.destroy();
                web = null;
            }
        } catch (Exception ignored) { }
        super.onDestroy();
    }
}
