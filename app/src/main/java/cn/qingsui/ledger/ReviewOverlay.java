package cn.qingsui.ledger;

import android.content.*;
import android.content.pm.ApplicationInfo;
import android.graphics.*;
import android.os.Build;
import android.view.*;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.*;
import org.json.*;
import java.io.IOException;
import java.util.UUID;
import cn.qingsui.ledger.ReceiptDiagnostics.Step;
import cn.qingsui.ledger.ReceiptDiagnostics.Trace;

import static cn.qingsui.ledger.MainActivity.json;

/**
 * Local, focusable accessibility window. No outside touches pass through to a payment app.
 * An unsaved suggestion exists only in this session, never in a file or intent.
 */
final class ReviewOverlay {
    private final ReceiptAccessibility owner;
    private final Qingsui app;
    private final WindowManager manager;
    private final String pkg;
    private final JSONObject proposal;
    private final boolean diagnostic;
    private final Trace trace;
    private final String key=UUID.randomUUID().toString();
    private WebView web;
    private FrameLayout frame;
    private TextView loading;
    private void ready(){
        if(closed)return;
        if((owner.getApplicationInfo().flags&ApplicationInfo.FLAG_DEBUGGABLE)!=0)
            android.util.Log.i("QingsuiCheck","review_ready");
        app.main.removeCallbacks(timeout);
        if(loading!=null&&frame!=null)frame.removeView(loading);
        loading=null;
        trace.mark(Step.READY);
        if(diagnostic)app.probeStatus("测试弹窗已加载");
        else app.statusFor(app.store.sourceId(pkg),true,"已打开详情确认页");
    }
    private volatile boolean closed;
    private String ticket;
    private final Runnable timeout=this::failed;
    void failed(){
        if(closed)return;
        close(Step.LOAD_FAILED);
        if(diagnostic)app.probeStatus("弹窗未加载，请检查系统辅助服务和 WebView");
        else app.offerReview(pkg,proposal);
        message(diagnostic?"系统弹窗测试未完成":"请回到青穗的自动记账页核对");
    }
    private final Runnable expire=this::close;
    ReviewOverlay(ReceiptAccessibility service,String source,JSONObject review,Trace trace){
        this.trace=trace;
        owner=service;app=Qingsui.of(service);pkg=source;proposal=review;
        diagnostic=source.equals(service.getPackageName())&&review.optBoolean("diagnostic");
        manager=service.getSystemService(WindowManager.class);
    }
    void show(){
        WebView view=new WebView(owner){
            @Override public boolean dispatchKeyEvent(KeyEvent e){
                if(e.getKeyCode()==KeyEvent.KEYCODE_BACK){
                    if(e.getAction()==KeyEvent.ACTION_UP)back();
                    return true;
                }
                return super.dispatchKeyEvent(e);
            }
        };
        web=view;
        view.setBackgroundColor(Color.TRANSPARENT);
        OfflinePage.configure(view,this::failed);
        view.addJavascriptInterface(new Bridge(),"ReviewHost");
        WindowManager.LayoutParams params=new WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_DIM_BEHIND,PixelFormat.TRANSLUCENT);
        // Debug fixture captures are only enabled in a debuggable build with privacy mode off.
        if((owner.getApplicationInfo().flags&ApplicationInfo.FLAG_DEBUGGABLE)==0||app.store.secure())
            params.flags|=WindowManager.LayoutParams.FLAG_SECURE;
        params.dimAmount=.11f;
        params.setTitle("青穗记账 · 核对账单");
        params.gravity=Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL;
        params.softInputMode=WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE|WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN;
        frame=new FrameLayout(owner);
        frame.setBackgroundColor(Color.TRANSPARENT);
        frame.setOnClickListener(v->close());
        frame.addView(view,new FrameLayout.LayoutParams(-1,-1));
        if(Build.VERSION.SDK_INT>=30){
            // Accessibility windows may cover Android's three-button navigation region.
            // Reserve it explicitly so the confirm buttons never trigger Back or Recents.
            params.setFitInsetsTypes(0);
            int bars=WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout();
            Insets initial=manager.getCurrentWindowMetrics().getWindowInsets().getInsetsIgnoringVisibility(bars);
            frame.setPadding(initial.left,initial.top,initial.right,initial.bottom);
            frame.setOnApplyWindowInsetsListener((host,insets)->{
                Insets mask=insets.getInsets(bars|WindowInsets.Type.ime());
                host.setPadding(Math.max(initial.left,mask.left),Math.max(initial.top,mask.top),
                        Math.max(initial.right,mask.right),Math.max(initial.bottom,mask.bottom));
                return WindowInsets.CONSUMED;
            });
        }else{
            frame.setFitsSystemWindows(true);
        }
        // A cold WebView can take a moment to draw on older devices.
        float density=owner.getResources().getDisplayMetrics().density;
        loading=new TextView(owner);
        loading.setText("青穗记账  ·  正在打开核对页…");
        loading.setTextSize(15);loading.setTextColor(0xff266651);
        int gap=Math.round(16*density);
        loading.setPadding(gap,gap, gap,gap);
        android.graphics.drawable.GradientDrawable panel=new android.graphics.drawable.GradientDrawable();
        panel.setCornerRadius(gap);panel.setColor(Color.WHITE);
        loading.setBackground(panel);
        loading.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams feedback=new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER_HORIZONTAL|Gravity.BOTTOM);
        feedback.bottomMargin=gap*2;
        frame.addView(loading,feedback);
        manager.addView(frame,params);
        view.setFocusableInTouchMode(true);
        view.requestFocus();
        app.main.postDelayed(timeout,8500);
        app.main.postDelayed(expire,10*60*1000L);
        view.loadUrl(OfflinePage.ORIGIN+"receipt.html");
    }
    void stateChanged(){
        if(!closed&&web!=null)web.evaluateJavascript("window.nativeEvent && window.nativeEvent({type:'state'})",null);
    }
    boolean showing(){return !closed&&ticket==null&&frame!=null&&frame.getVisibility()==View.VISIBLE;}
    boolean allowed(){return !closed&&(diagnostic||app.store.accepts(pkg,"access"))&&app.store.details();}
    boolean testWindow(){return diagnostic;}
    void close(){close(Step.CLOSED);}
    private void close(Step outcome){
        if(closed)return;
        closed=true;loading=null;
        app.main.removeCallbacks(timeout);app.main.removeCallbacks(expire);
        if(web!=null){
            if(frame!=null){
                try{manager.removeViewImmediate(frame);}catch(RuntimeException ignored){outcome=Step.CLOSE_FAILED;}
                frame.removeView(web);frame=null;
            }
            web.removeJavascriptInterface("ReviewHost");
            web.destroy();web=null;
        }
        trace.mark(outcome);
        owner.dismissed(this);
    }
    private void message(String text){Toast.makeText(owner,text,Toast.LENGTH_SHORT).show();}
    private void back(){
        if(web!=null)web.evaluateJavascript("!!(window.goBack && window.goBack())",r->{if(!"true".equals(r))close();});
    }
    private void pick(String token){
        if(!allowed()||ticket!=null)return;
        ticket=token;
        try{
            frame.setVisibility(View.GONE);
            owner.startActivity(new Intent(owner,ReviewHelperActivity.class)
                .putExtra("pick",key).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS));
        }catch(RuntimeException e){picked(key,null);}
    }
    void picked(String target,String value){
        if(closed||ticket==null||!key.equals(target))return;
        if(!allowed()){close();return;}
        String token=ticket;ticket=null;
        frame.setVisibility(View.VISIBLE);web.requestFocus();
        JSONObject reply=value==null?json("ticket",token,"error","已取消"):json("ticket",token,"value",json("name","receipt.jpg","base64",value));
        web.evaluateJavascript("window.nativeEvent&&window.nativeEvent("+reply+")",null);
    }
    private final class Bridge {
        @JavascriptInterface public String call(String op,String input){
            try{
                if(closed)throw new IOException("账单窗口已关闭");
                JSONObject args=new JSONObject(input);
                Object value=true;
                switch(op){
                    case "closeReview":
                        boolean saved=!diagnostic&&args.optBoolean("saved");
                        trace.mark(saved?Step.SAVE_REQUEST:Step.CLOSE_REQUEST);
                        app.main.post(()->{
                            close(saved?Step.SAVED:Step.CANCELLED);
                            if(diagnostic)app.probeStatus("测试成功，已关闭示例，未写入账本");
                            else app.statusFor(app.store.sourceId(pkg),true,saved?"已确认入账":"已关闭核对页，未新增账单");
                            if(saved)message("已添加到账本");
                        });
                        break;
                    case "ready":app.main.post(ReviewOverlay.this::ready);break;
                    case "review":value=proposal;break;
                    case "read":return "{\"value\":"+app.store.snapshot()+"}";
                    case "write":
                        if(diagnostic)throw new IOException("测试不会写入账本");
                        if(!allowed())throw new IOException("付款页辅助识别已关闭");
                        value=app.store.commit(args.getLong("rev"),args.getJSONObject("state"));
                        app.configure();app.emitState();
                        break;
                    case "photo":value=app.store.photo(args.getString("id"));break;
                    case "storePhoto":if(diagnostic)throw new IOException("测试不保存附件");app.store.storePhoto(args.getString("id"),args.getString("base64"));break;
                    case "pick":if(diagnostic)throw new IOException("测试不保存附件");app.main.post(()->pick(args.optString("ticket")));break;
                    default:throw new IOException("核对窗口不支持该操作");
                }
                return json("value",value).toString();
            }catch(Exception e){
                return json("error",e instanceof IOException?e.getMessage():"没能保存这笔账，请重新核对").toString();
            }
        }
    }
}
