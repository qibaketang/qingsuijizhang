package cn.qingsui.ledger;

import cn.qingsui.ledger.ReceiptDiagnostics.Step;
import cn.qingsui.ledger.ReceiptDiagnostics.Trace;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import org.json.JSONObject;
import java.io.*;
import java.time.*;
import java.util.*;
import static android.provider.DocumentsContract.Document.*;

/** Uses only a folder explicitly selected through the Storage Access Framework. */
final class ScreenshotFolder {
    private final Qingsui app;
    private final ContentResolver cr;
    private Uri bound;
    private final ContentObserver observer;
    private final Runnable changed;
    private final Runnable poll=new Runnable(){
        @Override public void run(){
            if(bound!=null&&app.store.watching()){
                app.requestCheck();
                app.main.postDelayed(this,30000L);
            }
        }
    };
    private static final class Shot {
        final Uri uri;
        final long time;
        final int flags;
        Shot(Uri uri,long time,int flags){this.uri=uri;this.time=time;this.flags=flags;}
    }
    ScreenshotFolder(Qingsui app){
        this.app=app;cr=app.getContentResolver();
        changed=app::requestCheck;
        observer=new ContentObserver(app.main){
            @Override public void onChange(boolean selfChange){
                app.main.removeCallbacks(changed);app.main.postDelayed(changed,1800);
            }
        };
    }
    String location(){return app.settings.getString("treeName","");}
    void grant(Intent data)throws Exception{
        Uri tree=data.getData();
        if(tree==null||!DocumentsContract.isTreeUri(tree))throw new IOException("请选择专用截图目录");
        String id=DocumentsContract.getTreeDocumentId(tree);
        if(id.endsWith(":")||id.endsWith(":DCIM")||id.endsWith(":Pictures")||id.endsWith(":Download"))throw new IOException("请使用单独的截图文件夹");
        int flags=data.getFlags()&(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        if((flags&Intent.FLAG_GRANT_READ_URI_PERMISSION)==0)throw new IOException("目录没有读取权限");
        if((flags&Intent.FLAG_GRANT_WRITE_URI_PERMISSION)!=0){
            cr.takePersistableUriPermission(tree,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        }else cr.takePersistableUriPermission(tree,Intent.FLAG_GRANT_READ_URI_PERMISSION);
        String old=app.settings.getString("tree","");
        app.settings.edit().putString("tree",tree.toString()).putString("treeName",id.substring(Math.max(id.lastIndexOf('/'),id.lastIndexOf(':'))+1))
                .putLong("scanAfter",System.currentTimeMillis()).putInt("treeFlags",flags).putLong("watchAt",0).apply();
        if(!old.isEmpty()&&!tree.toString().equals(old))release(Uri.parse(old));
        app.main.post(()->bind(app.store.watching()));
    }
    void revoke(){
        String old=app.settings.getString("tree","");
        app.settings.edit().remove("tree").remove("treeName").remove("treeFlags").remove("scanAfter").remove("watchAt").apply();
        app.main.post(()->bind(false));
        if(!old.isEmpty())release(Uri.parse(old));
    }
    private void release(Uri uri){
        for(UriPermission grant:cr.getPersistedUriPermissions())if(uri.equals(grant.getUri())){
            int flags=(grant.isReadPermission()?Intent.FLAG_GRANT_READ_URI_PERMISSION:0)|(grant.isWritePermission()?Intent.FLAG_GRANT_WRITE_URI_PERMISSION:0);
            try{cr.releasePersistableUriPermission(uri,flags);}catch(Exception ignored){}
        }
    }
    void bind(boolean on){
        String saved=app.settings.getString("tree","");
        Uri next=on&&!saved.isEmpty()?Uri.parse(saved):null;
        if(Objects.equals(next,bound))return;
        if(bound!=null){
            cr.unregisterContentObserver(observer);
            app.main.removeCallbacks(poll);
            app.main.removeCallbacks(changed);
            if(!on)app.settings.edit().putLong("pausedAt",System.currentTimeMillis()).apply();
        }
        bound=next;
        if(bound==null)return;
        if(app.settings.contains("pausedAt"))app.settings.edit().remove("pausedAt").putLong("scanAfter",System.currentTimeMillis()).apply();
        try{
            cr.registerContentObserver(bound,true,observer);
            cr.registerContentObserver(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,true,observer);
        }catch(RuntimeException ignored){}
        app.main.postDelayed(poll,3000);
    }
    void scan()throws Exception{
        if(!app.store.watching())return;
        String saved=app.settings.getString("tree","");
        if(saved.isEmpty())return;
        Uri root=Uri.parse(saved);
        Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(root,DocumentsContract.getTreeDocumentId(root));
        long now=System.currentTimeMillis();
        long after=app.settings.getLong("scanAfter",now);
        ArrayList<Shot> shots=new ArrayList<>();
        try(Cursor c=cr.query(children,new String[]{COLUMN_DOCUMENT_ID,COLUMN_MIME_TYPE,COLUMN_LAST_MODIFIED,COLUMN_SIZE,COLUMN_FLAGS},null,null,null)){
            if(c==null)throw new IOException("无法访问截图目录");
            while(c.moveToNext()){
                String mime=c.getString(1);long time=c.getLong(2);
                if(mime==null||!mime.startsWith("image/")||time<=after||time>now-1200||c.getLong(3)<=0||c.getLong(3)>26L*1024*1024)continue;
                shots.add(new Shot(DocumentsContract.buildDocumentUriUsingTree(root,c.getString(0)),time,c.getInt(4)));
            }
        }
        shots.sort(Comparator.comparingLong(x->x.time));
        int scanned=0;
        long persisted=after;
        for(Shot shot:shots){
            if(!app.store.watching()||!saved.equals(app.settings.getString("tree","")))return;
            if(scanned>=12&&shot.time>persisted)break;
            Trace trace=app.diagnostics.begin(ReceiptDiagnostics.Source.LOCAL,ReceiptDiagnostics.Entry.FOLDER);
            try{
                String output=ReceiptOcr.read(app,shot.uri);
                trace.mark(output.isEmpty()?Step.OCR_EMPTY:Step.OCR_OK);
                if(!app.store.watching()||!saved.equals(app.settings.getString("tree",""))){trace.mark(Step.DISABLED);return;}
                JSONObject p=app.ingest("",output,"folder",shot.time);
                trace.mark(p==null?Step.SKIPPED:"booked".equals(p.optString("status"))?Step.BOOKED:Step.PENDING);
                if(p!=null&&"booked".equals(p.optString("status"))&&app.store.removeScreenshot()
                        &&(shot.flags&FLAG_SUPPORTS_DELETE)!=0
                        &&(app.settings.getInt("treeFlags",0)&Intent.FLAG_GRANT_WRITE_URI_PERMISSION)!=0
                        &&saved.equals(app.settings.getString("tree",""))){
                    try{DocumentsContract.deleteDocument(cr,shot.uri);}catch(Exception ex){app.report("已入账，原截图未能删除",ex);}
                }
            }catch(Exception ex){trace.mark(Step.ERROR);app.report("有图片未识别，请手动核对",ex);}
            persisted=shot.time;scanned++;
        }
        if(saved.equals(app.settings.getString("tree","")))app.settings.edit().putLong("scanAfter",persisted).putLong("watchAt",now).apply();
    }
}
