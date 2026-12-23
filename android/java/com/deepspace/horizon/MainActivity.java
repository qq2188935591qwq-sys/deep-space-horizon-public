package com.deepspace.horizon;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.io.InputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.net.URLConnection;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Deep Space: Horizon— Android 宿主 Activity。
 *
 * 只做四件事：
 *   1. 把 assets/www/ 以 https://appassets.local/ 的形式提供给 WebView（ES module 需要真实源）
 *   2. 全屏 / 边到边 / 常亮 / 转屏不重启
 *   3. 把返回键与生命周期事件转交给 JS 层（游戏自己决定行为）
 *   4. 提供震动等少量原生能力给 JS
 *
 * ⚠️ 启动路径的「不许闪退」原则（2026-09-21 轮 7 加入）
 * 玩家反馈：装上新 APK 后点图标直接闪退。手机上拿不到 logcat，于是这一版把
 * 启动链路上每一处可能抛异常的地方全部单独 try/catch，任何一步失败都改成
 * **在屏幕上显示可读的错误页**（而不是让 Activity 崩掉退回桌面），同时把堆栈
 * 写进 SharedPreferences 与 getExternalFilesDir()/crash.log，下次启动用 Toast 提示。
 * 另外 WebView 渲染进程崩溃（大页面 OOM 等在手机上很常见，系统默认会连应用一起杀）
 * 由 onRenderProcessGone 接管，自动重建 WebView 而不是闪退。
 */
public class MainActivity extends Activity {

    private static final String TAG = "DeepSpaceHorizon";
    private static final String HOST = "appassets.local";
    private static final String ORIGIN = "https://" + HOST + "/";
    private static final String PREFS = "deepspace_horizon";
    private static final String KEY_LAST_CRASH = "last_crash";
    private static final String KEY_CRASH_COUNT = "crash_count";

    /** JS 侧置为 true 时，返回键才会真正退出应用（例如停留在标题画面）。 */
    private boolean backExitsApp = true;

    private WebView webView;
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private Runnable pauseWebViewRunnable;
    /** 渲染进程崩溃后的自动重建次数（防止无限重建把手机拖死）。 */
    private int renderRebuilds = 0;
    /** 上一次崩溃的文本，进入游戏后用 Toast 提示一次。 */
    private String lastCrash = null;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        installCrashGuard();
        readLastCrash();

        // 窗口设置失败也不许拖垮启动
        try {
            setupWindow();
        } catch (Throwable t) {
            recordCrash("setupWindow", t);
        }

        if (!buildWebView()) {
            return;   // buildWebView 内部已经显示了错误页
        }

