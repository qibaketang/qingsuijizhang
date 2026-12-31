package cn.qingsui.ledger;

import android.app.*;
import cn.qingsui.ledger.ReceiptDiagnostics.Step;
import cn.qingsui.ledger.ReceiptDiagnostics.Trace;
import android.app.job.*;
import android.content.*;
import android.os.*;
import org.json.*;
import java.lang.ref.WeakReference;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

public final class Qingsui extends Application {
    static final int PERIODIC_JOB=5906, RECEIPT_ID=5911, REMINDER_ID=5912;
    static final String CHANNEL="qingsui.ledger.1";
    final ExecutorService worker=Executors.newSingleThreadExecutor();
    final ExecutorService io=Executors.newSingleThreadExecutor();
    // A user-initiated receipt must not wait for a WebDAV or backup transfer.
    final ExecutorService receiptImages=Executors.newSingleThreadExecutor();
    final Handler main=new Handler(Looper.getMainLooper());
    final AtomicBoolean queued=new AtomicBoolean(false);
    volatile WeakReference<MainActivity> active=new WeakReference<>(null);
    LedgerStore store;
    ScreenshotFolder folder;
    WebDav dav;
    SharedPreferences settings;
    ReceiptDiagnostics diagnostics;
    private SharedPreferences diagnosticPrefs;
    private final Object traceLock=new Object();
    void flushDiagnostics(){
        synchronized(traceLock){
            try{
                JSONObject data=diagnostics.history();
                SharedPreferences.Editor editor=diagnosticPrefs.edit();
                if(data.optString("started").isEmpty())editor.remove("recent");
                else editor.putString("recent",data.toString());
                editor.apply();
            }catch(Exception ignored){} // Diagnostic storage must not interrupt recording.
        }
    }
    private final AtomicBoolean traceQueued=new AtomicBoolean();
    private void scheduleTraceSave(){
        if(traceQueued.compareAndSet(false,true))main.postDelayed(()->{
            traceQueued.set(false);
            io.execute(this::flushDiagnostics);
        },350);
    }
    volatile String issue="",wxScreen="",wxNotification="",aliScreen="",aliNotification="",probeStatus="";
    private static final int REVIEW_ID=5913;
    private JSONObject waiting;
    private String waitingPkg="";
    private long waitingUntil;
    private final Runnable forget=this::clearWaiting;

