package id.digitalisme.layangnusa;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.hardware.input.InputManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.Choreographer;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager.LayoutParams;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.Map;
import org.json.JSONObject;

/**
 * Pembungkus Android untuk Layang Nusa: satu WebView layar penuh yang membaca berkas game dari dalam APK.
 * Aplikasinya tidak meminta izin internet. Pasangannya di sisi game ada di web/src/aplikasi.ts.
 */
public final class Main extends Activity implements InputManager.InputDeviceListener {
    /** Alamat yang disediakan Android untuk berkas di dalam aplikasi; tidak pernah menyentuh internet. */
    private static final String ASAL = "appassets.androidplatform.net";
    /** Mesin peramban tertua yang mengerti kode game ini. */
    private static final int WEBVIEW_TERTUA = 111;
    /** Urutan tombol baku Gamepad API. */
    private static final int[] TOMBOL = {
        KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_BUTTON_B, KeyEvent.KEYCODE_BUTTON_X, KeyEvent.KEYCODE_BUTTON_Y,
        KeyEvent.KEYCODE_BUTTON_L1, KeyEvent.KEYCODE_BUTTON_R1, KeyEvent.KEYCODE_BUTTON_L2, KeyEvent.KEYCODE_BUTTON_R2,
        KeyEvent.KEYCODE_BUTTON_SELECT, KeyEvent.KEYCODE_BUTTON_START, KeyEvent.KEYCODE_BUTTON_THUMBL, KeyEvent.KEYCODE_BUTTON_THUMBR,
        KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_BUTTON_MODE,
    };

    private static final int TANPA_STIK = Integer.MIN_VALUE;

