package cn.qingsui.ledger;

import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;

/** Uploads only a passphrase-encrypted archive. No redirects or silent overwrites. */
final class WebDav {
    private static final String KEY="qingsui.webdav.auth.v1", FILE="qingsui-v1.qsbackup";
    private final SharedPreferences pref;
    WebDav(Qingsui app){pref=app.settings;}
    private SecretKey localKey()throws Exception{
        KeyStore keys=KeyStore.getInstance("AndroidKeyStore");keys.load(null);
        if(keys.containsAlias(KEY))return (SecretKey)keys.getKey(KEY,null);
        KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return gen.generateKey();
    }
    private String lock(String value)throws Exception{
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,localKey());
        return Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+"."+Base64.encodeToString(c.doFinal(value.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
    }
    private String unlock(String saved)throws Exception{
        String[] parts=saved.split("\\.");
        if(parts.length!=2)throw new IOException("请重新连接云盘");
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,localKey(),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
        return new String(c.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8);
    }
    String url(){return pref.getString("davUrl","");}
    String user(){return pref.getString("davUser","");}
    long syncedAt(){return pref.getLong("syncedAt",0);}
    void mark(){pref.edit().putLong("syncedAt",System.currentTimeMillis()).apply();}
    synchronized void disconnect()throws Exception{
        pref.edit().remove("davUrl").remove("davUser").remove("davSecret").remove("syncedAt").apply();
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias(KEY))ks.deleteEntry(KEY);
    }
    private static URL endpoint(String base)throws Exception{
        URI dir=new URI(base.endsWith("/")?base:base+"/");
        if(!"https".equalsIgnoreCase(dir.getScheme())||dir.getHost()==null||dir.getRawUserInfo()!=null||dir.getRawQuery()!=null||dir.getRawFragment()!=null)throw new IOException("请填写不含账号或查询参数的 HTTPS 目录地址");
        return dir.resolve(FILE).toURL();
    }
    private static boolean encrypted(byte[] bytes){
        return bytes.length>52&&"QINGSUI1".equals(new String(bytes,0,8,StandardCharsets.US_ASCII));
    }
    private static String required(String value)throws IOException{
        if(value.trim().isEmpty()||value.indexOf('\n')>=0||value.indexOf('\r')>=0)throw new IOException("请检查 WebDAV 配置");
        return value;
    }
    synchronized JSONObject perform(JSONObject arg)throws Exception{
        String action=arg.optString("action");
        boolean config=action.equals("configure"),put=action.equals("put");
        if(!config&&!put&&!"get".equals(action))throw new IOException("不支持的云盘操作");
        String base=required(config?arg.getString("url"):url());
        String user=required(config?arg.getString("user"):user());
        String password=required(config?arg.getString("password"):unlock(pref.getString("davSecret","")));
        URL endpoint=endpoint(base);
        HttpsURLConnection conn=(HttpsURLConnection)endpoint.openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(18000);conn.setReadTimeout(45000);
        conn.setUseCaches(false);
        conn.setRequestProperty("Authorization","Basic "+Base64.encodeToString((user+":"+password).getBytes(StandardCharsets.UTF_8),Base64.NO_WRAP));
        conn.setRequestProperty("Accept","application/octet-stream");
        conn.setRequestMethod(config?"HEAD":put?"PUT":"GET");
        try{
            if(put){
                String etag=arg.optString("etag","");
                if(!etag.isEmpty()&&(!etag.startsWith("\"")||!etag.endsWith("\"")||etag.length()>512||etag.indexOf('\r')>=0||etag.indexOf('\n')>=0))throw new IOException("云盘未提供可用于防覆盖的版本号");
                conn.setRequestProperty(etag.isEmpty()?"If-None-Match":"If-Match",etag.isEmpty()?"*":etag);
                byte[] data=Base64.decode(arg.getString("base64"),Base64.DEFAULT);
                if(!encrypted(data))throw new IOException("云端只接受加密账本");
                conn.setRequestProperty("Content-Type","application/octet-stream");
                conn.setFixedLengthStreamingMode(data.length);conn.setDoOutput(true);
                try(OutputStream out=conn.getOutputStream()){out.write(data);}
            }
            int code=conn.getResponseCode();
            if(code==409||code==412)throw new IOException("云端版本或目录已变动，请重新核对");
            if(code==401||code==403)throw new IOException("云盘拒绝访问，请检查用户名及应用密码");
            if(code>=300&&code<400)throw new IOException("云盘返回重定向，请使用最终 HTTPS 目录");
            if(!(code>=200&&code<300)&&!(code==404&&!put))throw new IOException("云盘请求失败，HTTP "+code);
            JSONObject result=new JSONObject().put("found",code!=404).put("etag",conn.getHeaderField("ETag")==null?"":conn.getHeaderField("ETag"));
            if(config){
                pref.edit().putString("davUrl",base).putString("davUser",user).putString("davSecret",lock(password)).remove("syncedAt").apply();
            }else if(put)mark();
            else if(code!=404){
                try(InputStream stream=conn.getInputStream()){
                    byte[] bytes=LedgerStore.readBounded(stream,29*1024*1024);
                    if(!encrypted(bytes))throw new IOException("云端文件不是青穗加密账本");
                    result.put("base64",Base64.encodeToString(bytes,Base64.NO_WRAP));
                }
            }
            return result;
        }finally{conn.disconnect();}
    }
}
