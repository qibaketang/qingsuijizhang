package cn.qingsui.ledger;

import cn.qingsui.ledger.ReceiptDiagnostics.Entry;
import cn.qingsui.ledger.ReceiptDiagnostics.Source;
import cn.qingsui.ledger.ReceiptDiagnostics.Step;
import cn.qingsui.ledger.ReceiptDiagnostics.Trace;
import android.accessibilityservice.*;
import android.app.KeyguardManager;
import android.content.*;
import android.graphics.*;
import android.hardware.HardwareBuffer;
import android.os.*;
import android.view.Display;
import android.view.accessibility.*;
import android.widget.Toast;
import org.json.JSONObject;
import java.lang.ref.WeakReference;
import java.util.*;

/** Read-only payment event service. No gestures, view actions, input or continuous screen polling. */
public final class ReceiptAccessibility extends AccessibilityService {
    static volatile boolean connected;
    private static WeakReference<ReceiptAccessibility> service=new WeakReference<>(null);
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final ReceiptGate gate=new ReceiptGate();
    private final Runnable read=this::inspect;
    private final Runnable checkOwner=this::checkOwnerWindow;
    private ReviewOverlay overlay;
    private static void diag(String stage){
        // Fixed outcomes only. No text, amounts, window IDs or receipt data.
        android.util.Log.i("QingsuiCheck",stage);
    }
    private boolean windowActive(int id){
        if(id<0)return false;
        boolean active=false;
        try{
            for(AccessibilityWindowInfo info:getWindows())try{
                if(info.getId()==id&&info.getType()==AccessibilityWindowInfo.TYPE_APPLICATION&&
                        (info.isActive()||info.isFocused()))active=true;
            }finally{info.recycle();}
        }catch(RuntimeException ignored){}
        return active;
    }
    private long scheduled=-1,settleEpoch=-1,blockUntil,imageEpoch=-1,retryEpoch=-1;
    private long proposalEpoch=-1;
    private long blankWaitEpoch=-1,blankCaptureEpoch=-1;
    private int proposalKey;
    private ReceiptGate.Snapshot proposalSnapshot;
    // A handle belongs to one visit. Async callbacks retain that handle even
    // if the same WebView has already navigated to another bill.
    private Trace trace=Trace.OFF;
    private long lastUnarmed=-1;
    private final Set<String> seenWallets=new HashSet<>();
    private boolean registered,manualPending;
    private final BroadcastReceiver closeReceiver=new BroadcastReceiver(){
        @Override public void onReceive(Context c,Intent i){
            if(Intent.ACTION_SCREEN_OFF.equals(i.getAction())){
                handler.removeCallbacks(read);scheduled=-1;
                if(overlay!=null)overlay.close();
                if(!gate.closed())gate.clear();
            }
            else if(overlay!=null)overlay.close();
        }
    };
    @Override protected void onServiceConnected(){
        service=new WeakReference<>(this);connected=true;
        if(!registered){
            IntentFilter f=new IntentFilter(Intent.ACTION_SCREEN_OFF);f.addAction(Intent.ACTION_CLOSE_SYSTEM_DIALOGS);
            androidx.core.content.ContextCompat.registerReceiver(this,closeReceiver,f,androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED);
            registered=true;
        }
        Qingsui.of(this).diagnostics.begin(Source.LOCAL,Entry.SERVICE).mark(Step.ACCESS_ON);
        refresh();Qingsui.of(this).emitState();
    }
    static void refresh(){
        ReceiptAccessibility current=service.get();
        if(current==null)return;
        try{
            if(current.overlay!=null&&!current.overlay.allowed())current.overlay.close();
            AccessibilityServiceInfo info=current.getServiceInfo();
            if(info!=null){
                String[] pkgs=Qingsui.of(current).store.screenPackages();
                if(!Arrays.equals(pkgs,info.packageNames)){
                    info.packageNames=pkgs;current.setServiceInfo(info);
                    current.gate.clear();
                }
            }
        }catch(RuntimeException ignored){}
    }
    private boolean unlocked(){
        return getSystemService(PowerManager.class).isInteractive()&&!getSystemService(KeyguardManager.class).isKeyguardLocked();
    }
    static void requestManual(Context context){
        ReceiptAccessibility c=service.get();
        if(c==null){Toast.makeText(context,"请先在系统中开启青穗付款页辅助",Toast.LENGTH_SHORT).show();return;}
        c.manualPending=true;
        c.handler.removeCallbacks(c.read);
        c.handler.postDelayed(c::manual,650);
    }
    private void manual(){
        manualPending=false;
        if(!unlocked()||overlay!=null)return;
        AccessibilityNodeInfo root=null;
        try{
            root=getRootInActiveWindow();
            String pkg=root!=null&&root.getPackageName()!=null?root.getPackageName().toString():"";
            LedgerStore store=Qingsui.of(this).store;
            if(!store.accepts(pkg,"access")||!store.wallet(pkg)||!store.details()){
                message("请先打开微信或支付宝的单笔账单详情");return;
            }
            trace=Qingsui.of(this).diagnostics.begin(Source.of(store.sourceId(pkg)),Entry.TILE);
            gate.manual(pkg,root.getWindowId(),SystemClock.uptimeMillis());
            inspect();
        }catch(RuntimeException e){message("请回到单笔账单后再试");}
        finally{if(root!=null)root.recycle();}
    }
    private void message(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
    static void known(String pkg,long visit){
        ReceiptAccessibility c=service.get();
        if(c==null||c.overlay!=null||!c.current(pkg,visit))return;
        if(c.gate.isManual()||Qingsui.of(c).store.alerts()&&c.stillOnReceipt(pkg,visit,Trace.OFF)
                &&c.gate.allowProposal(c.proposalKey))c.message("青穗记账 · 这笔已入账，无需重复添加");
    }
    static void booked(String pkg,long visit,JSONObject candidate){
        ReceiptAccessibility c=service.get();
        if(c==null||c.overlay!=null||!c.current(pkg,visit))return;
        LedgerStore store=Qingsui.of(c).store;
        if(!store.alerts()||!store.details())return;
        String what="青穗已记账";
        if(!store.hideAmounts()){
            long cents=candidate.optLong("cents");
            what+=("in".equals(candidate.optString("type"))?" · 收入 ":" · 支出 ")+
                String.format(Locale.CHINA,"¥%,d.%02d",cents/100,cents%100);
        }
        c.message(what);
    }
    static void probe(Qingsui app){
        ReceiptAccessibility c=service.get();
        if(c==null||!c.unlocked()||!app.store.details()){app.probeStatus("请先连接系统辅助服务并开启详情确认");return;}
        if(c.overlay!=null){app.probeStatus("请先关闭正在核对的账单");return;}
        JSONObject example=MainActivity.json("id","demo","diagnostic",true,"type","out","merchant","弹窗自检示例",
                "source","青穗记账","note","测试不会保存","cents",1280,"category","食品餐饮","book","daily",
                "date",java.time.LocalDate.now().toString(),"time","12:00","channel","screen","at",System.currentTimeMillis());
        c.handler.removeCallbacks(c.read);c.scheduled=-1;c.gate.clear();
        c.show(c.getPackageName(),example,app.diagnostics.begin(Source.LOCAL,Entry.TEST));
    }
    static void present(Qingsui app,String pkg,long visit,JSONObject review,Trace trace){
        ReceiptAccessibility c=service.get();
        if(!app.store.details()||!app.store.accepts(pkg,"access")){trace.mark(Step.DISABLED);return;}
        if(c!=null&&!c.unlocked()){trace.mark(Step.LOCKED);return;}
        if(c!=null&&c.overlay!=null){trace.mark(Step.BUSY);return;}
        // A newer visit supersedes the old one. Do not queue the previous
        // receipt as a fallback after the user has opened a different one.
        if(c!=null&&visit!=c.gate.token()){trace.mark(Step.SUPERSEDED);return;}
        if(c==null){
            trace.mark(Step.ACCESS_OFF);app.offerReview(pkg,review);return;
        }
        boolean here=c.current(pkg,visit);
        if(!here||!c.stillOnReceipt(pkg,visit,trace)){
            trace.mark(here?Step.RECHECK:Step.CHANGED);
            app.statusFor(app.store.sourceId(pkg),true,"已离开这笔交易，已取消弹窗");return;
        }
        int key=java.util.Objects.hash(review.optString("order"),review.optString("type"),review.optLong("cents"),
            review.optString("merchant"),review.optBoolean("dated")?review.optString("date"):"",
            review.optBoolean("clocked")?review.optString("time"):"");
        if(c.gate.allowProposal(key))c.show(pkg,review,trace);
        else trace.mark(Step.SAME);
    }
    // One foreground check before presenting. The same WebView window may
    // have returned to a list or navigated elsewhere without changing its ID.
    private boolean stillOnReceipt(String pkg,long visit,Trace attempt){
        if(gate.isManual())return true;
        AccessibilityNodeInfo root=null;
        try{
            root=getRootInActiveWindow();
            if(!fits(root,pkg))return false;
            Fields f=new Fields();collect(root,f,0);
            if(f.blocked||f.password||f.chat)return false;
            String text=String.join("\n",f.values);
            if(!ReceiptGate.settled(text)||ReceiptGate.overview(text))return false;
            boolean linked=Qingsui.of(this).store.wallet(pkg)&&
                (ReceiptGate.linkedReceipt(text)||ReceiptGate.discountReview(text));
            if(!linked&&ReceiptGate.blocked(text))return false;
            if(!sameProposal(visit,text)){
                attempt.mark(Step.IDENTITY);return false;
            }
            if(visit==blankCaptureEpoch)return Qingsui.of(this).store.blankWechatAssist(pkg)
                &&!f.editable&&!f.checkout&&text.isEmpty();
            if(visit==imageEpoch)return !f.editable&&(!f.checkout||linked);
            return !gate.automaticScene(text,linked,SystemClock.uptimeMillis()).isEmpty();
        }catch(RuntimeException ignored){return false;}
        finally{if(root!=null)root.recycle();}
    }
    private void rememberProposal(long epoch,String raw){
        proposalEpoch=epoch;
        proposalKey=ReceiptGate.identity(raw);
        proposalSnapshot=new ReceiptGate.Snapshot(raw);
    }
    private boolean sameProposal(long visit,String text){
        // OCR-only visits may have no accessible text snapshot. Their own
        // foreground, visit and image-consent checks still apply.
        return visit!=proposalEpoch||proposalSnapshot==null||proposalSnapshot.continues(text);
    }
    private void submit(String pkg,String raw,long epoch,String hint){
        rememberProposal(epoch,raw);
        Qingsui.of(this).accept(pkg,raw,"screen",System.currentTimeMillis(),hint,"",epoch,trace);
    }
    private void show(String pkg,JSONObject review,Trace attempt){
        Qingsui app=Qingsui.of(this);
        try{
            overlay=new ReviewOverlay(this,pkg,review,attempt);
            overlay.show();attempt.mark(Step.SHOW);diag("review_shown");
            handler.postDelayed(checkOwner,800);
        }catch(RuntimeException e){
            attempt.mark(Step.CREATE_FAILED);
            if(overlay!=null)overlay.failed();
            else if(review.optBoolean("diagnostic"))app.probeStatus("系统未能创建弹窗，请重新连接辅助服务");
            else app.offerReview(pkg,review);
        }
    }
    static void notifyChange(){
        ReceiptAccessibility c=service.get();
        if(c!=null&&c.overlay!=null)c.overlay.stateChanged();
    }
    void dismissed(ReviewOverlay view){
        if(view==overlay){
            handler.removeCallbacks(checkOwner);
            overlay=null;blockUntil=SystemClock.uptimeMillis()+400;
        }
    }
    // Window IDs only. This never reads page content or performs detection.
    // Some vendor ROMs omit window-removal events when a WebView finishes.
    private void checkOwnerWindow(){
        if(overlay==null)return;
        if(!unlocked()){overlay.close();return;}
        if(!overlay.testWindow()&&overlay.showing()&&gate.window()>=0){
            try{
                List<AccessibilityWindowInfo> windows=getWindows();
                boolean found=false,hasApp=false;
                for(AccessibilityWindowInfo info:windows)try{
                    if(info.getType()==AccessibilityWindowInfo.TYPE_APPLICATION)hasApp=true;
                    if(info.getId()==gate.window())found=true;
                }finally{info.recycle();}
                if(hasApp&&!found){overlay.close();return;}
            }catch(RuntimeException ignored){}
        }
        handler.postDelayed(checkOwner,1100);
    }
    static void picked(String key,String value){
        ReceiptAccessibility c=service.get();
        if(c!=null&&c.overlay!=null)c.overlay.picked(key,value);
    }
    @Override public void onAccessibilityEvent(AccessibilityEvent event){
        if(event==null)return;
        if(event.getEventType()==AccessibilityEvent.TYPE_WINDOWS_CHANGED){
            if(Build.VERSION.SDK_INT>=28&&overlay!=null&&overlay.showing()&&event.getWindowId()==gate.window()&&
                    (event.getWindowChanges()&AccessibilityEvent.WINDOWS_CHANGE_REMOVED)!=0)overlay.close();
            return;
        }
        if(event.getPackageName()==null||event.isPassword()||overlay!=null||manualPending)return;
        String pkg=event.getPackageName().toString();
        Qingsui app=Qingsui.of(this);
        if(!app.store.accepts(pkg,"access"))return;
        if(app.store.wallet(pkg)&&seenWallets.add(pkg))app.statusFor(app.store.sourceId(pkg),true,"已收到窗口事件，尚未识别到单笔交易");
        int type=event.getEventType();
        boolean click=type==AccessibilityEvent.TYPE_VIEW_CLICKED;
        boolean state=type==AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED;
        long now=SystemClock.uptimeMillis();
        String activity=state&&event.getClassName()!=null?event.getClassName().toString():"";
        if(state&&app.store.wallet(pkg)){
            if("wx".equals(app.store.sourceId(pkg)))diag(activity.endsWith(".MMWebViewUI")?"web_transition":"window_transition");
            else diag(activity.contains("XRiverActivity")?"ali_web":"ali_window");
        }
        String cue="";
        // No source request, typing event, or free-form content scan here. A WebView
        // title may arrive as either a text item or an accessibility description.
        for(CharSequence item:event.getText()){
            if(item==null||item.length()>100)continue;
            String value=item.toString().trim();
            if(ReceiptGate.title(value)){cue=value;break;}
            if((click||state)&&cue.isEmpty())cue=value;
        }
        CharSequence description=event.getContentDescription();
        if(description!=null&&description.length()<=100){
            String value=description.toString().trim();
            if(ReceiptGate.title(value)||cue.isEmpty()&&(click||state))cue=value;
        }
        if(click&&ReceiptGate.selectedDetail(cue)&&(getApplicationInfo().flags&android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0)
            diag("fixture_detail_click");
        if(now<blockUntil&&!click&&!state&&!ReceiptGate.title(cue))return;
        long prior=gate.token();
        boolean checking=gate.signal(pkg,event.getWindowId(),activity,state,click,cue,now)||
            type==AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED&&
            (event.getContentChangeTypes()&AccessibilityEvent.CONTENT_CHANGE_TYPE_SUBTREE)!=0&&gate.loaded(now);
        if(app.diagnostics.active()){
            Entry entry=click?Entry.CLICK:state?Entry.WINDOW:Entry.CONTENT;
            if(checking&&(prior!=gate.token()||!trace.live())){
                if(prior!=gate.token()&&scheduled==prior)trace.mark(Step.SUPERSEDED);
                lastUnarmed=gate.token();
                trace=app.diagnostics.begin(Source.of(app.store.sourceId(pkg)),entry);
            }else if(!checking&&(state||click||lastUnarmed!=prior)){
                // Ignore repeated content churn after this visit has ended.
                lastUnarmed=prior;
                app.diagnostics.begin(Source.of(app.store.sourceId(pkg)),entry).mark(gate.inactiveReason(now));
            }
        }
        if(checking&&scheduled!=gate.token())schedule(click?300:180);
    }
    private void schedule(long delay){
        handler.removeCallbacks(read);scheduled=gate.token();handler.postDelayed(read,delay);
    }
    private boolean fits(AccessibilityNodeInfo root,String pkg){
        return root!=null&&root.getPackageName()!=null&&pkg.contentEquals(root.getPackageName())&&
            (gate.window()<0||root.getWindowId()==gate.window());
    }
    private boolean current(String pkg,long epoch){
        if(gate.token()!=epoch||!gate.pkg().equals(pkg)||!Qingsui.of(this).store.accepts(pkg,"access")||!unlocked())return false;
        AccessibilityNodeInfo root=null;
        try{root=getRootInActiveWindow();return fits(root,pkg)||root==null&&gate.isManual()&&Build.VERSION.SDK_INT>=34&&windowActive(gate.window());}
        catch(RuntimeException e){return false;}
        finally{if(root!=null)root.recycle();}
    }
    private void again(){
        if(gate.canCheck(SystemClock.uptimeMillis()))schedule(650);
    }
    private void inspect(){
        scheduled=-1;
        long uptime=SystemClock.uptimeMillis(),epoch=gate.token();
        if(overlay!=null){trace.mark(Step.BUSY);return;}
        if(!unlocked()){trace.mark(Step.LOCKED);return;}
        if(!gate.startCheck(uptime)){trace.mark(gate.inactiveReason(uptime));return;}
        Qingsui app=Qingsui.of(this);
        String pkg=gate.pkg();
        if(!app.store.accepts(pkg,"access")){trace.mark(Step.DISABLED);return;}
        boolean wallet=app.store.wallet(pkg),manual=gate.isManual();
        AccessibilityNodeInfo root=null;
        try{
            root=getRootInActiveWindow();
            if(root==null||!pkg.equals(String.valueOf(root.getPackageName()))){
                trace.mark(root==null?Step.NO_ROOT:Step.CHANGED);
                if(wallet&&root==null&&gate.blankWebView()&&windowActive(gate.window())&&!manual&&
                        (!gate.canCheck(uptime)||settleEpoch==epoch)){
                    diag("web_no_root");
                }
                if(root==null&&gate.blankWebView()&&settleEpoch!=epoch&&gate.canCheck(uptime)){
                    settleEpoch=epoch;schedule(250);return;
                }
                if(manual)message("当前页面已切换，请回到单笔账单再试");
                again();return;
            }
            gate.bindRoot(root.getWindowId());
            Fields fields=new Fields();
            collect(root,fields,0);
            String raw=String.join("\n",fields.values);
            if(!fields.blocked&&!fields.password&&!fields.chat&&!fields.editable)
                ReceiptGate.observe(trace,fields.nodes,raw);
            if(fields.checkout&&!fields.chat&&!manual)gate.waitForResult(uptime);
            // XRiver can expose both the complete transaction and a button
            // back to the statement. Decide once, after reading the labels.
            boolean linked=wallet&&ReceiptGate.linkedReceipt(raw);
            boolean discount=wallet&&!fields.blocked&&!fields.chat&&!fields.password&&!fields.editable&&
                !fields.checkout&&ReceiptGate.discountReview(raw);
            if(discount&&!linked&&ReceiptGate.blocked(raw)&&app.store.details()){
                if(!manual&&settleEpoch!=epoch&&gate.canCheck(uptime)){
                    settleEpoch=epoch;trace.mark(Step.WAIT);schedule(280);return;
                }
                gate.consume("detail");
                // A missing title needs an independent check of the total
                // in the parser. Never let this become a live payment.
                trace.mark(Step.DETAIL);
                submit(pkg,raw,epoch,manual?"picked":"breakdown");
                return;
            }
            if(fields.blocked||fields.password||fields.chat||ReceiptGate.blocked(raw)&&!linked){
                trace.mark(fields.blocked||fields.password||fields.chat?Step.PRIVATE:fields.list?Step.LIST:Step.WEAK);
                if(fields.list&&!fields.blocked&&!fields.password&&!fields.chat&&!manual){
                    gate.observedList();
                    if(gate.canCheck(uptime))again();
                    else if(wallet){
                        diag("list_skipped");
                        app.statusFor(app.store.sourceId(pkg),true,"检测到账单列表，请打开一笔交易的详情");
                    }
                }
                if(manual)message("未识别，请打开单笔账单详情");
                return;
            }
            if(wallet&&fields.editable&&!gate.hasCue()&&!raw.matches("(?s).*(?:账单详情|交易详情|当前状态|交易单号|付款方式).*")){trace.mark(Step.PRIVATE);return;}
            String scene=gate.automaticScene(raw,linked,uptime);
            if(scene.isEmpty()){
                if(ReceiptGate.overview(raw)||!ReceiptGate.settled(raw)){
                    trace.mark(ReceiptGate.overview(raw)?Step.LIST:Step.UNSETTLED);
                    if(gate.paymentArmed(uptime))again();
                    return;
                }
                if(raw.isEmpty()&&fields.nodes<=8&&!fields.editable&&!fields.checkout&&
                        gate.emptyWechatPage(uptime)&&app.store.blankWechatAssist(pkg)){
                    // A loading page may become readable. Recheck the same
                    // foreground window once after the transition settles.
                    if(blankWaitEpoch!=epoch){
                        if(gate.canCheck(uptime)){
                            blankWaitEpoch=epoch;trace.mark(Step.IMAGE_WAIT);diag("wx_empty_wait");schedule(860);
                        }else trace.mark(gate.inactiveReason(uptime));
                        return;
                    }
                    if(Build.VERSION.SDK_INT>=34&&root.getWindowId()>=0){
                        gate.consume("detail");blankCaptureEpoch=epoch;
                        singleImage(pkg,epoch,"wxWindow",root.getWindowId(),false,"");
                    }else trace.mark(Step.IMAGE_FAIL);
                    return;
                }
                trace.mark(raw.isEmpty()?Step.EMPTY:Step.WEAK);
                if(trace.live()&&raw.isEmpty()&&gate.emptyWechatPage(uptime)&&
                        "wx".equals(app.store.sourceId(pkg))&&!app.store.blankWechatAssist(pkg))
                    trace.mark(Step.BLANK_OFF);
                boolean sparse=raw.trim().isEmpty()||raw.matches("[\\s关闭返回更多微信支付宝按钮网页加载中…·.×]*");
                if(wallet&&gate.hasCue()&&!fields.editable)app.statusFor(app.store.sourceId(pkg),true,"进入支付页，尚未读到交易字段");
                if(gate.mayLoad()||sparse){
                    if(gate.canCheck(uptime))again();
                    else if(wallet&&!fields.editable)app.statusFor(app.store.sourceId(pkg),true,
                        "未读到单笔交易标记，未取图。可下拉点「识别当前账单」");
                }
                return;
            }
            trace.mark(scene.equals("detail")?Step.DETAIL:Step.RESULT);
            if(scene.equals("detail")&&!app.store.details()){trace.mark(Step.DETAILS_OFF);gate.consume(scene);return;}
            boolean hasAmount=ReceiptGate.amount(raw);
            // Give async WebView fields a single chance to settle, then lock the visit.
            if(!manual&&settleEpoch!=epoch&&gate.canCheck(uptime)){
                settleEpoch=epoch;trace.mark(Step.WAIT);schedule(hasAmount?130:330);return;
            }
            if(!hasAmount){
                trace.mark(Step.NO_AMOUNT);
                if(!manual&&gate.canCheck(uptime)&&!app.store.imageAssist(pkg)){again();return;}
                gate.consume(scene);
                if(wallet&&!fields.editable&&app.store.imageAssist(pkg)&&Build.VERSION.SDK_INT>=30){
                    String partial=!manual&&scene.equals("detail")&&ReceiptGate.incompleteDetail(raw)?raw:"";
                    singleImage(pkg,epoch,scene,root.getWindowId(),manual,partial);return;
                }
                if(wallet&&!app.store.imageAssist(pkg))trace.mark(Step.IMAGE_OFF);
                if(wallet)app.statusFor(app.store.sourceId(pkg),true,"已进入付款或详情页，但没有可读取的金额");
                if(manual)app.accept(pkg,"-","screen",System.currentTimeMillis(),"empty","",epoch,trace);
                else if(scene.equals("detail")&&!fields.editable&&!fields.checkout&&app.store.details()&&ReceiptGate.incompleteDetail(raw))
                    submit(pkg,raw,epoch,"partial");
                return;
            }
            gate.consume(scene);
            if(discount)diag("discount_detail");
            if(linked)diag("detail_links");
            submit(pkg,raw,epoch,manual?"picked":scene);
        }catch(RuntimeException ex){trace.mark(Step.ERROR);if(manual)message("本次识别未完成，请回到账单详情后再试");}
        finally{if(root!=null)root.recycle();}
    }
    static void incomplete(Qingsui app,String pkg,long visit,String hint,Trace trace){
        ReceiptAccessibility c=service.get();
        app.statusFor(app.store.sourceId(pkg),true,"未识别出完整交易，请打开单笔详情或分享截图");
        if(c==null||c.overlay!=null||!c.current(pkg,visit))return;
        if(c.retryEpoch==visit||c.imageEpoch==visit)return;
        c.retryEpoch=visit;trace.mark(Step.RETRY);
        c.handler.postDelayed(()->{
            if(c.overlay!=null||!c.current(pkg,visit)){trace.mark(Step.CHANGED);return;}
            AccessibilityNodeInfo root=c.getRootInActiveWindow();
            if(root==null){trace.mark(Step.NO_ROOT);return;}
            try{
                if(!c.fits(root,pkg)){trace.mark(Step.CHANGED);return;}
                Fields fields=new Fields();c.collect(root,fields,0);
                if(fields.blocked||fields.chat||fields.password||fields.editable||fields.checkout){trace.mark(Step.PRIVATE);return;}
                String text=String.join("\n",fields.values);
                if(!c.gate.automaticScene(text,app.store.wallet(pkg)&&ReceiptGate.linkedReceipt(text),SystemClock.uptimeMillis()).equals(hint)){trace.mark(Step.RECHECK);return;}
                if(!c.sameProposal(visit,text)){trace.mark(Step.IDENTITY);return;}
                if(Build.VERSION.SDK_INT>=30&&app.store.imageAssist(pkg)&&c.gate.hasCue()){
                    c.singleImage(pkg,visit,hint,root.getWindowId(),c.gate.isManual(),"");
                }else c.submit(pkg,text,visit,hint);
            }finally{root.recycle();}
        },680);
    }
    private static final class Fields {
        final List<String> values=new ArrayList<>();
        int nodes,size;
        boolean blocked,chat,password,editable,checkout,list;
    }
    private void readWindowCue(AccessibilityNodeInfo root,Fields fields){
        if(!fields.values.isEmpty()||fields.password||fields.chat||fields.blocked||fields.editable)return;
        AccessibilityWindowInfo win=null;
        try{
            win=root.getWindow();
            if(win==null||win.getId()!=root.getWindowId()||win.getType()!=AccessibilityWindowInfo.TYPE_APPLICATION)return;
            String cue=ReceiptGate.windowCue(win.getTitle());
            if(!cue.isEmpty()){
                fields.values.add(cue);
                fields.list=ReceiptGate.listTitle(cue);
            }
        }catch(RuntimeException ignored){}
        finally{if(win!=null)win.recycle();}
    }
    private void collect(AccessibilityNodeInfo node,Fields f,int depth){
        if(f.blocked||f.chat||f.password||depth>42||f.nodes++>480||f.size>=7600)return;
        if(node.isVisibleToUser()&&node.isPassword()){f.password=true;return;}
        if(node.isVisibleToUser()&&node.isEditable()){f.editable=true;return;}
        if(node.isVisibleToUser()){
            // Some pages expose only the accessibility pane name while the
            // amount is painted on a canvas. Only retain exact navigation names.
            if(Build.VERSION.SDK_INT>=28){
                CharSequence pane=node.getPaneTitle();
                if(pane!=null&&pane.length()<=24){
                    String title=pane.toString().trim();
                    if(ReceiptGate.title(title)&&!f.values.contains(title)){
                        f.values.add(title);f.size+=title.length();
                        if(ReceiptGate.listTitle(title))f.list=true;
                    }
                }
            }
            CharSequence t=node.getText();
            CharSequence desc=node.getContentDescription();
            if(t==null||t.length()==0)t=desc;
            else if(desc!=null&&desc.length()<6000&&desc.toString().contains(t)&&ReceiptGate.amount(desc.toString()))t=desc;
            if(t!=null&&t.length()>0){
                String value=t.subSequence(0,Math.min(6000,t.length())).toString().trim();
                if(ReceiptGate.checkout(value))f.checkout=true;
                if(ReceiptGate.hardStop(value)){f.blocked=true;return;}
                if(ReceiptGate.list(value))f.list=true;
                if(value.equals("发送")||value.equals("表情")||value.equals("更多功能按钮")){f.chat=true;return;}
                if(!value.isEmpty()&&(f.values.isEmpty()||!f.values.get(f.values.size()-1).equals(value))){
                    f.values.add(value);f.size+=value.length();
                }
            }
        }
        for(int i=0;i<node.getChildCount()&&f.nodes<480&&!f.blocked&&!f.chat&&!f.password&&f.size<7600;i++){
            AccessibilityNodeInfo child=node.getChild(i);
            if(child!=null)try{collect(child,f,depth+1);}finally{child.recycle();}
        }
        if(depth==0&&f.values.isEmpty()&&Qingsui.of(this).store.wallet(gate.pkg()))readWindowCue(node,f);
    }
    @androidx.annotation.RequiresApi(30)
    private void singleImage(String pkg,long epoch,String scene,int window,boolean manual,String partial){
        Qingsui app=Qingsui.of(this);
        Trace trace=this.trace;
        boolean blank=scene.equals("wxWindow");
        if(blank&&!app.store.blankWechatAssist(pkg)){trace.mark(Step.BLANK_OFF);return;}
        if(!current(pkg,epoch)||!app.store.imageAssist(pkg)){trace.mark(Step.CHANGED);return;}
        if(imageEpoch==epoch)return;imageEpoch=epoch;trace.mark(Step.IMAGE_REQUEST);diag("image_requested");
        if(!partial.isEmpty())rememberProposal(epoch,partial);
        TakeScreenshotCallback callback=new TakeScreenshotCallback(){
            @Override public void onSuccess(ScreenshotResult result){
                HardwareBuffer buffer=result.getHardwareBuffer();
                if(!current(pkg,epoch)||!app.store.imageAssist(pkg)||blank&&!app.store.blankWechatAssist(pkg)){buffer.close();trace.mark(Step.CHANGED);return;}
                app.receiptImages.execute(()->{
                    try{
                        Bitmap image;
                        try(HardwareBuffer ref=buffer){
                            if(blank&&!app.store.blankWechatAssist(pkg)){trace.mark(Step.BLANK_OFF);return;}
                            Bitmap hardware=Bitmap.wrapHardwareBuffer(ref,result.getColorSpace());
                            if(hardware==null)throw new IllegalStateException();
                            try{image=hardware.copy(Bitmap.Config.ARGB_8888,false);}
                            finally{hardware.recycle();}
                        }
                        String text=ReceiptOcr.recognize(image,0);
                        handler.post(()->{
                            if(!current(pkg,epoch)||!app.store.imageAssist(pkg)){trace.mark(Step.CHANGED);return;}
                            trace.mark(Step.OCR_OK);
                            if(blank){
                                if(!app.store.blankWechatAssist(pkg)||!stillOnReceipt(pkg,epoch,trace)){trace.mark(Step.RECHECK);return;}
                                if(!ReceiptGate.wechatWindowReceipt(text)){
                                    failed("wx_not_detail","没有确认是单笔微信账单，已跳过");return;
                                }
                                ReceiptGate.observe(trace,-1,text);
                                diag("wx_detail_ready");
                                app.accept(pkg,text,"screen",System.currentTimeMillis(),"wxWindow","",epoch,trace);
                                return;
                            }
                            boolean linked=ReceiptGate.linkedReceipt(text);
                            String rejection=ReceiptGate.imageRejection(text,manual||linked);
                            if(!rejection.isEmpty()){
                                String reason=switch(rejection){
                                    case "excluded_private" -> "页面含验证或密码提示，已停止识别";
                                    case "excluded_chat" -> "页面含聊天或输入区域，请打开单笔详情";
                                    case "excluded_state" -> "未确认交易已完成，请核对支付状态";
                                    default -> "检测到列表，请打开单笔账单详情";
                                };
                                failed(rejection,reason);return;
                            }
                            ReceiptGate.observe(trace,-1,text);
                            if(!manual&&!ReceiptGate.amount(text)){
                                if(scene.equals("detail")&&app.store.details()&&ReceiptGate.settled(text)&&!ReceiptGate.overview(text)&&
                                   (!partial.isEmpty()||ReceiptGate.incompleteDetail(text)))
                                    app.accept(pkg,partial.isEmpty()?text:partial,"screen",System.currentTimeMillis(),"partial","",epoch,trace);
                                else failed("amount_missing","已读取页面，但金额不明确");
                                return;
                            }
                            if(!manual&&gate.automaticScene(text,linked,SystemClock.uptimeMillis()).isEmpty()){
                                failed("not_receipt","未确认是单笔交易，已跳过");return;
                            }
                            if(linked||manual&&ReceiptGate.blocked(text))diag("detail_links");
                            diag("fields_ready");
                            app.accept(pkg,text,"screen",System.currentTimeMillis(),manual?"picked":linked?"detail":scene,"",epoch,trace);
                        });
                    }catch(Exception|OutOfMemoryError error){handler.post(()->failed("ocr_empty","图片没有可辨认的账单文字"));}
                });
            }
            @Override public void onFailure(int code){failed("capture_failed_"+code,"系统未能提供当前窗口图片");}
            private void failed(String stage,String reason){
                if(epoch!=gate.token()){trace.mark(Step.SUPERSEDED);return;}
                trace.mark(stage.startsWith("capture_failed_")?Step.IMAGE_FAIL:switch(stage){
                    case "ocr_empty" -> Step.OCR_EMPTY;
                    case "excluded_list" -> Step.LIST;
                    case "excluded_private","excluded_chat" -> Step.PRIVATE;
                    case "excluded_state" -> Step.UNSETTLED;
                    case "amount_missing" -> Step.NO_AMOUNT;
                    default -> Step.IMAGE_REJECT;
                });
                if(blank&&!app.store.blankWechatAssist(pkg))return;
                diag(stage);app.statusFor(app.store.sourceId(pkg),true,reason);
                if(!current(pkg,epoch)||!app.store.details()||!app.store.imageAssist(pkg))return;
                if(manual)app.accept(pkg,reason,"screen",System.currentTimeMillis(),"empty","",epoch,trace);
                else if(!partial.isEmpty()&&(stage.startsWith("capture_failed_")||stage.equals("ocr_empty")))
                    app.accept(pkg,partial,"screen",System.currentTimeMillis(),"partial","",epoch,trace);
            }
        };
        try{
            if(Build.VERSION.SDK_INT>=34)takeScreenshotOfWindow(window,getMainExecutor(),callback);
            else if(!blank)takeScreenshot(Display.DEFAULT_DISPLAY,getMainExecutor(),callback);
        }catch(RuntimeException ex){callback.onFailure(ERROR_TAKE_SCREENSHOT_INTERNAL_ERROR);}
    }
    @Override public void onInterrupt(){
        handler.removeCallbacksAndMessages(null);gate.clear();scheduled=-1;manualPending=false;
        if(overlay!=null)overlay.close();
    }
    @Override public void onDestroy(){
        Qingsui.of(this).diagnostics.begin(Source.LOCAL,Entry.SERVICE).mark(Step.ACCESS_OFF);
        onInterrupt();connected=false;service.clear();
        if(registered){unregisterReceiver(closeReceiver);registered=false;}
        Qingsui.of(this).emitState();super.onDestroy();
    }
}
