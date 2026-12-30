package cn.qingsui.ledger;

import android.annotation.SuppressLint;
import android.view.View;
import android.webkit.*;
import java.io.*;
import java.util.Collections;

/** Both app and receipt sheet load the same sealed, network-disabled local assets. */
final class OfflinePage {
    static final String ORIGIN="https://appassets.androidplatform.net/";
    @SuppressLint("SetJavaScriptEnabled")
    static void configure(WebView web,Runnable gone){
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings w=web.getSettings();
        w.setJavaScriptEnabled(true);w.setDomStorageEnabled(true);
        w.setAllowFileAccess(false);w.setAllowContentAccess(false);
        w.setBlockNetworkLoads(true);
        w.setJavaScriptCanOpenWindowsAutomatically(false);
        w.setSupportMultipleWindows(false);
        w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        w.setCacheMode(WebSettings.LOAD_NO_CACHE);w.setTextZoom(100);
        WebView.setWebContentsDebuggingEnabled(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                String url=req.getUrl().toString();
                if(url.startsWith(ORIGIN)){
                    String name=url.substring(ORIGIN.length());
                    if(name.equals("index.html")||name.equals("app.js")||name.equals("ledger.js")||name.equals("app.css")||
                            name.equals("receipt.html")||name.equals("receipt.js")){
                        String type=name.endsWith(".js")?"application/javascript":name.endsWith(".css")?"text/css":"text/html";
                        try{
                            return new WebResourceResponse(type,"UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),view.getContext().getAssets().open(name));
                        }catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Missing",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail){
                gone.run();
                return true;
            }
        });
    }
}
