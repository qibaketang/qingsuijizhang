package cn.qingsui.ledger;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.LongSupplier;
import org.json.*;

/**
 * Explicit, short-lived troubleshooting session. This is separate from the
 * ledger and its backups. A trace only accepts enum values, counts and flags.
 * No page text, package, notification key, amount, exception or visit ID.
 */
final class ReceiptDiagnostics {
    static final int LIMIT = 40, STEPS = 20, DURATION = 10 * 60 * 1000;
    enum Source {
        WX("微信"), ALI("支付宝"), OTHER("其他已选应用"), LOCAL("青穗");
        final String title;
        Source(String title){this.title=title;}
        static Source of(String key){return "wx".equals(key)?WX:"ali".equals(key)?ALI:OTHER;}
    }
    enum Entry {
        WINDOW("进入窗口"), CLICK("点击跳转"), CONTENT("页面更新"), TILE("主动补识别"),
        NOTIFICATION("通知"), IMAGE("手选截图"), SHARE("分享图片"), FOLDER("截图目录"),
        FORM("截图或分享核对"), SERVICE("服务状态"), TEST("弹窗自检");
        final String title;
        Entry(String title){this.title=title;}
    }
    enum Signal {
        TITLE("单笔标题"), STATUS("状态标记"), AMOUNT("金额标记"), TIME("时间标记"),
        ORDER("单号标记"), METHOD("支付方式"), LIST("列表标记"),
        PARTY("已填商家"), PRICE("已填金额"), CLOCK("已填时间"), DISCOUNT("已填优惠");
        final String title;
        Signal(String title){this.title=title;}
    }
    enum Step {
        START("收到事件"), ACCESS_ON("辅助服务已连接"), ACCESS_OFF("辅助服务已断开"),
        LISTENER_ON("通知服务已连接"), LISTENER_OFF("通知服务已断开"),
        NOT_ARMED("没有触发新一轮检查"), CONSUMED("本轮已处理，未重新触发"),
        EXPIRED("检查时间已过"), LIMIT_REACHED("本轮检查次数已用完"),
        SUPERSEDED("已切换到另一次访问"), DISABLED("来源或渠道已关闭"),
        NO_ROOT("窗口未提供可读控件"), CHANGED("前台窗口已切换"), LOCKED("屏幕已锁定"),
        PRIVATE("敏感页面或输入区域，已跳过"), LIST("已按列表或概览跳过"),
        WAIT("等待页面加载"), EMPTY("控件没有可读文字"), WEAK("未确认是单笔交易"),
        UNSETTLED("未确认交易完成"), DETAIL("判为单笔详情"), RESULT("判为付款结果"),
        NO_AMOUNT("未读到金额标记"), DETAILS_OFF("详情确认已关闭"),
        IMAGE_OFF("单次补识别未开启或不可用"), BLANK_OFF("无文字网页识别未开启或不可用"),
        IMAGE_WAIT("等待无文字网页加载"), IMAGE_REQUEST("请求一次本机取图"),
        IMAGE_FAIL("系统未提供图片"), OCR_EMPTY("图片未读到可用文字"), OCR_OK("已提取图片文字"),
        IMAGE_REJECT("图片未确认是单笔交易"), INPUT("已提交解析"), PARSE_FAILED("未解析出完整交易"),
        RETRY("准备补识别"), CONTEXT("场景未通过解析检查"), IGNORED("命中忽略规则"),
        LOW("低于最低记账金额"), INCOME_OFF("收入识别已关闭"), PENDING_MATCH("已有待确认记录"),
        DUPLICATE("判定重复，未再次写入"), KNOWN("命中已入账记录"), MATCH_ID("命中同源交易号"),
        MATCH_EVENT("命中同一事件"), MATCH_SIMILAR("按时间、金额等判为相近"),
        REVIEW("已生成核对草稿"), MISSING("草稿金额待补填"), CHOICES("草稿金额待选择"),
        RECHECK("弹窗前复查未通过"), IDENTITY("复查发现交易字段变化"),
        SAME("同一窗口已提示过"), BUSY("已有核对窗口"), SHOW("已创建核对窗口"),
        READY("核对页已加载"), CREATE_FAILED("无法创建核对窗口"), LOAD_FAILED("核对页加载失败"),
        CLOSE_REQUEST("收到取消操作"), SAVE_REQUEST("已确认保存，准备关闭"), CLOSED("窗口已关闭"),
        CLOSE_FAILED("移除窗口失败"), CANCELLED("已取消，未新增"), SAVED("已确认入账"),
        BOOKED("已自动入账"), PENDING("已放入待确认"), NOTIFY_FILTER("通知不符合付款来源规则"),
        NOTIFY_EMPTY("通知缺少可用正文"), NOTIFY_OLD("通知超过时限"), NOTIFY_REPEAT("通知内容重复"),
        FORM_OPEN("已请求打开核对表单"), SKIPPED("未生成新记录"), ERROR("处理异常，未能确认结果");
        final String title;
        Step(String title){this.title=title;}
        static Step skip(String reason){
            return switch(reason){
                case "income" -> INCOME_OFF;
                case "ignored" -> IGNORED;
                case "minimum" -> LOW;
                case "pending" -> PENDING_MATCH;
                case "duplicate" -> DUPLICATE;
                case "context" -> CONTEXT;
                default -> PARSE_FAILED;
            };
        }
    }
    private static final DateTimeFormatter CLOCK=DateTimeFormatter.ofPattern("HH:mm:ss",Locale.ROOT);
    private final LongSupplier elapsed;
    private final Runnable changed;
    private final Deque<Trace> rows=new ArrayDeque<>();
    private long until;
    private int sequence;
    private String started="";
    private static String time(){return LocalTime.now().format(CLOCK);}
    private static String validTime(String value){
        return value.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]")?value:"";
    }
    ReceiptDiagnostics(LongSupplier elapsed,Runnable changed){
        this.elapsed=elapsed;
        this.changed=changed;
    }
    synchronized boolean active(){return until!=0&&elapsed.getAsLong()<until;}
    synchronized void start(){
        rows.clear();sequence=0;started=time();until=elapsed.getAsLong()+DURATION;
        changed.run();
    }
    synchronized void stop(){until=0;changed.run();}
    synchronized void clear(){rows.clear();sequence=0;started="";stop();}
    synchronized Trace begin(Source source,Entry entry){
        if(!active())return Trace.OFF;
        if(rows.size()>=LIMIT)rows.removeLast();
        Trace t=new Trace(this,++sequence,source,entry,time(),elapsed.getAsLong());
        rows.addFirst(t);
        t.mark(Step.START);
        return t;
    }
    static final class Trace {
        static final Trace OFF=new Trace(null,0,Source.LOCAL,Entry.SERVICE,"",0);
        private final ReceiptDiagnostics owner;
        private final int id;
        private final Source source;
        private final Entry entry;
        private final String at;
        private final long start;
        private int nodes=-1;
        private final EnumSet<Signal> flags=EnumSet.noneOf(Signal.class);
        private final List<Step> steps=new ArrayList<>();
        private final List<Integer> times=new ArrayList<>();
        private Trace(ReceiptDiagnostics owner,int id,Source source,Entry entry,String at,long start){
            this.owner=owner;this.id=id;this.source=source;this.entry=entry;this.at=at;this.start=start;
        }
        boolean live(){
            if(owner==null)return false;
            synchronized(owner){return owner.active()&&owner.rows.contains(this);}
        }
        void observe(int count,EnumSet<Signal> signals){
            if(owner==null)return;
            synchronized(owner){
                if(!live())return;
                if(count>=0)nodes=Math.min(481,count);
                flags.addAll(signals);
                owner.changed.run();
            }
        }
        void mark(Step step){
            if(owner==null)return;
            synchronized(owner){
                if(!live())return;
                add(step,(int)Math.max(0,Math.min(DURATION,owner.elapsed.getAsLong()-start)));
                owner.changed.run();
            }
        }
        private void add(Step step,int ms){
            int n=steps.size();
            if(n>0&&steps.get(n-1)==step){times.set(n-1,ms);return;}
            if(n>=STEPS){steps.remove(1);times.remove(1);}
            steps.add(step);times.add(ms);
        }
        private JSONObject json() throws JSONException {
            JSONArray flow=new JSONArray(),fields=new JSONArray();
            for(Signal f:flags)fields.put(f.name());
            for(int i=0;i<steps.size();i++)flow.put(new JSONArray().put(steps.get(i).name()).put(times.get(i)));
            return new JSONObject().put("id",id).put("at",at).put("source",source.name()).put("entry",entry.name())
                .put("nodes",nodes).put("fields",fields).put("flow",flow);
        }
    }
    // Reuse the existing parse result. No extra OCR, new text input or ledger read.
    void form(boolean priced,boolean merchant,boolean time,boolean discount,boolean choices){
        Trace t=begin(Source.LOCAL,Entry.FORM);
        if(!t.live())return;
        EnumSet<Signal> fields=EnumSet.noneOf(Signal.class);
        if(priced)fields.add(Signal.PRICE);
        if(merchant)fields.add(Signal.PARTY);
        if(time)fields.add(Signal.CLOCK);
        if(discount)fields.add(Signal.DISCOUNT);
        t.observe(-1,fields);
        if(!priced)t.mark(choices?Step.CHOICES:Step.MISSING);
        t.mark(Step.FORM_OPEN);
    }
    // Persist only the bounded, typed history. Never resume collection on restart.
    synchronized JSONObject history() throws JSONException {
        JSONArray data=new JSONArray();
        for(Trace row:rows)data.put(row.json());
        return new JSONObject().put("started",started).put("total",sequence).put("rows",data);
    }
    synchronized void restore(String saved){
        if(saved==null||saved.isEmpty()||saved.length()>100000||active()||!rows.isEmpty())return;
        try{
            JSONObject data=new JSONObject(saved);
            JSONArray items=data.getJSONArray("rows");
            started=validTime(data.getString("started"));
            sequence=Math.max(0,data.getInt("total"));
            for(int i=0;i<Math.min(items.length(),LIMIT);i++){
                JSONObject row=items.getJSONObject(i);
                Trace t=new Trace(this,sequence-i,Source.valueOf(row.getString("source")),Entry.valueOf(row.getString("entry")),
                    validTime(row.getString("at")),0);
                t.nodes=Math.max(-1,Math.min(481,row.getInt("nodes")));
                JSONArray fields=row.getJSONArray("fields"),flow=row.getJSONArray("flow");
                for(int k=0;k<fields.length();k++)t.flags.add(Signal.valueOf(fields.getString(k)));
                for(int k=0;k<Math.min(STEPS,flow.length());k++){
                    JSONArray pair=flow.getJSONArray(k);
                    t.add(Step.valueOf(pair.getString(0)),Math.max(0,Math.min(DURATION,pair.getInt(1))));
                }
                if(t.id<1||t.steps.isEmpty())throw new IllegalArgumentException();
                rows.addLast(t);
            }
        }catch(Exception invalid){rows.clear();started="";sequence=0;}
    }
    synchronized JSONObject report(boolean screen,boolean notification) throws JSONException {
        JSONObject labels=new JSONObject();
        for(Step v:Step.values())labels.put(v.name(),v.title);
        for(Source v:Source.values())labels.put(v.name(),v.title);
        for(Entry v:Entry.values())labels.put(v.name(),v.title);
        for(Signal v:Signal.values())labels.put("FIELD_"+v.name(),v.title);
        return history().put("labels",labels).put("limit",LIMIT)
            .put("remaining",Math.max(0,until-elapsed.getAsLong()))
            .put("screenConnected",screen).put("notificationConnected",notification);
    }
}
