package com.greymiller.dwr;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "RaidApp")
public class RaidAppPlugin extends Plugin {

    @PluginMethod
    public void getCutout(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(getBridge().getWebView());
            Insets cutout = insets != null ? insets.getInsets(WindowInsetsCompat.Type.displayCutout()) : Insets.NONE;
            float density = getActivity().getResources().getDisplayMetrics().density;
            JSObject result = new JSObject();
            result.put("top", cutout.top / density);
            result.put("right", cutout.right / density);
            result.put("bottom", cutout.bottom / density);
            result.put("left", cutout.left / density);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void exit(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            call.resolve();
            getActivity().finishAndRemoveTask();
        });
    }
}
