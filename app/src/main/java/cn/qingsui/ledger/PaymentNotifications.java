package cn.qingsui.ledger;

import cn.qingsui.ledger.ReceiptDiagnostics.Entry;
import cn.qingsui.ledger.ReceiptDiagnostics.Source;
import cn.qingsui.ledger.ReceiptDiagnostics.Step;
import cn.qingsui.ledger.ReceiptDiagnostics.Trace;
import android.app.Notification;
import android.os.*;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.*;
import java.util.regex.Pattern;

/** Receives newly posted messages only. Never enumerate or replay the active tray on connection. */
public final class PaymentNotifications extends NotificationListenerService {
    static volatile boolean connected;
    private static final Pattern WECHAT=Pattern.compile("微信支付|微信收款|微信红包|微信转账助手|收款到账通知|支付凭证|付款凭证|收款通知|零钱通|腾讯服务");
    private static final class Seen {
        final int signature;
        final long at;
        Seen(int value,long now){signature=value;at=now;}
    }
    private final Map<String,Seen> seen=new LinkedHashMap<String,Seen>(){
        @Override protected boolean removeEldestEntry(Map.Entry<String,Seen> row){return size()>80;}
    };
    @Override public void onListenerConnected(){
        connected=true;Qingsui app=Qingsui.of(this);
        app.diagnostics.begin(Source.LOCAL,Entry.SERVICE).mark(Step.LISTENER_ON);
        app.emitState();app.requestCheck();
    }
    @Override public void onListenerDisconnected(){connected=false;
        Qingsui.of(this).diagnostics.begin(Source.LOCAL,Entry.SERVICE).mark(Step.LISTENER_OFF);
        Qingsui.of(this).emitState();}
    @Override public void onDestroy(){connected=false;seen.clear();super.onDestroy();}
    @Override public void onNotificationRemoved(StatusBarNotification sbn){if(sbn!=null)seen.remove(sbn.getKey());}
    private static String str(CharSequence v){
        if(v==null||v.length()>3000)return "";
        return v.toString().trim();
    }
    private static String clean(String value){
        return value.replaceFirst("^\\s*[\\[【（(]\\d+条(?:新消息|消息)?[\\]】）)]\\s*","");
    }
    private static void add(Set<String> fields,CharSequence v){String s=str(v);if(!s.isEmpty())fields.add(s);}
    @Override public void onNotificationPosted(StatusBarNotification sbn){
        if(sbn==null||sbn.isOngoing())return;
        Qingsui app=Qingsui.of(this);
        String pkg=sbn.getPackageName();
        if(!app.store.accepts(pkg,"notifications"))return;
        Trace trace=app.diagnostics.begin(Source.of(app.store.sourceId(pkg)),Entry.NOTIFICATION);
        Notification n=sbn.getNotification();
        if(n==null||n.extras==null||(n.flags&Notification.FLAG_GROUP_SUMMARY)!=0){trace.mark(Step.NOTIFY_FILTER);return;}
        boolean wx="wx".equals(app.store.sourceId(pkg));
        long now=System.currentTimeMillis();
        if(Math.abs(now-sbn.getPostTime())>180000){trace.mark(Step.NOTIFY_OLD);return;}
        try{
            Bundle b=n.extras;
            String title=str(b.getCharSequence(Notification.EXTRA_TITLE));
            String bigTitle=str(b.getCharSequence(Notification.EXTRA_TITLE_BIG));
            String conversation=str(b.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE));
            String sub=str(b.getCharSequence(Notification.EXTRA_SUB_TEXT));
            String body=str(b.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if(body.isEmpty())body=str(b.getCharSequence(Notification.EXTRA_TEXT));
            String sender="";
            long sent=0;
            Parcelable[] raw=b.getParcelableArray(Notification.EXTRA_MESSAGES);
            if(raw!=null&&raw.length>0){
                if(Build.VERSION.SDK_INT>=30){
                    List<Notification.MessagingStyle.Message> msgs=Notification.MessagingStyle.Message.getMessagesFromBundleArray(raw);
                    if(msgs.isEmpty()){trace.mark(Step.NOTIFY_EMPTY);return;}
                    Notification.MessagingStyle.Message msg=msgs.get(msgs.size()-1);
                    sender=str(msg.getSender());
                    sent=msg.getTimestamp();
                    body=str(msg.getText());
                }else if(raw[raw.length-1] instanceof Bundle){
                    Bundle msg=(Bundle)raw[raw.length-1];
                    sender=str(msg.getCharSequence("sender"));
                    sent=msg.getLong("time",0);
                    body=str(msg.getCharSequence("text"));
                }
                if(body.isEmpty()||sent>0&&Math.abs(now-sent)>180000){
                    trace.mark(body.isEmpty()?Step.NOTIFY_EMPTY:Step.NOTIFY_OLD);return;
                }
            }else{
                CharSequence[] lines=b.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
                if(lines!=null&&lines.length!=0){
                    // An inbox-style stack can contain old payments. Do not concatenate them.
                    String last=str(lines[lines.length-1]);
                    if(lines.length==1&&body.isEmpty()||wx&&WECHAT.matcher(last).find())body=last;
                    else if(lines.length>1&&body.isEmpty()){trace.mark(Step.NOTIFY_EMPTY);return;}
                }
            }
            Set<String> fields=new LinkedHashSet<>();
            if(wx){
                String service="";
                sender=clean(sender);title=clean(title);bigTitle=clean(bigTitle);conversation=clean(conversation);
                // Reject unrelated conversations even if someone pasted a payment message.
                if(!sender.isEmpty()&&!WECHAT.matcher(sender).lookingAt()){trace.mark(Step.NOTIFY_FILTER);return;}
                for(String value:new String[]{sender,title,bigTitle,conversation,sub}){
                    if(WECHAT.matcher(value).lookingAt()){service=value;break;}
                }
                if(service.isEmpty()){
                    if(!title.isEmpty()&&!title.matches("^(微信|WeChat)(\\(\\d+\\))?$")&&!title.startsWith("[")){trace.mark(Step.NOTIFY_FILTER);return;}
                    if(!WECHAT.matcher(body).find()){
                        if(body.matches(".*(?:收到一条|有一条|收到\\d+条|收到了|有\\d+条|你收到的).*消息.*"))app.statusFor("wx",false,"通知未显示付款内容，请在微信打开通知详情");
                        trace.mark(Step.NOTIFY_FILTER);return;
                    }
                    add(fields,title);
                }else add(fields,service);
            }else{
                add(fields,title);add(fields,bigTitle);add(fields,sender);
            }
            add(fields,body);
            if(!wx)add(fields,sub);
            String text=String.join("\n",fields);
            if(text.isEmpty()||text.length()>5000){trace.mark(Step.NOTIFY_EMPTY);return;}
            if(wx&&!text.matches("(?s).*\\d.*")){
                trace.mark(Step.NO_AMOUNT);
                app.statusFor("wx",false,"收到微信支付通知，但正文没有金额");
                return;
            }
            String key=sbn.getKey();
            long posted=sent>0?sent:n.when>0?n.when:sbn.getPostTime();
            if(Math.abs(now-posted)>5*60000L){trace.mark(Step.NOTIFY_OLD);return;}
            int stamp=Objects.hash(text,sent);
            // A re-posted tray entry can have a new "when" on every update. Keep it
            // silent while the same body keeps refreshing, even past the ledger window.
            Seen prior=seen.put(key,new Seen(stamp,now));
            if(prior!=null&&prior.signature==stamp&&now-prior.at<180000L){trace.mark(Step.NOTIFY_REPEAT);return;}
            // A notification slot and Notification.when can be reused. Only a
            // timestamped message can supply an event reference to the ledger.
            String ref=RuleEngine.messageRef(key,sent,text);
            ReceiptGate.observe(trace,-1,text);
            app.accept(pkg,text,"notification",now,"",ref,0,trace);
        }catch(RuntimeException ignored){trace.mark(Step.ERROR);if(wx)app.statusFor("wx",false,"系统没有提供可用的支付通知正文");}
    }
}
