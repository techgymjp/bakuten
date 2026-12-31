package jp.techgym.bakuten;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Locale;

/** アプリに入れたウェブ版を表示する。通信はしない。 */
public class MainActivity extends Activity {
    // Android が、アプリの中のファイル用に取ってある名前。外の場所にはつながらない
    private static final String HOST = "appassets.androidplatform.net", ROOT = "https://" + HOST + "/";
    private static final String WEB = "https://techgymjp.github.io/bakuten/";
    private WebView web;
    private TextToSpeech tts;
    private boolean canSpeak;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        web = new WebView(this);
        web.setBackgroundColor(0xffdfeaee);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "BakutenApp");
        web.setWebViewClient(new Client());
        setContentView(web);
        web.loadUrl(ROOT + "index.html");
        tts = new TextToSpeech(this, r -> canSpeak = r == TextToSpeech.SUCCESS);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
    }

    private void back() {
        web.evaluateJavascript("window.bakutenBack ? bakutenBack() : false", r -> { if (!"true".equals(r)) finish(); });
    }
    @SuppressLint("GestureBackNavigation") // Android 13 以上は、上の OnBackInvokedCallback が受け持つ
    @Override public void onBackPressed() { back(); }

    @Override public void onWindowFocusChanged(boolean on) {
        super.onWindowFocusChanged(on);
        if (!on) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            getWindow().setDecorFitsSystemWindows(false);
            if (c != null) { c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); c.hide(WindowInsets.Type.systemBars()); }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }
    @Override protected void onPause() { super.onPause(); web.onPause(); if (canSpeak) tts.stop(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { tts.shutdown(); web.destroy(); super.onDestroy(); }

    /** ゲームから呼ばれる機能：シェアと読み上げ */
    private class Bridge {
        @JavascriptInterface public void share(String text, String jpeg) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            if (!jpeg.isEmpty()) try {
                File f = PictureProvider.file(MainActivity.this);
                try (FileOutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(jpeg, Base64.DEFAULT)); }
                Uri u = PictureProvider.URI;
                i.setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).setClipData(ClipData.newRawUri("", u));
            } catch (IOException e) { i.setType("text/plain"); }
            runOnUiThread(() -> startActivity(Intent.createChooser(i, null)));
        }
        @JavascriptInterface public void say(String text, String lang, double rate) {
            runOnUiThread(() -> {
                if (!canSpeak || tts.setLanguage(Locale.forLanguageTag(lang)) < TextToSpeech.LANG_AVAILABLE) return;
                tts.setSpeechRate((float) rate);
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "cue");
            });
        }
        @JavascriptInterface public void hush() { runOnUiThread(() -> { if (canSpeak) tts.stop(); }); }
    }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null; // blob: など。外への通信は、権限がないので起きない
            String p = u.getPath() == null ? "" : u.getPath().substring(1);
            try { return new WebResourceResponse(type(p), p.endsWith(".webp") || p.endsWith(".bin") ? null : "utf-8", getAssets().open(p)); }
            catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0])); }
        }
        private String type(String p) {
            switch (p.substring(p.lastIndexOf('.') + 1)) {
                case "html": return "text/html";
                case "js": return "text/javascript";
                case "css": return "text/css";
                case "json": return "application/json";
                case "svg": return "image/svg+xml";
                case "webp": return "image/webp";
                default: return "application/octet-stream";
            }
        }
        // ゲームの外へのリンクは、ブラウザで開く
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost())) { if ("/index.html".equals(u.getPath())) return false; u = Uri.parse(WEB + u.getLastPathSegment()); }
            if (!"https".equals(u.getScheme())) return true;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (android.content.ActivityNotFoundException e) { /* ブラウザがない端末 */ }
            return true;
        }
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    }
}
