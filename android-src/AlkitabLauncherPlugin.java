package org.gpibeirene.keluargabertumbuh;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Membuka pasal tertentu di aplikasi Alkitab (Yuku) yang terpasang di HP,
 * memakai intent resmi "yuku.alkitab.action.VIEW" dengan extra integer "ari".
 * Teks TB tampil di aplikasi Alkitab itu sendiri (bisa offline); aplikasi ini tidak menyimpan teksnya.
 * Panduan: github.com/yukuku/androidbible/blob/develop/docs/developer/opening-verses.md
 */
@CapacitorPlugin(name = "AlkitabLauncher")
public class AlkitabLauncherPlugin extends Plugin {
    private static final String ACTION = "yuku.alkitab.action.VIEW";
    private static final String[] PACKAGES = { "yuku.alkitab", "org.sabda.alkitab", "yuku.alkitab.kjv" };

    private String findPackage() {
        PackageManager pm = getContext().getPackageManager();
        for (String p : PACKAGES) {
            Intent i = new Intent(ACTION);
            i.setPackage(p);
            if (!pm.queryIntentActivities(i, 0).isEmpty()) return p;
        }
        return null;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        String pkg = findPackage();
        JSObject r = new JSObject();
        r.put("available", pkg != null);
        r.put("package", pkg);
        call.resolve(r);
    }

    @PluginMethod
    public void open(PluginCall call) {
        Integer ari = call.getInt("ari");
        if (ari == null) {
            call.reject("Parameter ari wajib diisi.");
            return;
        }
        String pkg = findPackage();
        if (pkg == null) {
            call.reject("Aplikasi Alkitab belum terpasang.", "NOT_INSTALLED");
            return;
        }
        Intent i = new Intent(ACTION);
        i.setPackage(pkg);
        i.putExtra("ari", ari.intValue());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getActivity().startActivity(i);
            JSObject r = new JSObject();
            r.put("package", pkg);
            call.resolve(r);
        } catch (ActivityNotFoundException e) {
            call.reject("Aplikasi Alkitab belum terpasang.", "NOT_INSTALLED");
        }
    }
}