        if (lastCrash != null) {
            // 让玩家知道「上次为什么退出」，方便截图反馈
            toast("上次启动异常，已记录：" + firstLine(lastCrash));
        }
    }

    /* ------------------------------------------------------------ 窗口 --- */

    private void setupWindow() {
        try {
            requestWindowFeature(Window.FEATURE_NO_TITLE);
        } catch (Throwable t) {
            recordCrash("requestWindowFeature", t);
        }
        try {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                getWindow().setAttributes(lp);
            }
        } catch (Throwable t) {
            recordCrash("windowFlags", t);
        }
        applyImmersive();
        try {
            getWindow().setStatusBarColor(0x00000000);
            getWindow().setNavigationBarColor(0x00000000);
        } catch (Throwable t) {
            recordCrash("barColor", t);   // Android 15+ 已废弃，失败无所谓
        }
    }

    /**
     * 隐藏状态栏与导航栏（沉浸式）。
     *
     * 先走全版本都有的 setSystemUiVisibility（Android 11+ 虽然标记废弃但仍然生效），
     * 再在 Android 11+ 上尝试更彻底的 WindowInsetsController —— 后者在部分 ROM 上
     * 会抛异常，所以单独包一层，失败也只是少隐藏一条栏，绝不影响启动。
     */
    private void applyImmersive() {
        try {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        } catch (Throwable t) {
            recordCrash("setSystemUiVisibility", t);
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        try {
            getWindow().setDecorFitsSystemWindows(false);
        } catch (Throwable t) {
            recordCrash("setDecorFitsSystemWindows", t);
        }
        try {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) return;
            controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
            controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        } catch (Throwable t) {
            recordCrash("InsetsController", t);
        }
    }

    /* ----------------------------------------------------------- WebView --- */

    /** @return 是否成功把 WebView 挂上屏幕（失败时已显示错误页）。 */
    private boolean buildWebView() {
        try {
            webView = new WebView(this);
        } catch (Throwable t) {
            recordCrash("newWebView", t);
            showFatalScreen("WebView 初始化失败", "这台设备的系统 WebView（Android System WebView / Chrome）可能被禁用或未安装。\n\n请在「设置 → 应用 → Android System WebView」中启用或更新后重试。", t);
            return false;
        }

        try {
            webView.setBackgroundColor(0xFF050B18);
            WebSettings s = webView.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);              // 存档 / 设置（localStorage）
            s.setDatabaseEnabled(true);
            s.setAllowFileAccess(false);               // 我们不用 file://，直接关掉更安全
            s.setAllowContentAccess(false);
            s.setMediaPlaybackRequiresUserGesture(false); // 未来 BGM 可自动播放
            s.setCacheMode(WebSettings.LOAD_DEFAULT);
            s.setLoadWithOverviewMode(true);
            s.setUseWideViewPort(true);
            s.setSupportZoom(false);
            s.setBuiltInZoomControls(false);
            s.setTextZoom(100);                        // 忽略系统字体缩放，避免布局被撑破
            s.setJavaScriptCanOpenWindowsAutomatically(false);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                s.setSafeBrowsingEnabled(false);
            }

            webView.setWebViewClient(new HorizonWebViewClient());
            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public boolean onConsoleMessage(ConsoleMessage m) {
                    // 转发到 logcat，方便「应用打不开」时远程定位
                    Log.i(TAG, "[web] " + m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                    return true;
                }
            });
            webView.addJavascriptInterface(new NativeBridge(), "DeepSpaceNative");

            FrameLayout root = new FrameLayout(this);
            root.addView(webView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            setContentView(root);

            webView.loadUrl(ORIGIN + "index.html");
            return true;
        } catch (Throwable t) {
            recordCrash("buildWebView", t);
            showFatalScreen("WebView 启动失败", "把下面这段截图发给开发者即可定位。", t);
            return false;
        }
    }

    /** 主框架加载失败（404 / 渲染进程异常等）时给出可读页面，而不是一片黑。 */
    private class HorizonWebViewClient extends WebViewClient {

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String url = request.getUrl().toString();
            if (url.startsWith(ORIGIN)) {
                return serveFromAssets(url.substring(ORIGIN.length()));
            }
            return null;
        }

        @Override
        @SuppressWarnings("deprecation")
        public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
            if (url != null && url.startsWith(ORIGIN)) {
                return serveFromAssets(url.substring(ORIGIN.length()));
            }
            return null;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request != null && request.isForMainFrame()) {
                String desc = (error != null && error.getDescription() != null)
                        ? error.getDescription().toString() : "未知错误";
                recordCrash("mainFrameLoad",
                        new Throwable("主页面加载失败：" + desc + " url=" + request.getUrl()));
            }
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
            if (failingUrl != null && failingUrl.startsWith(ORIGIN)) {
                recordCrash("mainFrameLoad",
                        new Throwable("主页面加载失败：" + description + " code=" + errorCode + " url=" + failingUrl));
            }
        }

        /**
         * 渲染进程崩溃。
         *
         * Android 的默认行为是「连宿主应用一起杀掉」—— 玩家看到的就是闪退。
         * 返回 true 表示我们自己处理：销毁旧 WebView 再挂一个新的重新加载。
         */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            boolean didCrash = detail != null && detail.didCrash();
            recordCrash("renderProcessGone",
                    new Throwable("WebView 渲染进程退出 didCrash=" + didCrash));
            try {
                if (view != null) {
                    ViewGroup parent = (ViewGroup) view.getParent();
                    if (parent != null) parent.removeView(view);
                    view.destroy();
                }
            } catch (Throwable ignored) { }
            webView = null;
            if (renderRebuilds >= 2) {
                showFatalScreen("渲染进程反复退出",
                        "页面在渲染进程中连续崩溃（通常是内存不足）。请关闭后台应用后重新打开。",
                        new Throwable("renderProcessGone 已重建 " + renderRebuilds + " 次"));
                return true;
            }
            renderRebuilds++;
            // 旧 view 已经 destroy，用窗口自己的 decorView 排重建任务
            final View decor = getWindow() != null ? getWindow().getDecorView() : null;
            if (decor != null) {
                decor.postDelayed(new Runnable() {
                    @Override public void run() {
                        if (webView == null) buildWebView();
                    }
                }, 400);
            } else {
                buildWebView();
            }
            return true;
        }
    }

    /** 把 https://appassets.local/<path> 映射到 assets/www/<path>。 */
    private WebResourceResponse serveFromAssets(String path) {
        if (path == null || path.isEmpty()) path = "index.html";
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        int h = path.indexOf('#');
        if (h >= 0) path = path.substring(0, h);
        if (path.endsWith("/")) path = path + "index.html";

        try {
            InputStream in = getAssets().open("www/" + path);
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", ORIGIN);
            headers.put("Cache-Control", "no-store");
            return new WebResourceResponse(guessMime(path), "utf-8", 200, "OK", headers, in);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    new HashMap<String, String>(),
                    new java.io.ByteArrayInputStream(("404 " + path).getBytes()));
        }
    }

    private String guessMime(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "text/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        String guessed = URLConnection.guessContentTypeFromName(lower);
        return guessed != null ? guessed : "application/octet-stream";
    }

    /* -------------------------------------------------------- 崩溃与诊断 --- */

    /** 任何未捕获异常：先落盘，再尽量把原因显示在屏幕上，绝不静默闪退。 */
    private void installCrashGuard() {
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override
            public void uncaughtException(final Thread thread, final Throwable ex) {
                recordCrash("uncaught(" + thread.getName() + ")", ex);
                try {
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            try {
                                showFatalScreen("运行时异常", "把下面这段截图发给开发者即可定位。", ex);
                            } catch (Throwable ignored) {
                                if (previous != null) previous.uncaughtException(thread, ex);
                            }
                        }
                    });
                } catch (Throwable ignored) {
                    if (previous != null) previous.uncaughtException(thread, ex);
                }
            }
        });
    }

    private void readLastCrash() {
        try {
            SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
            int count = sp.getInt(KEY_CRASH_COUNT, 0);
            if (count > 0) {
                lastCrash = sp.getString(KEY_LAST_CRASH, null);
                sp.edit().putInt(KEY_CRASH_COUNT, 0).apply();   // 只提示一次
            }
        } catch (Throwable ignored) { }
    }

    private void recordCrash(String where, Throwable t) {
        String text = "[" + stamp() + "] " + where + "\n" + stackOf(t) + "\n";
        Log.e(TAG, text);
        try {
            SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
            sp.edit()
                    .putString(KEY_LAST_CRASH, text)
                    .putInt(KEY_CRASH_COUNT, sp.getInt(KEY_CRASH_COUNT, 0) + 1)
                    .apply();
        } catch (Throwable ignored) { }
        try {
            File dir = getExternalFilesDir(null);
            if (dir != null) {
                File f = new File(dir, "crash.log");
                FileWriter w = new FileWriter(f, true);
                w.write(text);
                w.close();
            }
        } catch (Throwable ignored) { }
    }

    private void showFatalScreen(String title, String hint, Throwable t) {
        try {
            ScrollView sv = new ScrollView(this);
            TextView tv = new TextView(this);
            tv.setText("Deep Space: Horizon启动失败\n\n"
                    + title + "\n\n" + hint
                    + "\n\n——————————\n" + stackOf(t)
                    + "\n\n（本页不会自动关闭，方便截图）");
            tv.setTextSize(12f);
            tv.setTextColor(0xFFE6F0FF);
            tv.setGravity(Gravity.START);
            int pad = (int) (16 * getResources().getDisplayMetrics().density);
            tv.setPadding(pad, pad, pad, pad);
            sv.setBackgroundColor(0xFF050B18);
            sv.addView(tv);
            setContentView(sv);
        } catch (Throwable ignored) { }
    }

    private static String stackOf(Throwable t) {
        if (t == null) return "(无堆栈)";
        StringWriter sw = new StringWriter();
        t.printStackTrace(new PrintWriter(sw));
        return sw.toString();
    }

    private static String stamp() {
        return new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date());
    }

    private static String firstLine(String s) {
        int i = s.indexOf('\n');
        String line = i >= 0 ? s.substring(0, i) : s;
        return line.length() > 60 ? line.substring(0, 60) + "…" : line;
    }

    private void toast(final String text) {
        try {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Toast.makeText(MainActivity.this, text, Toast.LENGTH_LONG).show();
                }
            });
        } catch (Throwable ignored) { }
    }

    /* ------------------------------------------------------ 原生能力桥 --- */

    /** 暴露给 JS 的原生能力。 */
    private class NativeBridge {
        @JavascriptInterface
        public void setBackExitsApp(final boolean exits) {
            runOnUiThread(new Runnable() {
                @Override public void run() { backExitsApp = exits; }
            });
        }

        @JavascriptInterface
        public void vibrate(final int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(ms);
                }
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void toast(final String text) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Toast.makeText(MainActivity.this, text, Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void keepAwake(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        pauseAudioJs();
                        if (webView != null) {
                            webView.onPause();
                            webView.stopLoading();
                            webView.loadUrl("about:blank");
                        }
                    } catch (Throwable ignored) { }
                    finish();
                }
            });
        }

        @JavascriptInterface
        public String platform() { return "android"; }

        @JavascriptInterface
        public int sdkInt() { return Build.VERSION.SDK_INT; }

        /** 上次崩溃摘要（JS 侧可显示给玩家；没有崩溃时返回空串）。 */
        @JavascriptInterface
        public String lastCrash() { return lastCrash == null ? "" : lastCrash; }
    }

    /* ---------------------------------------------------------- 生命周期 --- */

    /** 直接暂停页面里所有音频，并通知 JS 暂停音频上下文；不依赖桥接是否存在。 */
    private void pauseAudioJs() {
        if (webView == null) return;
        try {
            webView.evaluateJavascript(
                    "(function(){try{var a=document.querySelectorAll('audio');for(var i=0;i<a.length;i++){try{a[i].pause()}catch(e){}}try{if(window.DeepSpaceNativeBridge&&window.DeepSpaceNativeBridge.onNativePause)window.DeepSpaceNativeBridge.onNativePause()}catch(e){}}catch(e){}})();", null);
        } catch (Throwable ignored) { }
    }

    /** 生命周期 → JS（自动播放需要在后台暂停）。 */
    private void dispatchToJs(String method) {
        if (webView == null) return;
        try {
            webView.evaluateJavascript(
                    "window.DeepSpaceNativeBridge && window.DeepSpaceNativeBridge." + method + "();", null);
        } catch (Throwable ignored) { }
    }

    @Override
    protected void onResume() {
        super.onResume();
        try {
            applyImmersive();   // 从后台回来 / 下拉过通知栏之后，重新收起来
        } catch (Throwable t) {
            recordCrash("onResume", t);
        }
        try {
            if (pauseWebViewRunnable != null) uiHandler.removeCallbacks(pauseWebViewRunnable);
            if (webView != null) {
                webView.resumeTimers();
                webView.onResume();
            }
        } catch (Throwable ignored) { }
        dispatchToJs("onNativeResume");
    }

    @Override
    protected void onPause() {
        pauseAudioJs();
        dispatchToJs("onNativePause");
        if (pauseWebViewRunnable == null) {
            pauseWebViewRunnable = new Runnable() {
                @Override public void run() {
                    try { if (webView != null) webView.onPause(); } catch (Throwable ignored) { }
                }
            };
        }
        uiHandler.removeCallbacks(pauseWebViewRunnable);
        uiHandler.postDelayed(pauseWebViewRunnable, 220);
        super.onPause();
    }

    @Override
    protected void onStop() {
        pauseAudioJs();
        dispatchToJs("onNativePause");
        super.onStop();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);   // 不重启，交给 CSS 响应式处理
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (backExitsApp) {
                return super.onKeyDown(keyCode, event);   // 交给系统 → 退出应用
            }
            dispatchToJs("onNativeBack");
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            try {
                pauseAudioJs();
                webView.removeJavascriptInterface("DeepSpaceNative");
                webView.stopLoading();
                webView.loadUrl("about:blank");
                webView.clearHistory();
                webView.removeAllViews();
                webView.destroy();
            } catch (Throwable ignored) { }
            webView = null;
        }
        super.onDestroy();
    }
}