    private WebView web;
    private final float[] sumbu = new float[4];
    private final float[] tekan = new float[TOMBOL.length];
    private volatile int stik = TANPA_STIK;
    private String namaStik = "";
    private boolean antre;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Window w = getWindow();
        w.addFlags(LayoutParams.FLAG_KEEP_SCREEN_ON);
        LayoutParams p = w.getAttributes();
        p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30 ? LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        w.setAttributes(p);
        if (terlaluLama()) return;

        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.tinta));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // Huruf besar dari pengaturan sistem tetap dihormati, sampai batas yang masih muat di layar permainan.
        s.setTextZoom(Math.min(s.getTextZoom(), 115));
        web.addJavascriptInterface(new Jembatan(), "nusaAndroid");
        web.setWebViewClient(new Berkas());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.println(m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : Log.INFO, "LayangNusa", m.message());
                return true;
            }
        });
        setContentView(web);
        String q = getIntent().getStringExtra("uji");
        web.loadUrl("https://" + ASAL + "/index.html" + (BuildConfig.DEBUG && q != null ? "?" + q : ""));

        getSystemService(InputManager.class).registerInputDeviceListener(this, null);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::kembali);
    }

    /** WebView yang terlalu lama tidak bisa membaca kode game; tunjukkan cara memperbaruinya. */
    private boolean terlaluLama() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        // Pabrikan lain memakai penomoran sendiri, jadi hanya versi Google yang bisa dinilai dari angkanya.
        if (p == null || p.versionName == null || !p.packageName.matches("com\\.google\\.android\\.webview.*|com\\.android\\.(chrome|webview)")) return false;
        String utama = p.versionName.split("\\.")[0];
        if (!utama.matches("\\d{1,6}") || Integer.parseInt(utama) >= WEBVIEW_TERTUA) return false;
        new AlertDialog.Builder(this)
            .setTitle(R.string.lama_judul)
            .setMessage(getString(R.string.lama_isi, WEBVIEW_TERTUA, utama))
            .setCancelable(false)
            .setNegativeButton(R.string.tutup, (d, i) -> finish())
            .setPositiveButton(R.string.perbarui, (d, i) -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + p.packageName)));
                } catch (ActivityNotFoundException tanpaToko) {
                    Log.w("LayangNusa", "Play Store tidak ada");
                }
                finish();
            })
            .show();
        return true;
    }

    private void penuh() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean ada) {
        super.onWindowFocusChanged(ada);
        if (ada) penuh();
    }

    @Override
    protected void onPause() {
        // Game menyimpan dan menjeda dirinya sendiri begitu halamannya tersembunyi.
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        getSystemService(InputManager.class).unregisterInputDeviceListener(this);
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        }
        web = null;
        super.onDestroy();
    }

    /** Tutup panel atau jeda dulu; di layar judul barulah aplikasinya ditutup. */
    private void kembali() {
        if (web == null) finish();
        else web.evaluateJavascript("window.nusaKembali ? nusaKembali() : false", v -> {
            if (!"true".equals(v)) finish();
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        kembali();
    }

    // ---- stik ----

    private static boolean dariStik(int sumber) {
        return (sumber & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD || (sumber & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK;
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (web != null && dariStik(e.getSource())) {
            for (int i = 0; i < TOMBOL.length; i++) {
                if (TOMBOL[i] != e.getKeyCode()) continue;
                tekan[i] = e.getAction() == KeyEvent.ACTION_DOWN ? 1 : 0;
                kirim(e.getDevice(), e.getDeviceId(), true);
                return true;
            }
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent e) {
        if (web == null || (e.getSource() & InputDevice.SOURCE_JOYSTICK) != InputDevice.SOURCE_JOYSTICK || e.getAction() != MotionEvent.ACTION_MOVE) return super.dispatchGenericMotionEvent(e);
        InputDevice d = e.getDevice();
        // Stik kanan biasanya di sumbu Z dan RZ; sebagian stik lama memakai RX dan RY.
        boolean z = punya(d, MotionEvent.AXIS_Z) || !punya(d, MotionEvent.AXIS_RX);
        sumbu[0] = e.getAxisValue(MotionEvent.AXIS_X);
        sumbu[1] = e.getAxisValue(MotionEvent.AXIS_Y);
        sumbu[2] = e.getAxisValue(z ? MotionEvent.AXIS_Z : MotionEvent.AXIS_RX);
        sumbu[3] = e.getAxisValue(z ? MotionEvent.AXIS_RZ : MotionEvent.AXIS_RY);
        if (punya(d, MotionEvent.AXIS_LTRIGGER) || punya(d, MotionEvent.AXIS_BRAKE)) {
            tekan[6] = Math.max(e.getAxisValue(MotionEvent.AXIS_LTRIGGER), e.getAxisValue(MotionEvent.AXIS_BRAKE));
            tekan[7] = Math.max(e.getAxisValue(MotionEvent.AXIS_RTRIGGER), e.getAxisValue(MotionEvent.AXIS_GAS));
        }
        if (punya(d, MotionEvent.AXIS_HAT_X)) {
            float hx = e.getAxisValue(MotionEvent.AXIS_HAT_X);
            float hy = e.getAxisValue(MotionEvent.AXIS_HAT_Y);
            tekan[12] = hy < -0.5f ? 1 : 0;
            tekan[13] = hy > 0.5f ? 1 : 0;
            tekan[14] = hx < -0.5f ? 1 : 0;
            tekan[15] = hx > 0.5f ? 1 : 0;
        }
        kirim(d, e.getDeviceId(), false);
        return true;
    }

    private static boolean punya(InputDevice d, int sumbu) {
        return d != null && d.getMotionRange(sumbu, InputDevice.SOURCE_JOYSTICK) != null;
    }

    /** Kirim keadaan stik ke halaman: tombol segera, gerakan stik paling banyak sekali tiap bingkai layar. */
    private void kirim(InputDevice d, int id, boolean segera) {
        if (stik != id) {
            stik = id;
            namaStik = d == null ? "Stik" : String.format("%s (STANDARD GAMEPAD Vendor: %04x Product: %04x)", d.getName(), d.getVendorId(), d.getProductId());
        }
        if (segera) {
            tulis();
        } else if (!antre) {
            antre = true;
            Choreographer.getInstance().postFrameCallback(t -> {
                antre = false;
                tulis();
            });
        }
    }

    private void tulis() {
        if (web != null && stik != TANPA_STIK) web.evaluateJavascript("window.nusaStik&&nusaStik(" + JSONObject.quote(namaStik) + "," + Arrays.toString(sumbu) + "," + Arrays.toString(tekan) + ")", null);
    }

    @Override
    public void onInputDeviceAdded(int id) {}

    @Override
    public void onInputDeviceChanged(int id) {}

    @Override
    public void onInputDeviceRemoved(int id) {
        if (id != stik) return;
        stik = TANPA_STIK;
        Arrays.fill(sumbu, 0);
        Arrays.fill(tekan, 0);
        if (web != null) web.evaluateJavascript("window.nusaStik&&nusaStik(null,[],[])", null);
    }

    // ---- berkas game dan jembatan ----

    /** Melayani berkas dari dalam APK. Permintaan lain dijawab kosong, karena game ini tidak memerlukan internet. */
    private final class Berkas extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (ASAL.equals(u.getHost()) && u.getPath() != null) {
                try {
                    String j = jenis(u.getPath());
                    return new WebResourceResponse(j, j.startsWith("text/") ? "utf-8" : null, 200, "OK", Map.of("Cache-Control", "no-cache"), getAssets().open("web" + u.getPath()));
                } catch (IOException tidakAda) {
                    Log.w("LayangNusa", "berkas tidak ada: " + u.getPath());
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Map.of(), new ByteArrayInputStream(new byte[0]));
        }

        private String jenis(String p) {
            switch (p.substring(p.lastIndexOf('.') + 1)) {
                case "html": return "text/html";
                case "js": return "text/javascript";
                case "css": return "text/css";
                case "json": return "application/json";
                case "wasm": return "application/wasm";
                case "webp": return "image/webp";
                case "png": return "image/png";
                case "svg": return "image/svg+xml";
                case "woff2": return "font/woff2";
                default: return "application/octet-stream";
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !ASAL.equals(r.getUrl().getHost());
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // Sistem kehabisan memori: buka ulang dari simpanan terakhir, jangan biarkan aplikasinya mati.
            if (!isFinishing()) recreate();
            return true;
        }
    }

    private final class Jembatan {
        /** Simpan foto ke galeri, di album Layang Nusa. */
        @JavascriptInterface
        public boolean foto(String nama, String base64) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, nama);
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Layang Nusa");
            Uri u = getContentResolver().insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
            if (u == null) return false;
            try (OutputStream o = getContentResolver().openOutputStream(u)) {
                o.write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (IOException | IllegalArgumentException gagal) {
                getContentResolver().delete(u, null, null);
                return false;
            }
        }

        /** Getarkan stik yang sedang dipakai, bila bisa. */
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void getar(int ms, double kuat, double lemah) {
            InputDevice d = InputDevice.getDevice(stik);
            if (d == null) return;
            Vibrator v = Build.VERSION.SDK_INT >= 31 ? d.getVibratorManager().getDefaultVibrator() : d.getVibrator();
            int a = (int) Math.round(Math.max(kuat, lemah) * 255);
            if (a < 1 || ms < 1 || !v.hasVibrator()) return;
            v.vibrate(VibrationEffect.createOneShot(Math.min(ms, 2000), v.hasAmplitudeControl() ? Math.min(a, 255) : VibrationEffect.DEFAULT_AMPLITUDE));
        }
    }
}
