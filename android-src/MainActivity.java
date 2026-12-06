package org.gpibeirene.keluargabertumbuh;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlkitabLauncherPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