    // Only an in-memory time and a fixed outcome. Never log screen or notification content.
    private static String timed(String message){
        return LocalTime.now().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm:ss"))+"  "+message;
    }
    void statusFor(String source,boolean screen,String decision){
        if("wx".equals(source)){
            if(screen)wxScreen=timed(decision);else wxNotification=timed(decision);
        }else if("ali".equals(source)){
            if(screen)aliScreen=timed(decision);else aliNotification=timed(decision);
        }else return;
        signalStatus();
    }
    void probeStatus(String message){probeStatus=timed(message);signalStatus();}
    private void signalStatus(){
        MainActivity visible=active.get();
        if(visible!=null&&visible.resumed)visible.signal("diagnostics");
    }
    // At most one unsaved suggestion. Only an overlay failure uses this path.
    // Payment details never enter a Notification, Intent, log or persistent queue.
    synchronized void offerReview(String pkg,JSONObject proposal){
        if(!store.details()||!store.accepts(pkg,"access")||proposal.optBoolean("diagnostic"))return;
        waiting=proposal;waitingPkg=pkg;waitingUntil=SystemClock.elapsedRealtime()+300000;
        main.removeCallbacks(forget);main.postDelayed(forget,300000);
        statusFor(store.sourceId(pkg),true,"弹窗未打开，5 分钟内可回到自动记账核对");
        if(store.alerts())notifyUser(REVIEW_ID,"有一笔账单可以核对","请在 5 分钟内打开青穗，确认后才会入账","auto");
    }
    synchronized boolean hasWaiting(){
        if(waiting==null)return false;
        if(SystemClock.elapsedRealtime()>=waitingUntil||!store.details()||!store.accepts(waitingPkg,"access"))clearWaiting();
        return waiting!=null;
    }
    synchronized JSONObject takeReview()throws java.io.IOException{
        if(!hasWaiting())throw new java.io.IOException("这笔核对已过期，请重新打开单笔账单");
        JSONObject proposal=waiting;clearWaiting();return proposal;
    }
    synchronized void clearWaiting(){
        if(waiting==null)return;
        waiting=null;waitingPkg="";main.removeCallbacks(forget);
        getSystemService(NotificationManager.class).cancel(REVIEW_ID);
        signalStatus();
    }
    private static String skipped(String code){
        switch(code){
            case "income":return "已关闭收入识别";
            case "ignored":return "命中忽略词，已跳过";
            case "minimum":return "低于最低记账金额，已跳过";
            case "pending":return "已在「已识别的账单」等待确认";
            case "duplicate":return "已处理过，未重复添加";
            case "context":return "没有明确的单笔交易，已跳过";
            default:return "未找到完整的单笔交易，可分享截图核对";
        }
    }
    private volatile boolean installedJob;
    @Override public void onCreate(){
        super.onCreate();
        settings=getSharedPreferences("device",MODE_PRIVATE);
        diagnostics=new ReceiptDiagnostics(SystemClock::elapsedRealtime,this::scheduleTraceSave);
        diagnosticPrefs=getSharedPreferences("receipt_diagnostics",MODE_PRIVATE);
        diagnostics.restore(diagnosticPrefs.getString("recent",""));
        store=new LedgerStore(this);
        folder=new ScreenshotFolder(this);
        dav=new WebDav(this);
        NotificationManager nm=getSystemService(NotificationManager.class);
        NotificationChannel channel=new NotificationChannel(CHANNEL,"记账提醒",NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("自动入账、需要核对的交易和每日提醒");
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        nm.createNotificationChannel(channel);
        installedJob=getSystemService(JobScheduler.class).getPendingJob(PERIODIC_JOB)!=null;
        configure();
        worker.execute(()->{try{store.pruneOrphans();}catch(Exception ignored){}});
    }
    static Qingsui of(Context c){return (Qingsui)c.getApplicationContext();}
    void configure(){
        main.post(()->{
            MainActivity visible=active.get();
            if(visible!=null)visible.setSecure(store.secure());
            ReceiptAccessibility.refresh();
            hasWaiting();
            boolean needed=store.hasPlans()||store.reminder()||store.watching();
            if(needed!=installedJob){
                JobScheduler jobs=getSystemService(JobScheduler.class);
                if(needed){
                    JobInfo job=new JobInfo.Builder(PERIODIC_JOB,new ComponentName(this,PeriodicWork.class))
                        .setPersisted(true).setPeriodic(15*60*1000L).build();
                    try{installedJob=jobs.schedule(job)==JobScheduler.RESULT_SUCCESS;}
                    catch(RuntimeException ex){issue="无法预约后台检查，请打开应用补记";}
                }else{jobs.cancel(PERIODIC_JOB);installedJob=false;}
            }
            folder.bind(store.watching());
        });
    }
    void emitState(){
        MainActivity visible=active.get();
        if(visible!=null)visible.signal("state");
        main.post(ReceiptAccessibility::notifyChange);
    }
    void accept(String pkg,String text,String channel,long now,String hint,String ref,long visit,Trace trace){
        if(text==null||text.trim().isEmpty()){trace.mark(Step.EMPTY);return;}
        trace.mark(Step.INPUT);
        worker.execute(()->{
            boolean screen=channel.equals("screen");
            if(!store.accepts(pkg,screen?"access":"notifications")){trace.mark(Step.DISABLED);return;}
            String source=store.sourceId(pkg);
            try{
                JSONObject e=new JSONObject().put("app",source).put("channel",channel).put("text",text)
                    .put("now",now).put("hint",hint).put("feedback",screen).put("diagnostics",true)
                    .put("interactive",screen&&store.details());
                if("notification".equals(channel)&&ref!=null&&!ref.isEmpty())e.put("ref",ref);
                if(trace.live())e.put("trace",true);
                JSONObject packet=store.process(e);
                if(packet!=null&&packet.has("match")){
                    trace.mark(switch(packet.optString("match")){
                        case "id" -> Step.MATCH_ID;
                        case "event" -> Step.MATCH_EVENT;
                        default -> Step.MATCH_SIMILAR;
                    });
                }
                if(packet==null||packet.has("skip")){
                    String why=packet==null?"unreadable":packet.optString("skip");
                    trace.mark(Step.skip(why));
                    if(screen&&"unreadable".equals(why)){
                        android.util.Log.i("QingsuiCheck","unreadable");
                        main.post(()->ReceiptAccessibility.incomplete(this,pkg,visit,hint,trace));
                    }else statusFor(source,screen,skipped(why));
                    return;
                }
                if(packet.optBoolean("known")){
                    trace.mark(Step.KNOWN);
                    if(screen)android.util.Log.i("QingsuiCheck","known_receipt");
                    statusFor(source,screen,"该笔账单已入账，已跳过");
                    main.post(()->ReceiptAccessibility.known(pkg,visit));
                    return;
                }
                JSONObject review=packet.optJSONObject("review");
                if(review!=null){
                    if(screen){
                        // Status codes only. Never log the amount, text or transaction identifiers.
                        boolean priced=review.optLong("cents")>0;
                        boolean named=!review.optString("merchant").trim().isEmpty();
                        android.util.Log.i("QingsuiCheck",priced?(named?"form_filled":"form_price"):
                            review.has("choices")?"form_choices":named?"form_merchant":"form_unfilled");
                    }
                    trace.mark(review.optLong("cents")>0?Step.REVIEW:review.has("choices")?Step.CHOICES:Step.MISSING);
                    main.post(()->ReceiptAccessibility.present(this,pkg,visit,review,trace));
                    return;
                }
                JSONObject p=afterIngest(packet);
                trace.mark(p==null?Step.PARSE_FAILED:"booked".equals(p.optString("status"))?Step.BOOKED:Step.PENDING);
                if(screen&&p!=null&&"booked".equals(p.optString("status")))
                    main.post(()->ReceiptAccessibility.booked(pkg,visit,p));
                if(p!=null)statusFor(source,screen,"booked".equals(p.optString("status"))?"已入账":
                    possibleDuplicate(p)?"疑似重复，已保留在待确认中":"已放入待确认");
            }catch(Exception ex){trace.mark(Step.ERROR);report("付款识别未完成，请检查可用空间或手动补记",ex);statusFor(source,screen,issue);}
        });
    }
    void report(String message,Exception ex){
        issue=message;
        android.util.Log.w("Qingsui",message+" ("+ex.getClass().getSimpleName()+")");
    }
    JSONObject ingest(String pkg,String text,String channel,long now)throws Exception{
        JSONObject e=new JSONObject().put("app",pkg).put("channel",channel).put("text",text).put("now",now);
        return afterIngest(store.process(e));
    }
    private static boolean possibleDuplicate(JSONObject p){
        return "pending".equals(p.optString("status"))&&p.optString("reason").startsWith("疑似重复");
    }
    private JSONObject afterIngest(JSONObject result){
        if(result==null)return null;
        issue="";
        emitState();
        JSONObject candidate=result.optJSONObject("candidate");
        if(candidate!=null&&store.alerts()){
            boolean ok="booked".equals(candidate.optString("status"));
            notifyUser(RECEIPT_ID,ok?"已自动记一笔":possibleDuplicate(candidate)?"疑似重复，请核对":"发现一笔待确认的交易",
                    ok?"点击查看识别的账单":"请核对交易信息，确认后再入账","inbox");
        }
        if(result.optInt("count",0)>0&&store.alerts())notifyUser(RECEIPT_ID,"周期记账已完成","打开青穗核对本期明细","home");
        return candidate;
    }
    void requestCheck(){
        if(!queued.compareAndSet(false,true))return;
        worker.execute(()->{try{check();}finally{queued.set(false);}});
    }
    void check(){
        try{
            if(store.hasPlans())ingest("","","plan",System.currentTimeMillis());
            if(store.reminder()){
                String today=LocalDate.now().toString();
                if(!today.equals(settings.getString("reminded",""))&&!LocalTime.now().isBefore(LocalTime.parse(store.remindAt()))&&!store.hasToday(today)){
                    notifyUser(REMINDER_ID,"今天记账了吗？","点此补记今天的收支","edit");
                    settings.edit().putString("reminded",today).apply();
                }
            }
        }catch(Exception ex){report("周期任务未完成，请打开应用检查",ex);}
        if(store.watching())try{folder.scan();}catch(Exception ex){report("截图目录检查失败，请重新授权该目录",ex);}
    }
    void notifyUser(int id,String title,String text,String page){
        NotificationManager nm=getSystemService(NotificationManager.class);
        if(!nm.areNotificationsEnabled())return;
        Intent intent=new Intent(this,MainActivity.class).setAction("cn.qingsui.ledger.OPEN").putExtra("target",page)
                .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi=PendingIntent.getActivity(this,id,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n=new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.ic_notification)
                .setColor(0xFF57A18A).setContentTitle(title).setContentText(text)
                .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(pi).setAutoCancel(true).build();
        try{nm.notify(id,n);}catch(SecurityException ignored){}
    }
}
