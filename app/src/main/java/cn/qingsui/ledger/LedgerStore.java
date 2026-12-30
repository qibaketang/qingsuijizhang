package cn.qingsui.ledger;

import android.content.Context;
import android.util.AtomicFile;
import android.util.Base64;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Single-process store. Revision checks guard edits made while the worker is active. */
final class LedgerStore {
    private final Context ctx;
    private final AtomicFile file;
    private final Map<String,String> packages = new HashMap<>();
    private final File pictures;
    private volatile Set<String> allowed = Collections.emptySet();
    private volatile JSONObject opts = new JSONObject();
    private volatile JSONObject prefs = new JSONObject();
    private volatile boolean hasPlans;
    private String raw;
    private long rev;
    private boolean unreadable;
    private RuleEngine engine;
    static final int MAX_STATE = 24 * 1024 * 1024;

    LedgerStore(Context context) {
        ctx = context.getApplicationContext();
        pictures = new File(ctx.getFilesDir(),"pictures");
        file = new AtomicFile(new File(ctx.getFilesDir(),"ledger-v1.json"));
        try {
            JSONArray meta = new JSONArray(asset("sources.json"));
            for(int i=0;i<meta.length();i++){
                JSONArray a=meta.getJSONArray(i);
                packages.put(a.getString(2),a.getString(0));
            }
            if(file.getBaseFile().exists()||new File(file.getBaseFile()+".bak").exists()){
                JSONObject packet = new JSONObject(new String(file.readFully(),StandardCharsets.UTF_8));
                rev=packet.getLong("rev");
                JSONObject state=packet.getJSONObject("state");
                verify(state);
                raw=state.toString();
                index(state);
            }
        }catch(Exception ex){
            unreadable=true;
        }
    }
    private String asset(String name) throws IOException {
        try(InputStream in=ctx.getAssets().open(name)){
            return new String(readBounded(in,1024*1024),StandardCharsets.UTF_8);
        }
    }
    static byte[] readBounded(InputStream in, int max) throws IOException {
        if(in==null)throw new IOException("无法打开文件");
        byte[] block=new byte[32768];int n;
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        while((n=in.read(block))!=-1){
            if(out.size()+n>max)throw new IOException("文件超过大小限制");
            out.write(block,0,n);
        }
        return out.toByteArray();
    }
    private void verify(JSONObject s) throws JSONException {
        if(s.getInt("version")!=1||s.getJSONArray("books").length()<1)throw new JSONException("version");
        s.getJSONObject("settings");s.getJSONObject("auto").getJSONArray("apps");
        s.getJSONArray("plans");s.getJSONArray("records");s.getJSONArray("inbox");
    }
    private void index(JSONObject s){
        JSONObject a=s.optJSONObject("auto");
        opts=a;prefs=s.optJSONObject("settings");
        JSONArray apps=a.optJSONArray("apps");
        Set<String> active=new HashSet<>();
        if(a.optBoolean("enabled"))for(int i=0;i<apps.length();i++)active.add(apps.optString(i));
        allowed=active;
        JSONArray plans=s.optJSONArray("plans");
        hasPlans=false;
        for(int i=0;i<plans.length();i++){
            JSONObject plan=plans.optJSONObject(i);
            if(plan!=null&&plan.optBoolean("active")){hasPlans=true;break;}
        }
    }
    boolean active(String channel) { return opts.optBoolean("enabled")&&opts.optBoolean(channel); }
    String sourceId(String pkg) {return packages.get(pkg);}
    boolean accepts(String pkg,String channel) {
        String key=packages.get(pkg);
        return key!=null&&active(channel)&&allowed.contains(key);
    }
    boolean details(){return active("access")&&opts.optBoolean("details",true);}
    boolean blankWechatAssist(String pkg){
        return android.os.Build.VERSION.SDK_INT>=34&&details()&&"wx".equals(sourceId(pkg))&&
            Boolean.TRUE.equals(opts.opt("wxBlankOcr"))&&imageAssist(pkg);
    }
    boolean imageAssist(String pkg){
        String key=sourceId(pkg);
        return accepts(pkg,"access")&&(("wx".equals(key)&&opts.optBoolean("wxOcr"))||("ali".equals(key)&&opts.optBoolean("aliOcr")));
    }
    boolean anyWallet(){return details()&&(allowed.contains("wx")||allowed.contains("ali"));}
    boolean wallet(String pkg){String k=sourceId(pkg);return "wx".equals(k)||"ali".equals(k);}
    boolean hasPlans(){return hasPlans;}
    boolean watching(){return active("watch")&&active("ocr");}
    boolean removeScreenshot(){return watching()&&opts.optBoolean("removeShot");}
    boolean alerts(){return opts.optBoolean("alert");}
    boolean allowImage(){return opts.optBoolean("ocr",true);}
    boolean reminder(){return prefs.optBoolean("reminder");}
    boolean secure(){return prefs.optBoolean("secure");}
    boolean hideAmounts(){return secure()||prefs.optBoolean("hidden");}
    String remindAt(){return prefs.optString("remindAt","20:00");}
    String[] screenPackages(){
        List<String> list=new ArrayList<>();
        for(String pkg:packages.keySet())if(accepts(pkg,"access"))list.add(pkg);
        if(list.isEmpty())list.add(ctx.getPackageName());
        return list.toArray(new String[0]);
    }
    private String envelope(long v,String state){
        return "{\"rev\":"+v+",\"state\":"+(state==null?"null":state)+"}";
    }
    synchronized String snapshot() throws IOException {
        if(unreadable)throw new IOException("无法安全读取原有账本");
        return envelope(rev,raw);
    }
    synchronized boolean hasToday(String date) throws JSONException {
        if(raw==null)return false;
        JSONArray records=new JSONObject(raw).getJSONArray("records");
        for(int i=records.length()-1;i>=0;i--)if(date.equals(records.getJSONObject(i).optString("date")))return true;
        return false;
    }
    synchronized long commit(long expected, JSONObject s) throws Exception {
        if(unreadable)throw new IOException("账本读取异常，已阻止覆盖");
        if(expected!=rev)throw new IOException("后台有新账单，请再次保存");
        verify(s);
        String next=s.toString();
        byte[] bytes=envelope(rev+1,next).getBytes(StandardCharsets.UTF_8);
        if(bytes.length>MAX_STATE)throw new IOException("账本容量已满，请导出备份");
        FileOutputStream out=file.startWrite();
        try{
            out.write(bytes);
            out.getFD().sync();
            file.finishWrite(out);
        }catch(Throwable e){file.failWrite(out);throw e;}
        raw=next;
        rev++;
        index(s);
        return rev;
    }
    JSONObject process(JSONObject event) throws Exception {
        if(engine==null)engine=new RuleEngine(asset("ledger.js"));
        for(int i=0;i<4;i++){
            String state;long version;
            synchronized(this){state=raw;version=rev;}
            if(state==null||unreadable)return null;
            String text=engine.process(state,event.toString());
            if(text.isEmpty())return null;
            JSONObject packet=new JSONObject(text);
            synchronized(this){
                if(version!=rev)continue;
                if(packet.has("state"))commit(version,packet.getJSONObject("state"));
            }
            return packet;
        }
        throw new IOException("账本正在更新，请稍后核对交易");
    }
    private File picture(String id) throws Exception {
        if(!id.matches("[A-Za-z0-9_-]{1,90}"))throw new IOException("无效的附件名");
        if(!pictures.isDirectory()&&!pictures.mkdirs()&&!pictures.isDirectory())throw new IOException("无法创建附件目录");
        return new File(pictures,id+".jpg");
    }
    String photo(String id)throws Exception{
        File path=picture(id);
        if(!path.exists())return "";
        try(FileInputStream in=new FileInputStream(path)){
            return Base64.encodeToString(readBounded(in,5*1024*1024),Base64.NO_WRAP);
        }
    }
    void storePhoto(String id,String value)throws Exception{
        byte[] image=Base64.decode(value,Base64.DEFAULT);
        if(image.length<4||image.length>5*1024*1024||(image[0]&255)!=255||(image[1]&255)!=216)throw new IOException("凭证图片无效或过大");
        File target=picture(id);
        if(target.exists())throw new IOException("附件编号冲突");
        try(FileOutputStream out=new FileOutputStream(target)){out.write(image);out.getFD().sync();}
    }
    synchronized void pruneOrphans() throws Exception {
        if(unreadable||raw==null||!pictures.isDirectory())return;
        File[] files=pictures.listFiles();
        if(files==null)return;
        Set<String> ids=new HashSet<>();
        JSONObject s=new JSONObject(raw);
        ids.add(s.getJSONObject("settings").optString("avatar"));
        JSONArray recs=s.getJSONArray("records");
        for(int i=0;i<recs.length();i++){
            JSONArray photos=recs.getJSONObject(i).optJSONArray("photos");
            if(photos!=null)for(int j=0;j<photos.length();j++)ids.add(photos.optString(j));
        }
        long threshold=System.currentTimeMillis()-86400000L;
        for(File pic:files) {
            String name=pic.getName();
            if(pic.lastModified()<threshold&&name.matches("[A-Za-z0-9_-]{1,90}\\.jpg")&&!ids.contains(name.substring(0,name.length()-4)))pic.delete();
        }
    }
}
