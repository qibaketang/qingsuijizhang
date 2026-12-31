package cn.qingsui.ledger;

import cn.qingsui.ledger.ReceiptDiagnostics.Step;
import cn.qingsui.ledger.ReceiptDiagnostics.Trace;
import cn.qingsui.ledger.ReceiptDiagnostics.Entry;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.*;

public final class MainActivity extends Activity {
    private static final int OPEN_DOC=110, SAVE_DOC=111, FOLDER=112, VOICE=113, OCR=114, ALERTS=115;
    private Qingsui app;
    private WebView web;
    private volatile boolean ready;
    volatile boolean resumed;
    private Intent pending;
    private volatile long shareSequence;
    private String ticket;
    private volatile byte[] exportBytes;
    private String exportName;
    private FrameLayout frame;
    private boolean askedForNotifications;

    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        app=Qingsui.of(this);
        app.active=new WeakReference<>(this);
        setSecure(app.store.secure());
        frame=new FrameLayout(this);frame.setBackgroundColor(0xfff6f6f6);
        setContentView(frame);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,insets)->{
                Insets area=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(area.left,area.top,area.right,area.bottom);
                return WindowInsets.CONSUMED;
            });
            WindowInsetsController controller=getWindow().getInsetsController();
            if(controller!=null){
                int flags=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(flags,flags);
            }
        }
        if(state==null)pending=getIntent();
        loadUi();
    }
    void setSecure(boolean enabled){
        if(enabled)getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
    @SuppressLint("SetJavaScriptEnabled")
    private void loadUi(){
        web=new WebView(this);
        web.setBackgroundColor(0xfff6f6f6);
        OfflinePage.configure(web,()->{
            ready=false;frame.removeView(web);web.destroy();web=null;
            if(!isFinishing())loadUi();
        });
        web.addJavascriptInterface(new Bridge(),"Qingsui");
        frame.addView(web,new FrameLayout.LayoutParams(-1,-1));
        web.loadUrl(OfflinePage.ORIGIN+"index.html");
    }
    @Override protected void onResume(){
        super.onResume();
        resumed=true;app.active=new WeakReference<>(this);
        if(web!=null)web.onResume();
        if(ready)signal("resume");
        app.requestCheck();
    }
    @Override protected void onPause(){resumed=false;if(web!=null)web.onPause();super.onPause();}
    @Override protected void onDestroy(){
        ready=false;shareSequence++;
        if(app.active.get()==this)app.active.clear();
        if(web!=null){frame.removeView(web);web.removeJavascriptInterface("Qingsui");web.destroy();web=null;}
        super.onDestroy();
    }
    @Override public void onBackPressed(){
        if(web==null||!ready){moveTaskToBack(true);return;}
        web.evaluateJavascript("!!(window.goBack && window.goBack())",result->{if(!"true".equals(result))moveTaskToBack(true);});
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);setIntent(intent);
        if(!ready)pending=intent;else receive(intent);
    }
    private void receive(Intent intent){
        if(intent==null)return;
        String action=intent.getAction();
        if("cn.qingsui.ledger.OPEN".equals(action)){
            shareSequence++;
            String target=intent.getStringExtra("target");
            if("auto".equals(target)||"inbox".equals(target)||"edit".equals(target)||"home".equals(target))send(json("type","open","page",target));
        }else if(Intent.ACTION_SEND.equals(action)){
            long request=++shareSequence;
            String type=intent.getType();
            if(type!=null&&type.startsWith("image/")){
                if(!app.store.allowImage()){fail("请先在自动记账设置中开启截图识别");return;}
                Uri uri;
                try{uri=intent.getParcelableExtra(Intent.EXTRA_STREAM);}catch(RuntimeException e){fail("图片链接无效");return;}
                if(!safeUri(uri)){fail("请使用系统图库分享图片");return;}
                Toast.makeText(this,"正在本机识别付款截图",Toast.LENGTH_SHORT).show();
                app.receiptImages.execute(()->{
                    if(request!=shareSequence)return;
                    try{
                        String text=readReceipt(uri,Entry.SHARE);
                        runOnUiThread(()->{
                            if(request==shareSequence&&app.store.allowImage())
                                send(json("type","open","page","share","image",true,"text",text));
                        });
                    }catch(Exception ex){runOnUiThread(()->{if(request==shareSequence)fail(error(ex));});}
                    catch(OutOfMemoryError ex){runOnUiThread(()->{if(request==shareSequence)fail("图片过大，请裁剪到单笔账单后重试");});}
                });
            }else if("text/plain".equals(type)){
                CharSequence input=intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                if(input!=null)send(json("type","open","page","share","image",false,"text",input.subSequence(0,Math.min(input.length(),4000)).toString()));
            }
        }
    }
    private boolean safeUri(Uri uri){
        return uri!=null&&"content".equalsIgnoreCase(uri.getScheme())&&uri.getAuthority()!=null&&!uri.getAuthority().startsWith(getPackageName());
    }
    static JSONObject json(Object... pairs){
        JSONObject obj=new JSONObject();
        try{for(int i=0;i<pairs.length;i+=2)obj.put((String)pairs[i],pairs[i+1]==null?JSONObject.NULL:pairs[i+1]);}
        catch(JSONException ex){throw new IllegalArgumentException(ex);}
        return obj;
    }
    private void send(JSONObject e){
        runOnUiThread(()->{
            if(!ready||web==null||isDestroyed())return;
            String literal=e.toString().replace("\u2028","\\u2028").replace("\u2029","\\u2029");
            web.evaluateJavascript("window.nativeEvent&&window.nativeEvent("+literal+")",null);
        });
    }
    void signal(String type){send(json("type",type));}
    private void ok(String id,Object value){send(json("ticket",id,"value",value));}
    private void reject(String id,String error){send(json("ticket",id,"error",error));}
    private void fail(String message){send(json("type","error","message",message));}
    private String error(Exception e){
        String s=e.getMessage();
        if(e instanceof java.net.SocketTimeoutException)return "网络超时，请稍后重试";
        if(e instanceof java.net.UnknownHostException)return "无法连接云盘，请检查地址和网络";
        if(e instanceof SecurityException)return "未能访问所选内容，请检查授权";
        if(e instanceof ActivityNotFoundException)return "手机没有可用的系统服务，请改用手动输入";
        if(s!=null&&s.matches("(?s).*[\\u4E00-\\u9FFF].*")&&s.length()<150)return s;
        return "操作未完成，请检查所选文件、连接或系统服务";
    }
    private boolean settingContains(String setting,Class<?> kind){
        String data=Settings.Secure.getString(getContentResolver(),setting);
        if(data==null)return false;
        ComponentName target=new ComponentName(this,kind);
        for(String part:data.split(":"))if(target.equals(ComponentName.unflattenFromString(part)))return true;
        return false;
    }
    private JSONObject status(){
        NotificationManager nm=getSystemService(NotificationManager.class);
        PowerManager pm=getSystemService(PowerManager.class);
        boolean listener=Build.VERSION.SDK_INT>=27?nm.isNotificationListenerAccessGranted(new ComponentName(this,PaymentNotifications.class)):
                settingContains("enabled_notification_listeners",PaymentNotifications.class);
        return json("api",Build.VERSION.SDK_INT,"listener",listener,"connected",PaymentNotifications.connected,
            "access",settingContains(Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,ReceiptAccessibility.class),
            "screenConnected",ReceiptAccessibility.connected,"wxScreen",app.wxScreen,"wxNotification",app.wxNotification,
            "aliScreen",app.aliScreen,"aliNotification",app.aliNotification,"probeStatus",app.probeStatus,"hasDraft",app.hasWaiting(),"alerts",nm.areNotificationsEnabled(),
            "power",pm.isIgnoringBatteryOptimizations(getPackageName()),"folder",app.folder.location(),"watchAt",app.settings.getLong("watchAt",0),
            "cloudUrl",app.dav.url(),"cloudUser",app.dav.user(),"syncedAt",app.dav.syncedAt(),"issue",app.issue);
    }
    @androidx.annotation.RequiresApi(33)
    private void addReceiptTile(){
        try{
            StatusBarManager manager=getSystemService(StatusBarManager.class);
            manager.requestAddTileService(new ComponentName(this,ReceiptTile.class),"识别当前账单",
                android.graphics.drawable.Icon.createWithResource(this,R.drawable.ic_notification),getMainExecutor(),result->{
                    if(result==StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED||result==StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED)
                        Toast.makeText(this,"已添加，下拉快捷设置即可使用",Toast.LENGTH_SHORT).show();
                    else if(result!=StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_NOT_ADDED)
                        fail("请下拉快捷设置，点编辑并添加「识别当前账单」");
                });
        }catch(RuntimeException e){fail("请下拉快捷设置，点编辑并添加「识别当前账单」");}
    }
    private void openSettings(String page){
        Intent intent;
        switch(page){
            case "receiptTile":
                if(Build.VERSION.SDK_INT>=33)addReceiptTile();
                else fail("请下拉快捷设置，点编辑并添加「识别当前账单」");
                return;
            case "listener":intent=new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);break;
            case "access":intent=new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);break;
            case "power":intent=new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);break;
            case "alerts":
                if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED&&!askedForNotifications){
                    askedForNotifications=true;requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},ALERTS);return;
                }
                intent=new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName());break;
            default:intent=new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName()));
        }
        try{startActivity(intent);}catch(RuntimeException e){fail("无法直接打开，请在系统设置中手动选择青穗记账");}
    }
    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] results){
        super.onRequestPermissionsResult(requestCode,permissions,results);signal("resume");
    }
    private void launch(String op,JSONObject arg){
        String token=arg.optString("ticket");
        if(ticket!=null){reject(token,"请先完成上一次选择");return;}
        ticket=token;
        try{
            Intent intent;int code;
            if(op.equals("folder")){
                code=FOLDER;
                intent=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
            }else if(op.equals("voice")){
                code=VOICE;
                intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE,"zh-CN")
                    .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
                    .putExtra(RecognizerIntent.EXTRA_PROMPT,"说出收支，例如午餐十八块五");
            }else if(op.equals("save")){
                code=SAVE_DOC;
                exportBytes=Base64.decode(arg.getString("base64"),Base64.DEFAULT);
                exportName=arg.getString("name");
                intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(arg.getString("mime")).addCategory(Intent.CATEGORY_OPENABLE)
                        .putExtra(Intent.EXTRA_TITLE,exportName).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            }else{
                code=op.equals("ocr")?OCR:OPEN_DOC;
                String mime=code==OCR||"image/*".equals(arg.optString("accept"))?"image/*":"*/*";
                intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType(mime).addCategory(Intent.CATEGORY_OPENABLE)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
            startActivityForResult(intent,code);
        }catch(Exception ex){ticket=null;exportBytes=null;reject(token,error(ex));}
    }
    private String fileName(Uri uri){
        try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(c!=null&&c.moveToFirst())return c.getString(0);
        }catch(Exception ignored){}
        return "file";
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        String t=ticket;ticket=null;
        byte[] bytes=exportBytes;exportBytes=null;
        if(t==null)return;
        if(result!=RESULT_OK||data==null){reject(t,"已取消");return;}
        if(code==VOICE){
            ArrayList<String> results=data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if(results==null||results.isEmpty())reject(t,"没有识别到语音，请重试");
            else ok(t,results.get(0));return;
        }
        Uri uri=data.getData();
        if(!safeUri(uri)){reject(t,"请从系统文件选择器选择有效文件");return;}
        if(code==OCR)shareSequence++;
        (code==OCR?app.receiptImages:app.io).execute(()->{
            try{
                if(code==FOLDER){app.folder.grant(data);ok(t,true);}
                else if(code==SAVE_DOC){
                    try(OutputStream stream=getContentResolver().openOutputStream(uri,"wt")){
                        if(stream==null||bytes==null)throw new IOException("文件写入失败");
                        stream.write(bytes);stream.flush();
                    }
                    ok(t,true);
                }else if(code==OCR){
                    if(!app.store.allowImage())throw new IOException("截图识别已关闭");
                    ok(t,readReceipt(uri,Entry.IMAGE));
                }else if(code==OPEN_DOC){
                    try(InputStream stream=getContentResolver().openInputStream(uri)){
                        byte[] content=LedgerStore.readBounded(stream,32*1024*1024);
                        ok(t,json("name",fileName(uri),"base64",Base64.encodeToString(content,Base64.NO_WRAP)));
                    }
                }
            }catch(Exception ex){reject(t,error(ex));}
            catch(OutOfMemoryError ex){reject(t,code==OCR?"图片过大，请裁剪到单笔账单后重试":"文件过大，请尝试较小的文件");}
        });
    }
    private JSONObject receiptDiagnostics(String action)throws Exception{
        if(!"read".equals(action)){
            if(!resumed)throw new IOException("请在青穗前台操作");
            switch(action){
                case "start":app.diagnostics.start();break;
                case "stop":app.diagnostics.stop();break;
                case "clear":app.diagnostics.clear();break;
                default:throw new IOException("未知的诊断操作");
            }
            app.flushDiagnostics();
        }
        return app.diagnostics.report(ReceiptAccessibility.connected,PaymentNotifications.connected)
            .put("screenEnabled",app.store.active("access")).put("notificationEnabled",app.store.active("notifications"))
            .put("detailsEnabled",app.store.details())
            .put("version",getPackageManager().getPackageInfo(getPackageName(),0).versionName);
    }
    private String readReceipt(Uri uri,Entry entry)throws Exception{
        Trace trace=app.diagnostics.begin(ReceiptDiagnostics.Source.LOCAL,entry);
        try{
            String text=ReceiptOcr.read(this,uri);
            trace.mark(text.isEmpty()?Step.OCR_EMPTY:Step.OCR_OK);
            return text;
        }catch(Exception|OutOfMemoryError ex){trace.mark(Step.IMAGE_FAIL);throw ex;}
    }
    private final class Bridge {
        @JavascriptInterface public String call(String op,String serialized){
            try{
                JSONObject args=new JSONObject(serialized);
                Object value=true;
                switch(op){
                    case "read":return "{\"value\":"+app.store.snapshot()+"}";
                    case "write":
                        value=app.store.commit(args.getLong("rev"),args.getJSONObject("state"));
                        app.configure();break;
                    case "ready":
                        runOnUiThread(()->{ready=true;Intent event=pending;pending=null;signal("resume");receive(event);});
                        break;
                    case "status":value=status();break;
                    case "receiptDiagnostics":value=receiptDiagnostics(args.optString("action","read"));break;
                    case "receiptFormDiagnostic":
                        if(resumed&&app.diagnostics.active())app.diagnostics.form(args.optBoolean("priced"),
                            args.optBoolean("merchant"),args.optBoolean("time"),args.optBoolean("discount"),args.optBoolean("choices"));
                        break;
                    case "testOverlay":
                        if(!resumed||!ReceiptAccessibility.connected||!app.store.details())throw new IOException("请开启自动记账、读取付款结果页和详情确认，并连接系统辅助服务");
                        app.probeStatus("正在测试系统弹窗");
                        runOnUiThread(()->{if(resumed)ReceiptAccessibility.probe(app);});
                        break;
                    case "takeDraft":
                        if(!resumed)throw new IOException("请在青穗前台核对");
                        value=app.takeReview();break;
                    case "settings":runOnUiThread(()->openSettings(args.optString("page")));break;
                    case "pick":case "save":case "ocr":case "folder":case "voice":runOnUiThread(()->launch(op,args));break;
                    case "stopFolder":app.folder.revoke();break;
                    case "photo":value=app.store.photo(args.getString("id"));break;
                    case "storePhoto":app.store.storePhoto(args.getString("id"),args.getString("base64"));break;
                    case "disconnect":app.dav.disconnect();break;
                    case "syncMark":app.dav.mark();break;
                    case "cloud":
                        String t=args.getString("ticket");
                        app.io.execute(()->{try{ok(t,app.dav.perform(args));}catch(Exception ex){reject(t,error(ex));}});
                        break;
                    default:throw new IOException("不支持的操作");
                }
                return json("value",value).toString();
            }catch(Exception ex){return json("error",error(ex)).toString();}
        }
    }
}
