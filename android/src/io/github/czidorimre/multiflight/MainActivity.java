package io.github.czidorimre.multiflight;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;

/**
 * One window with the game in it. Its pages lie inside the app (assets/www) and are shown under the address
 * http://localhost/, because a browser only hands the motion sensors to a page it trusts, and that is one of the
 * few plain addresses it does trust. The rest of the app is what a page cannot do itself, see Phone below.
 */
public class MainActivity extends Activity {
    private static final int NIGHT = 0xff0b1a24;

    private FrameLayout root;
    private WebView web;
    private SharedPreferences prefs;
    private boolean typing;
    private long goneAt;
    private int gone;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("app", MODE_PRIVATE);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        Screen.underTheCamera(getWindow());
        root = new FrameLayout(this);
        root.setBackgroundColor(NIGHT);
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                int keyboard = Screen.keyboard(in);
                v.setPadding(0, 0, 0, keyboard);
                if (keyboard > 0) {
                    typing = true;
                    return in.consumeSystemWindowInsets(); // the space is taken care of, the page must not do it again
                }
                if (typing) {
                    typing = false;
                    Screen.hideBars(getWindow());
                }
                return in;
            }
        });
        setContentView(root);
        Screen.hideBars(getWindow());
        open();
    }

    private void open() {
        try {
            web = new WebView(this);
        } catch (RuntimeException e) { // there is none, or the Play Store is replacing it right now
            TextView t = new TextView(this);
            t.setText(R.string.no_webview);
            t.setTextSize(18);
            t.setGravity(Gravity.CENTER);
            t.setPadding(120, 40, 120, 40);
            root.addView(t);
            return;
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        web.setBackgroundColor(NIGHT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.addJavascriptInterface(new Phone(), "MultiFlight");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Asker());
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        web.requestFocus();
        web.loadUrl(Pages.HOME);
    }

    private void leave(Intent i) {
        try {
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            // no browser or nothing to share with, so nothing happens
        }
    }

    private void browse(String url) {
        if (url.startsWith("http://") || url.startsWith("https://")) leave(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
    }

    // ---- what the page asks for

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            if (!Pages.ours(u.getScheme(), u.getHost(), u.getPort())) return null; // the game server, over the network
            String f = Pages.file(u.getPath());
            try {
                return new WebResourceResponse(Pages.type(f), Pages.charset(f), 200, "OK", Pages.headers(), getAssets().open("www/" + f));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Pages.headers(), new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView v, String url) {
            if (url.startsWith(Pages.HOME)) return false;
            browse(url);
            return true;
        }

        // Android 8 and later. Without it the whole app would close when the phone takes back the memory of the game
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v != web) return true;
            root.removeView(web);
            web.destroy();
            web = null;
            long now = SystemClock.elapsedRealtime();
            gone = now - goneAt < 60000 ? gone + 1 : 1;
            goneAt = now;
            if (gone > 3) finish();
            else open();
            return true;
        }
    }

    /** desktop Chrome asks before a page may talk to the home network. Should the phone ever do the same: this page may */
    private static class Asker extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest r) {
            Uri u = r.getOrigin();
            if (Pages.ours(u.getScheme(), u.getHost(), u.getPort())) r.grant(r.getResources());
            else r.deny();
        }
    }

    /** What the game may ask the phone to do. The other end is src/app.js. These run on a thread of the browser. */
    private class Phone {
        @JavascriptInterface
        public String version() {
            try {
                PackageInfo i = getPackageManager().getPackageInfo(getPackageName(), 0);
                return i.versionName + " " + i.versionCode;
            } catch (PackageManager.NameNotFoundException e) {
                return "? 0";
            }
        }

        /** address of the game server that worked last time, or the one the app was built with */
        @JavascriptInterface
        public String server() {
            return prefs.getString("server", getString(R.string.game_server));
        }

        @JavascriptInterface
        public void keep(String url) {
            prefs.edit().putString("server", url).apply();
        }

        /** answers with window.__found(address), an empty one when there is no server on this network */
        @JavascriptInterface
        public void find() {
            new Thread("finder") {
                @Override
                public void run() {
                    final String hit = Finder.find();
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript("window.__found && window.__found(" + JSONObject.quote(hit) + ")", null);
                        }
                    });
                }
            }.start();
        }

        @JavascriptInterface
        public void share(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    leave(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null));
                }
            });
        }

        @JavascriptInterface
        public void open(final String url) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    browse(url);
                }
            });
        }

        /** while flying, a thumb that starts at the edge of the screen moves the stick and does not go back */
        @JavascriptInterface
        public void flying(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Screen.holdEdges(root, on);
                }
            });
        }
    }

    // ---- what the phone does with the app

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("!!(window.__back && window.__back())", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String went) {
                if (!"true".equals(went)) moveTaskToBack(true);
            }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has && !typing) Screen.hideBars(getWindow());
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
