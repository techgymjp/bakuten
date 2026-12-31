package jp.techgym.bakuten;

import android.net.Uri;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Locale;

/** 「目を閉じて」の声と、シェアする画像の受け渡し。WebView には読み上げの機能がないため、端末の機能を使う */
@CapacitorPlugin(name = "Bakuten")
public class BakutenPlugin extends Plugin {
    private TextToSpeech tts;
    private volatile boolean canSpeak;

    @Override
    public void load() {
        tts = new TextToSpeech(getContext(), r -> canSpeak = r == TextToSpeech.SUCCESS);
    }

    @PluginMethod
    public void say(PluginCall call) {
        if (canSpeak && tts.setLanguage(Locale.forLanguageTag(call.getString("lang", "en"))) >= TextToSpeech.LANG_AVAILABLE) {
            tts.setSpeechRate(call.getFloat("rate", 1f));
            tts.speak(call.getString("text", ""), TextToSpeech.QUEUE_FLUSH, null, "cue");
        }
        call.resolve();
    }

    @PluginMethod
    public void hush(PluginCall call) {
        if (canSpeak) tts.stop();
        call.resolve();
    }

    /** 絵を一時ファイルに置き、@capacitor/share に渡す場所を返す */
    @PluginMethod
    public void picture(PluginCall call) {
        File f = new File(getContext().getCacheDir(), "bakuten.jpg");
        try (FileOutputStream o = new FileOutputStream(f)) {
            o.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
        } catch (IOException | IllegalArgumentException e) {
            call.reject(e.getMessage());
            return;
        }
        JSObject r = new JSObject();
        r.put("uri", Uri.fromFile(f).toString());
        call.resolve(r);
    }

    @Override
    protected void handleOnPause() {
        if (canSpeak) tts.stop();
    }

    @Override
    protected void handleOnDestroy() {
        tts.shutdown();
    }
}
