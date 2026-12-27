package io.github.edolorax.soundboard;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.OutputStream;

/** Affiche le site dans une app : mêmes comptes, mêmes sons. */
public class MainActivity extends Activity {
    private static final String HOST = "edolorax.github.io";
    private static final String PATH = "/soundboard-en-ligne/";
    private static final String HOME = "https://" + HOST + PATH;
    private static final String OFFLINE = "file:///android_asset/offline.html";
    private static final int PICK_FILE = 1;

    private WebView web;
    private boolean background;
    private ValueCallback<Uri[]> pendingFile;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // En arrière-plan, la page se croit toujours visible : sinon Android la ralentit et coupe la connexion.
        web = new WebView(this) {
            @Override
            protected void onWindowVisibilityChanged(int visibility) {
                super.onWindowVisibilityChanged(background ? View.VISIBLE : visibility);
            }
        };
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.rouge));
        root.addView(web);
        root.setOnApplyWindowInsetsListener(this::applyInsets);
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " SoundboardApp/" + version());
        web.addJavascriptInterface(new Bridge(), "SoundboardAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());

        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return "0";
        }
    }

    private void keep(boolean on) {
        background = on;
        Intent keeper = new Intent(this, Keeper.class);
        if (!on) {
            stopService(keeper);
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 2);
        try {
            startForegroundService(keeper);
        } catch (IllegalStateException e) {
            // Android refuse le démarrage depuis l'arrière-plan : onStart réessaie au retour.
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (background) keep(true);
    }

    @SuppressWarnings("deprecation")
    private WindowInsets applyInsets(View v, WindowInsets in) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        }
        v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
        return in.consumeSystemWindowInsets();
    }

    private static boolean isOurs(Uri u) {
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(PATH);
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (isOurs(u)) return false;
            // Tout le reste s'ouvre dans le navigateur, jamais dans l'app.
            if ("https".equals(u.getScheme()) || "mailto".equals(u.getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (ActivityNotFoundException ignored) {
                }
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) v.loadUrl(OFFLINE);
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (pendingFile != null) pendingFile.onReceiveValue(null);
            pendingFile = callback;
            try {
                startActivityForResult(params.createIntent(), PICK_FILE);
                return true;
            } catch (ActivityNotFoundException e) {
                pendingFile = null;
                return false;
            }
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_FILE && pendingFile != null) {
            pendingFile.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            pendingFile = null;
        }
    }

    private class Bridge {
        /** Le site prévient quand ce téléphone est coché comme sortie. */
        @JavascriptInterface
        public void background(boolean on) {
            runOnUiThread(() -> keep(on));
        }

        /** Enregistre un son téléchargé depuis le site dans le dossier Téléchargements. */
        @JavascriptInterface
        public boolean save(String name, String base64) {
            if (name == null || base64 == null || base64.length() > 1_000_000) return false;
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " "));
            v.put(MediaStore.Downloads.MIME_TYPE, "audio/x-wav");
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri uri = null;
            try {
                uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return false;
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(Base64.decode(base64, Base64.DEFAULT));
                }
                return true;
            } catch (Exception e) {
                if (uri != null) getContentResolver().delete(uri, null, null);
                return false;
            }
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack() && !OFFLINE.equals(web.getUrl())) web.goBack();
        else if (background) moveTaskToBack(true);
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        stopService(new Intent(this, Keeper.class));
        web.destroy();
        super.onDestroy();
    }
}
