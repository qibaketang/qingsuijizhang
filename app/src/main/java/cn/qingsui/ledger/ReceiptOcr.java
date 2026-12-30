package cn.qingsui.ledger;

import android.content.Context;
import android.graphics.*;
import android.net.Uri;
import androidx.exifinterface.media.ExifInterface;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.*;
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions;
import java.io.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

/** Decode a sampled image in the app process. No network OCR or bitmap upload. */
final class ReceiptOcr {
    static String read(Context ctx,Uri uri)throws Exception{
        if(uri==null||!"content".equalsIgnoreCase(uri.getScheme()))throw new IOException("请通过系统图库选择图片");
        BitmapFactory.Options opt=new BitmapFactory.Options();
        opt.inJustDecodeBounds=true;
        try(InputStream in=ctx.getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(in,null,opt);}
        if(opt.outWidth<20||opt.outHeight<20||opt.outWidth>50000||opt.outHeight>50000)throw new IOException("无法读取该图片");
        int angle=0;
        try(InputStream in=ctx.getContentResolver().openInputStream(uri)){
            if(in!=null)angle=new ExifInterface(in).getRotationDegrees();
        }catch(IOException ignored){}
        opt.inJustDecodeBounds=false;opt.inSampleSize=1;
        while((long)opt.outWidth*opt.outHeight/opt.inSampleSize/opt.inSampleSize>6500000L)opt.inSampleSize*=2;
        Bitmap image;
        try(InputStream in=ctx.getContentResolver().openInputStream(uri)){image=BitmapFactory.decodeStream(in,null,opt);}
        if(image==null)throw new IOException("无法解码，请使用清晰的 JPG 或 PNG 截图");
        return recognize(image,angle);
    }
    static String recognize(Bitmap image,int angle)throws Exception{
        TextRecognizer ocr=TextRecognition.getClient(new ChineseTextRecognizerOptions.Builder().build());
        try{
            Text result=Tasks.await(ocr.process(InputImage.fromBitmap(image,angle)),45,TimeUnit.SECONDS);
            ArrayList<Text.Line> lines=new ArrayList<>();
            for(Text.TextBlock block:result.getTextBlocks())lines.addAll(block.getLines());
            lines.removeIf(line->line.getBoundingBox()==null);
            lines.sort(Comparator.comparingInt(x->x.getBoundingBox().centerY()));
            StringBuilder text=new StringBuilder();
            int i=0;
            while(i<lines.size()&&text.length()<6400){
                Text.Line first=lines.get(i++);
                ArrayList<Text.Line> row=new ArrayList<>();
                row.add(first);
                Rect box=first.getBoundingBox();
                while(i<lines.size()){
                    Rect other=lines.get(i).getBoundingBox();
                    if(Math.abs(other.centerY()-box.centerY())>Math.min(box.height(),other.height())*.55)break;
                    row.add(lines.get(i++));
                }
                row.sort(Comparator.comparingInt(x->x.getBoundingBox().left));
                for(Text.Line line:row){
                    String v=line.getText().trim().replaceAll("(?<=[\\u4e00-\\u9fff])\\s+(?=[\\u4e00-\\u9fff])","");
                    if(!v.isEmpty())text.append(v).append(' ');
                }
                text.append('\n');
            }
            String s=text.toString().replace(" \n","\n").trim();
            if(s.isEmpty())throw new IOException("没有识别到文字，请换一张清晰截图");
            return s;
        }finally{ocr.close();image.recycle();}
    }
}
