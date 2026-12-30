package cn.qingsui.ledger;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import java.io.InputStream;

/** Short-lived private host for the Android image picker and quick-settings tap. */
public final class ReviewHelperActivity extends Activity {
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        if(getIntent().getBooleanExtra("manual",false)){
            if(state==null)ReceiptAccessibility.requestManual(this);
            finish();return;
        }
        if(!getIntent().hasExtra("pick")){finish();return;}
        if(state!=null)return;
        try{
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*")
                .addCategory(Intent.CATEGORY_OPENABLE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),50);
        }catch(RuntimeException e){deliver(null);}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        Uri uri=data==null?null:data.getData();
        if(request!=50||result!=RESULT_OK||uri==null||!"content".equals(uri.getScheme())
            ||uri.getAuthority()==null||uri.getAuthority().startsWith(getPackageName())){deliver(null);return;}
        Qingsui app=Qingsui.of(this);
        app.io.execute(()->{
            try(InputStream in=getContentResolver().openInputStream(uri)){
                String bytes=Base64.encodeToString(LedgerStore.readBounded(in,24*1024*1024),Base64.NO_WRAP);
                app.main.post(()->deliver(bytes));
            }catch(Exception ex){app.main.post(()->deliver(null));}
        });
    }
    private void deliver(String value){
        ReceiptAccessibility.picked(getIntent().getStringExtra("pick"),value);
        finish();
    }
}
