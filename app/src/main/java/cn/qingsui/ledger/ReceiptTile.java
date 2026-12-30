package cn.qingsui.ledger;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.TileService;
import android.widget.Toast;

/** Explicit user action when a payment WebView does not announce any title or receipt fields. */
public final class ReceiptTile extends TileService {
    @Override public void onClick(){
        super.onClick();
        if(isLocked())return;
        Qingsui app=Qingsui.of(this);
        if(!ReceiptAccessibility.connected||!app.store.anyWallet()){
            Toast.makeText(this,"请先为微信或支付宝开启付款页辅助和详情确认",Toast.LENGTH_LONG).show();
            return;
        }
        Intent i=new Intent(this,ReviewHelperActivity.class).putExtra("manual",true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
        if(Build.VERSION.SDK_INT>=34)startActivityAndCollapse(PendingIntent.getActivity(this,903,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
        else collapseLegacy(i);
    }
    // Android 8–13 have no PendingIntent overload. Never called on Android 14 or later.
    @android.annotation.SuppressLint("StartActivityAndCollapseDeprecated")
    private void collapseLegacy(Intent intent){
        startActivityAndCollapse(intent);
    }
}
