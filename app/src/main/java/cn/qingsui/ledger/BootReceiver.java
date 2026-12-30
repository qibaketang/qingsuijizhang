package cn.qingsui.ledger;

import android.content.*;

public final class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context,Intent intent){
        if(intent==null||(!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())
                &&!Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())))return;
        Qingsui app=Qingsui.of(context);
        app.configure();
        PendingResult pending=goAsync();
        app.worker.execute(()->{try{app.check();}finally{pending.finish();}});
    }
}
