package cn.qingsui.ledger;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.view.*;
import android.widget.*;
import java.io.OutputStream;

/** This fixture is installed as a separate test APK only on the project's own emulator. */
public class FixtureActivity extends Activity {
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        if(!Build.MODEL.contains("sdk")&&!Build.HARDWARE.matches("ranchu|goldfish")){
            finish();return;
        }
        int which=getIntent().getIntExtra("case",0);
        LinearLayout box=new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(48,140,48,48);
        box.setBackgroundColor(Color.WHITE);
        setContentView(box);
        add(box,"青穗测试样例 · 不涉及真实交易",15);
        switch(which){
            case 80:case 81:case 82:case 83:case 84:case 85:case 86:case 87:case 88:
            case 89:case 90:case 91:case 92:case 93:case 94:case 95:case 96:case 97:case 98:case 99:case 100:
            case 101:case 102:case 103:case 104:case 105:case 106:case 107:
            case 108:case 109:case 110:case 111:
                contextCase(box,which);break;
            case 1:post("支付成功，支付金额：￥16.80\n商户名称：小满食堂\n交易单号：TEST202612250001");break;
            case 2:
                add(box,"支付成功",30);add(box,"支付金额：￥16.80",30);add(box,"商户名称：小满食堂",24);
                add(box,"交易单号：TEST202612250001",16);break;
            case 3:
                add(box,"支付成功",30);add(box,"实付金额：¥25.40",30);add(box,"商户名称：清泉咖啡",24);
                add(box,"交易单号：TEST202612250002",16);break;
            case 4:post("订单待付款 99.99元，去支付");break;
            case 5:post("支付成功 3000元，验证码 123456");break;
            case 6:post("退款成功，退款金额 5.20元\n商户名称：样例餐厅\n交易单号：TEST202612250003");break;
            case 43:case 44:case 45:case 46:case 47:case 48:case 49:case 50:case 51:case 52:case 53:
                sendReceipt(which!=46&&which!=52&&which!=53);break;
            case 54:billList(box);break;
            case 55:case 56:case 57:case 58:drawReceiptLinks(box,which);break;
            case 73:case 74:case 75:case 76:case 77:case 78:case 79:
                box.removeAllViews();
                View orders=new View(this);
                orders.setContentDescription("全部账单，按钮");
                box.addView(orders,new LinearLayout.LayoutParams(45,35));
                add(box,"湖畔书店",23);add(box,"−58.75",34);
                add(box,which==75?"待付款":"交易成功",18);
                add(box,"付款时间",16);add(box,"星期五",15);
                add(box,"2026-12-18 14:12:16",17);
                add(box,"支付方式 余额",16);
                add(box,"交易对方 湖畔书店",16);
                add(box,"商品说明 图书",16);
                add(box,which==74?"70.00":"63.00",17);
                add(box,"优惠详情",17);add(box,"−4.25",17);
                add(box,"退款/售后",16);
                if(which!=78)add(box,"流水号 DEMO88991122",15);
                if(which==76)add(box,"交易时间 2026-12-19 18:00",16);
                if(which==77)add(box,"请输入支付密码",16);
                if(which!=79)add(box,"交易明细",16);
                add(box,"全部账单",16);
                for(int i=0;i<box.getChildCount();i++)box.getChildAt(i).setPadding(8,9,8,9);
                break;
            case 69:case 70:case 71:case 72:
                box.removeAllViews();
                add(box,"账单详情",22);
                if(which<71){
                    add(box,"花呗还款",25);add(box,"321.65",36);
                    add(box,which==69?"还款成功":"本期应还",18);
                    add(box,"付款方式",18);add(box,"余额",18);
                    add(box,"我的订单",17);
                }else{
                    add(box,"山间超市",22);add(box,"-36.70",34);add(box,"交易成功",18);
                    add(box,"付款时间",17);add(box,"2026-12-16 19:45",17);
                    add(box,"付款方式",17);add(box,"余额",17);
                    add(box,which==71?"40.00":"41.00",17);add(box,"平台优惠明细",17);add(box,"-3.30",17);
                    add(box,"交易单号 TEST12345678",15);
                }
                add(box,"全部账单",17);break;
            case 63:case 64:case 65:case 66:case 67:case 68:
                box.removeAllViews();
                View backToOrders=new View(this);
                backToOrders.setContentDescription("全部账单，按钮");
                box.addView(backToOrders,new LinearLayout.LayoutParams(50,50));
                add(box,which==68?"订单详情":"交易详情",24);
                add(box,"林间文具店",24);
                add(box,"−1,263.78",38);
                add(box,which==64?"待付款":which==65?"退款处理中":"已完成",20);
                add(box,"付款时间",17);
                add(box,"2026-12-16 19:45:26",18);
                add(box,"支付方式",17);
                add(box,"余额",18);
                add(box,"已优惠 8.12元",18);
                add(box,"查看物流",18);
                add(box,"退款/售后",18);
                if(which==66){add(box,"第二家商店",18);add(box,"-22.81",18);}
                if(which==67)add(box,"输入支付密码",18);
                add(box,"全部账单",18);break;
            case 59:case 60:case 61:case 62:
                box.removeAllViews();
                View menu=new View(this);
                menu.setContentDescription("查看我的订单，按钮");
                box.addView(menu,new LinearLayout.LayoutParams(50,50));
                add(box,"山间超市",25);add(box,"-33.70",38);
                add(box,"交易成功",19);add(box,"付款方式",18);add(box,"支付宝余额",18);
                add(box,"交易时间",18);add(box,"2026-12-20 14:39",18);
                add(box,"交易对方",18);add(box,"山间超市",18);
                add(box,"商家订单号",18);add(box,"STORE12123456",18);
                if(which==60)add(box,"输入支付密码",20);
                else if(which==61){add(box,"第二家门店",20);add(box,"-12.80",20);}
                else if(which==62)add(box,"待付款",20);
                add(box,"账单详情",18);add(box,"全部账单",18);break;
            case 7:sendReceipt(true);break;
            case 8:post("支付成功，支付金额：￥31.01\n商户名称：已禁用渠道");break;
            case 9:post("支付成功，支付金额：¥1.00\n支付金额：¥2.00\n商户名称：测试商户");break;
            case 10:sendReceipt(false);break;
            case 11:water(box,false);break;
            case 12:water(box,true);break;
            case 13:wechat("微信","[1条] 微信支付: 你向花园面馆付款 13.80元\n交易单号 WX00123456789",false);break;
            case 14:
                add(box,"支付成功",30);add(box,"￥13.80",38);add(box,"花园面馆",20);
                add(box,"交易单号 WX00123456789",20);break;
            case 15:wechat("微信","微信支付凭证\n支付金额：￥36.70\n收款方：小满商店\n交易单号 WX00123456790",true);break;
            case 16:wechat("同学群","微信支付: 支付成功 667.88元",false);break;
            case 17:
                add(box,"全部账单",26);add(box,"花园面馆",20);add(box,"-13.80",24);
                add(box,"小满商店",20);add(box,"-36.70",24);break;
            case 18:
                add(box,"支付成功",30);add(box,"￥8.88",38);add(box,"商户名称 果园小铺",20);
                churn(box);break;
            case 19:
                add(box,"待付款",30);add(box,"￥42.80",35);
                Button pay=new Button(this);pay.setText("确认付款");box.addView(pay);
                pay.setOnClickListener(v->box.postDelayed(()->{
                    box.removeAllViews();add(box,"支付成功",30);add(box,"￥42.80",38);
                    add(box,"商户名称 小城茶馆",20);add(box,"交易单号 WXPAY20261228001",16);
                    churn(box);
                },800));
                break;
            case 20:
                add(box,"微信支付",18);add(box,"交易详情",26);
                add(box,"云间书店",24);add(box,"-12.50",31);add(box,"当前状态",20);add(box,"支付成功",20);
                add(box,"支付方式 零钱",17);add(box,"交易单号 RACE2026122801",17);
                box.postDelayed(()->wechat("微信支付","你向云间书店付款 12.50元\n交易单号 RACE2026122801",false),5300);
                break;
            case 21:drawDetail(box,true);break;
            case 22:drawDetail(box,false);break;
            case 23:
                add(box,"账单详情",26);add(box,"湖畔小吃店",24);add(box,"−55.00",32);
                add(box,"当前状态",20);add(box,"支付成功",20);add(box,"交易时间 2026-12-26 20:46",18);churn(box);break;
            case 24:
                add(box,"支付成功",26);add(box,"支付金额 ¥8.88",28);add(box,"商户名称 果园小铺",20);
                add(box,"交易单号 WXPAY20261228002",18);break;
            case 25:
                add(box,"支付成功",26);add(box,"支付金额 ¥8.88",28);add(box,"商户名称 果园小铺",20);
                add(box,"交易单号 WXPAY20261228003",18);break;
            case 26:
                add(box,"支付失败",25);add(box,"请输入密码",25);add(box,"¥99.99",30);break;
            case 27:
                add(box,"转账详情",26);add(box,"小满",24);add(box,"+80.98",32);add(box,"当前状态 已收款",20);break;
            case 28:
                add(box,"微信支付 一心便利店 −27.61 当前状态 支付成功 商品 生活日用品 交易单号 DOC20261228001",18);churn(box);break;
            case 29:
                add(box,"支付成功",25);add(box,"订单金额：¥39.00",18);add(box,"实付金额",18);add(box,"￥32.50",28);
                add(box,"立减",18);add(box,"-6.50",18);add(box,"商户名称 早安面包店",18);add(box,"交易单号 DISCOUNT2026122801",16);break;
            case 30:
                add(box,"账单详情",18);add(box,"小满便利店",22);add(box,"-40.20",28);
                add(box,"当前状态",15);add(box,"支付成功",17);add(box,"交易单号 DOC20261228003",14);break;
            case 31:
                add(box,"订单待付款",20);add(box,"¥28.43",26);
                Button slow=new Button(this);slow.setText("确认支付");box.addView(slow);
                slow.setOnClickListener(v->{
                    box.removeAllViews();add(box,"即将进行支付",22);
                    box.postDelayed(()->{
                        box.removeAllViews();add(box,"支付成功",24);add(box,"￥28.43",34);add(box,"商户名称 橘子茶饮店",18);add(box,"交易单号 DELAY20261228002",16);
                    },7400);
                });break;
            case 32:
                add(box,"账单详情",20);add(box,"交易状态",18);add(box,"支付成功",18);add(box,"¥9.75",23);
                add(box,"交易对方 测试面馆",18);add(box,"交易单号 DOC20261228009",16);
                box.postDelayed(()->finish(),2900);break;
            case 34:drawDetail(box,false);break;
            case 35:box.removeAllViews();box.setBackgroundColor(Color.WHITE);break;
            case 36:
                add(box,"微信红包",28);add(box,"红包详情",24);add(box,"+6.66",30);add(box,"已存入零钱",20);break;
            case 37:
                add(box,"退款详情",25);add(box,"退款成功",22);add(box,"退款金额 26.58元",25);add(box,"原支付金额 65.00元",18);break;
            case 38:
                add(box,"交易详情",24);add(box,"清泉服务中心",25);add(box,"-29.80",28);
                add(box,"当前状态 支付成功",18);add(box,"付款码支付",16);add(box,"查看全部账单",16);
                add(box,"交易单号 TESTNEW20261228001",15);break;
            case 39:
                add(box,"微信支付凭证",26);add(box,"支付金额 9.90元",22);add(box,"付款方式 零钱",18);break;
            case 40:
                add(box,"返回",15);add(box,"进入全部账单",15);
                box.postDelayed(()->{box.removeAllViews();add(box,"转账详情",22);add(box,"+88.11",32);add(box,"已收款",20);},820);break;
            case 41:
                add(box,"账单详情",24);add(box,"测试店铺乙",22);add(box,"-45.80",30);add(box,"当前状态 支付成功",20);
                add(box,"交易单号 SAMPLE449900001",18);break;
            case 42:
                add(box,"订单详情",20);add(box,"待付款",20);add(box,"订单金额 ￥109.00",30);break;
            case 33:
                add(box,"账单详情",20);add(box,"支付成功",20);add(box,"￥79.30",22);add(box,"商品说明 书籍",20);
                add(box,"交易单号 DOC20261228010",17);churn(box);break;
            default:add(box,"未选择交易",18);
        }
    }
    private void rows(LinearLayout box,String... values){
        box.removeAllViews();
        for(String text:values)add(box,text,19);
    }
    private void contextCase(LinearLayout box,int which){
        String suffix="R"+getIntent().getIntExtra("sequence",0);
        switch(which){
            case 108:
                rows(box,"景区服务","官方社群","获取攻略","游船票","点击购买","一日游","热门景点","首页","景区客服");
                break;
            case 109:
                rows(box,"账单详情","全部账单","清溪超市湖畔店","-40.47","交易成功","支付时间","2026-12-29 18:07:59",
                    "付款方式","花呗","商品说明","12345678901234567890123456","支付奖励","立即领取8积分",
                    "收单机构","示例支付公司","清算机构","示例清算","收款方全称","清溪超市公司","推荐服务",
                    "利息7.2折，立减25.12元","去分期","账单管理","账单分类","日用百货");
                break;
            case 110:
                box.removeAllViews();
                box.postDelayed(()->rows(box,"账单详情","全部账单"),300);
                box.postDelayed(()->rows(box,"账单详情","全部账单","清溪超市湖畔店","-40.47","交易成功",
                    "支付时间 2026-12-29 18:07:59","付款方式 花呗","商品说明 1234567890123456","推荐服务","利息7.2折，立减25.12元","去分期"),1350);
                break;
            case 111:
                rows(box,"账单详情 全部账单","清溪超市湖畔店","-40.47","交易成功","支付时间 2026-12-29 18:07:59",
                    "付款方式 花呗","推荐服务","利息7.2折，立减25.12元","去分期");
                break;
            case 101:
                drawDetail(box,false);
                setTitle("账单详情");
                WindowManager.LayoutParams params=getWindow().getAttributes();
                params.setTitle("账单详情");getWindow().setAttributes(params);
                break;
            case 102:case 105:case 106:case 107:
                opaquePage(box,which);break;
            case 103:
                box.removeAllViews();
                box.postDelayed(()->rows(box,"消息中心","查看账单详情","优惠专场","支付成功后可领取"),510);break;
            case 104:
                drawDetail(box,false);box.postDelayed(this::finish,450);break;
            case 80:
                rows(box,"首页","最近交易","青禾奶茶店","−9.90","支付成功","查看更多");
                churn(box);break;
            case 81:
                rows(box,"消息中心","支付成功","￥26.80","查看账单详情");break;
            case 82:
                rows(box,"优惠中心","当前状态","已领取","领券立减","−9.00","详情");churn(box);break;
            case 83:
                rows(box,"支付成功后即可领取","￥88.00","完成任务");break;
            case 84:
                rows(box,"返回","网页加载中");
                box.postDelayed(()->rows(box,"交易详情","初夏花房","−24.35","当前状态","交易成功","交易单号 SLOWPAY16394"),3100);
                break;
            case 85:
                rows(box,"账单详情","小村茶社","−12.30","交易成功","交易单号 BRIEF205689");
                box.postDelayed(()->rows(box,"全部账单","小村茶社","−12.30","南江超市","−24.70"),245);
                break;
            case 86:
                rows(box,"等待支付","¥47.21");
                Button pay=new Button(this);pay.setText("确认付款");box.addView(pay);
                pay.setOnClickListener(v->box.postDelayed(()->{
                    rows(box,"支付成功","￥47.21","门店名称 星河茶室","交易单号 TESTLIVE86123"+suffix);
                    churn(box);
                },660));break;
            case 87:
                rows(box,"支付成功","实付金额 ¥41.75","商户名称 晴天咖啡","交易单号 TESTLIVE87123");break;
            case 88:
                rows(box,"购买记录","创建时间 2026年11月1日 09:10","商品金额 ¥199.00","运费 ¥9.00","已减免 ¥5.00",
                    "本单实付（元） 203.00","店铺名称 柳溪手作","支付完成时间 2026-12-19 13:24:10","商品标题 拼图","订单编号 MYORDER8855"+suffix);
                churn(box);break;
            case 89:
                rows(box,"全部账单，按钮","秋林书店","−62.75","交易成功","付款时间","星期五","2026-12-18 14:12:16",
                    "支付方式 余额","交易对方 秋林书店","商品说明 图书","67.00","优惠详情","−4.25","流水号 DEMOBREAK8923","全部账单");
                for(int i=0;i<box.getChildCount();i++)box.getChildAt(i).setPadding(8,9,8,9);
                break;
            case 90:
                rows(box,"账单详情","已支付","支付金额 ¥11.00","支付金额 ¥12.00","商户名称 云山咖啡","账户余额 439.00","订单号 DEMOTOTAL900");break;
            case 91:
                rows(box,"账单详情","交易成功","商户名称 松山文具店","商品说明 彩笔","交易时间 2026-12-21 17:34","交易单号 DEMOPARTIAL1001");break;
            case 92:
                rows(box,"小城茶馆","−42.98","更多服务");break;
            case 93:
                rows(box,"全部账单");
                Button link=new Button(this);link.setText("查看账单详情");box.addView(link);
                link.setOnClickListener(v->drawDetail(box,false));break;
            case 94:
                rows(box,"账单详情","凌晨早餐铺","−16.30","交易成功","交易单号 TESTQUIET94238");
                Button more=new Button(this);more.setText("查看优惠详情");box.addView(more);
                more.setOnClickListener(v->add(box,"会员特权",16));churn(box);break;
            case 95:
                rows(box,"交易详情","测试杂货社","−26.75","当前状态 已付款","交易单号 TESTCHANGE95");
                box.postDelayed(()->rows(box,"交易详情","小林餐厅","−23.40","当前状态 已付款","交易单号 TESTCHANGE96"),170);break;
            case 96:
                rows(box,"订单详情","商品原价 89.00元","提交订单");break;
            case 97:
                rows(box,"全部账单");
                Button async=new Button(this);async.setText("查看账单详情");box.addView(async);
                async.setOnClickListener(v->box.postDelayed(()->drawDetail(box,false),120));break;
            case 98:
                drawDetail(box,false);
                if(Build.VERSION.SDK_INT>=28)box.setAccessibilityPaneTitle("微信支付凭证");
                break;
            case 99:
                rows(box,"账单详情","交易成功","付款方 本人","收款方 暖阳面馆","￥18.00","订单金额 ￥20.00","优惠 2.00元");break;
            case 100:
                rows(box,"订单详情","商家名称 晨曦文具","商品总额 35.00元","实付 29.80元","店铺优惠 3.20元","平台优惠 2.00元","支付时间 2026-12-22 13:40");break;
        }
    }
    private void opaquePage(LinearLayout box,int which){
        box.removeAllViews();
        View canvas=new View(this){
            @Override protected void onDraw(Canvas c){
                String[] text=switch(which){
                    case 102 -> new String[]{"今日精选","每周读书计划","限时优惠 ￥9.90","点击查看详情"};
                    case 105 -> new String[]{"账单","本月支出 -58.30","晨光面馆 -20.00","茶室 -38.30"};
                    case 106 -> new String[]{"湖畔书店","-58.75","当前状态   支付成功","商品说明   图书",
                        "支付时间   2026-12-18 14:12:16","支付方式   零钱","交易单号   TESTWX1114002"};
                    default -> new String[]{"湖畔书店","-58.75","输入支付密码","付款方式   零钱","支付金额   58.75元"};
                };
                Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
                p.setColor(Color.BLACK);
                for(int i=0;i<text.length;i++){
                    p.setTextSize(i==1?50:35);
                    c.drawText(text[i],42,94+120*i,p);
                }
            }
        };
        canvas.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        box.addView(canvas,new LinearLayout.LayoutParams(-1,1150));
        box.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
    }
    private void churn(LinearLayout box){
        TextView ad=new TextView(this);box.addView(ad);
        ad.post(new Runnable(){
            int step=0;
            @Override public void run(){
                ad.setText("会员权益 · 领取优惠券 "+(++step)+"元");
                if(step<420)ad.postDelayed(this,480);
            }
        });
    }
    private void billList(LinearLayout box){
        box.removeAllViews();
        add(box,"全部账单",28);
        Button first=new Button(this);first.setText("查看交易明细");box.addView(first);
        Button next=new Button(this);next.setText("查看转账凭证");box.addView(next);
        first.setOnClickListener(v->detail(box,false));
        next.setOnClickListener(v->detail(box,true));
    }
    private void detail(LinearLayout box,boolean transfer){
        box.removeAllViews();
        add(box,transfer?"转账凭证":"交易记录详情",26);
        add(box,transfer?"枫叶花店":"白云餐厅",26);
        add(box,transfer?"+37.08":"-23.47",36);
        add(box,transfer?"已收款":"交易成功",22);
        add(box,transfer?"交易单号 DEMOX546666":"交易单号 DEMOX545555",18);
        Button exit=new Button(this);exit.setText("返回全部账单");box.addView(exit);
        exit.setOnClickListener(v->billList(box));
    }
    private void water(LinearLayout box,boolean split){
        box.removeAllViews();box.setGravity(Gravity.CENTER_HORIZONTAL);box.setPadding(35,130,35,12);
        TextView mark=new TextView(this);mark.setText("水");mark.setGravity(Gravity.CENTER);
        mark.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        mark.setTextColor(0xff277d97);mark.setTextSize(20);
        android.graphics.drawable.GradientDrawable logo=new android.graphics.drawable.GradientDrawable();
        logo.setColor(0xffe2f3f6);logo.setShape(android.graphics.drawable.GradientDrawable.OVAL);
        mark.setBackground(logo);
        LinearLayout.LayoutParams icon=new LinearLayout.LayoutParams(96,96);icon.topMargin=48;box.addView(mark,icon);
        add(box,"清泉自来水有限公司",19);
        ((TextView)box.getChildAt(1)).setGravity(Gravity.CENTER);
        if(split){add(box,"−",17);add(box,"29",19);add(box,".80",19);}
        else{add(box,"−29.80",34);((TextView)box.getChildAt(2)).setGravity(Gravity.CENTER);}
        add(box,"当前状态",14);add(box,"支付成功",14);
        add(box,"商品",14);add(box,"自来水水费缴纳，清泉城市服务有限公司",14);
        add(box,"支付时间",14);add(box,"2026年12月20日 09:30:12",14);
        add(box,"支付方式",14);add(box,"零钱",14);
        add(box,"交易单号",14);add(box,"WATER20261220001",14);
        churn(box);
    }
    private void drawReceiptLinks(LinearLayout box,int which){
        box.removeAllViews();
        View image=new View(this){
            @Override protected void onDraw(Canvas c){
                Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
                p.setColor(Color.BLACK);p.setTextSize(43);
                if(which==57){
                    c.drawText("全部账单",225,123,p);
                    c.drawText("春天超市     -36.70",95,342,p);
                    c.drawText("晨光面馆     -18.40",95,510,p);
                    return;
                }
                c.drawText("账单详情",233,75,p);
                c.drawText("春天超市",233,207,p);
                p.setTextSize(78);c.drawText("-36.70",190,335,p);
                p.setTextSize(38);c.drawText("当前状态      支付成功",44,480,p);
                c.drawText("商品说明      日用品",44,568,p);
                c.drawText("支付时间      2026-12-20 14:39",44,657,p);
                c.drawText("付款方式      零钱",44,745,p);
                c.drawText("交易单号      DEMO55129123",44,833,p);
                c.drawText("账单服务",42,1000,p);
                c.drawText(which==56?"输入支付密码":which==58?"待付款":"全部账单",42,1100,p);
                c.drawText("本月支出    987.65",42,1195,p);
            }
        };
        image.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        box.addView(image,new LinearLayout.LayoutParams(-1,1280));
    }
    private void drawDetail(LinearLayout box,boolean title){
        box.removeAllViews();if(title)add(box,"账单详情",19);
        View image=new View(this){
            @Override protected void onDraw(Canvas c){
                Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setColor(Color.BLACK);p.setTextSize(42);
                c.drawText("青禾水果店",150,100,p);p.setTextSize(62);
                c.drawText("-21.35",154,218,p);p.setTextSize(37);
                c.drawText("当前状态   支付成功",34,344,p);
                c.drawText("支付金额   21.35元",34,439,p);
                c.drawText("付款方式   零钱",34,539,p);
            }
        };
        image.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);box.addView(image,new LinearLayout.LayoutParams(-1,760));
    }
    private void wechat(String title,String body,boolean messages){
        NotificationManager manager=getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("fixture","Test",NotificationManager.IMPORTANCE_DEFAULT));
        Notification.Builder b=new Notification.Builder(this,"fixture").setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(title).setContentText(body).setAutoCancel(true);
        if(messages)b.setStyle(new Notification.MessagingStyle("模拟用户")
                .addMessage("支付成功 999.98元",System.currentTimeMillis()-660000,"微信支付")
                .addMessage(body,System.currentTimeMillis(),"微信支付"));
        else b.setStyle(new Notification.BigTextStyle().bigText(body));
        Notification n=b.build();
        int id=getIntent().getIntExtra("case",0);
        manager.notify(id,n);boxAgain(manager,id,n);
    }
    private void boxAgain(NotificationManager manager,int id,Notification n){
        getWindow().getDecorView().postDelayed(()->manager.notify(id,n),630);
    }
    private void add(LinearLayout parent,String text,int size){
        TextView t=new TextView(this);t.setText(text);t.setTextColor(0xff111111);t.setTextSize(size);t.setPadding(8,28,8,28);parent.addView(t);
    }
    private void post(String body){
        NotificationManager manager=getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("fixture","Test",NotificationManager.IMPORTANCE_DEFAULT));
        Notification n=new Notification.Builder(this,"fixture").setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("青穗测试 · 交易提醒").setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true).build();
        manager.notify(getIntent().getIntExtra("case",0),n);
    }
    private void sendReceipt(boolean share){
        try{
            Bitmap image=Bitmap.createBitmap(1000,1400,Bitmap.Config.ARGB_8888);
            Canvas c=new Canvas(image);c.drawColor(Color.WHITE);
            Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setColor(Color.BLACK);p.setTextSize(58);
            int which=getIntent().getIntExtra("case",0);
            if(which==43||which==46){
                c.drawText("微信支付",390,105,p);
                c.drawText("账单详情",390,238,p);
                c.drawText(which==43?"清泉自来水有限公司":"林记早餐店",225,382,p);
                p.setTextSize(88);
                c.drawText(which==43?"−29.80":"-18.70",338,555,p);
                p.setTextSize(43);
                c.drawText("当前状态         支付成功",89,770,p);
                c.drawText(which==43?"商品说明         水费缴纳":"商品说明         早餐套餐",89,892,p);
                c.drawText("支付时间        2026-11-12 09:36:18",89,1010,p);
                c.drawText("付款方式         零钱",89,1128,p);
                c.drawText("查看全部账单",357,1250,p);
            }else if(which==44){
                c.drawText("支付宝",390,134,p);c.drawText("交易详情",330,306,p);
                c.drawText("交易对方    街角超市",98,556,p);
                c.drawText("商品说明    日用品",98,755,p);
                p.setTextSize(45);c.drawText("交易时间  2026年11月18日 19:25",98,951,p);
            }else if(which==45){
                c.drawText("全部账单",335,141,p);
                c.drawText("小满食堂         -12.50",85,385,p);
                c.drawText("月光超市         -32.60",85,550,p);
            }else if(which==47){
                c.drawText("支付宝",390,114,p);c.drawText("交易成功",349,290,p);
                c.drawText("青禾服装店",310,420,p);p.setTextSize(82);
                c.drawText("-1,585.69",271,575,p);p.setTextSize(40);
                c.drawText("订单金额   1,609.85元",114,840,p);
                c.drawText("优惠金额   24.16元",114,940,p);
                c.drawText("交易时间   2026-11-10 08:22:11",114,1060,p);
            }else if(which==48){
                c.drawText("微信支付凭证",302,140,p);c.drawText("支付成功",340,328,p);
                c.drawText("支付金额      ￥42.60",93,555,p);
                c.drawText("收款方        海景餐厅",93,716,p);
                p.setTextSize(48);c.drawText("支付时间    2026-11-20 12:35",93,894,p);
                c.drawText("交易单号    DEMO20261234567890",93,1005,p);
            }else if(which==49){
                c.drawText("支付宝",390,114,p);c.drawText("账单详情",349,240,p);
                c.drawText("蓝天商店",338,383,p);p.setTextSize(86);
                c.drawText("-1,585.69",271,540,p);p.setTextSize(49);
                c.drawText("交易成功",360,677,p);
                c.drawText("订单金额   1,609.85元",114,817,p);
                c.drawText("红包       -24.16元",114,938,p);
                c.drawText("交易时间   2026-11-10 08:22:11",114,1060,p);
            }else if(which==50){
                c.drawText("支付宝",390,114,p);c.drawText("退款详情",349,240,p);
                c.drawText("充电服务站",328,380,p);p.setTextSize(86);
                c.drawText("+26.58",333,540,p);p.setTextSize(49);
                c.drawText("退款成功",360,682,p);
                c.drawText("原支付金额      30.00元",100,865,p);
                c.drawText("退款时间   2026-11-10 20:55:11",100,1004,p);
            }else if(which==51){
                c.drawText("微信支付",365,120,p);c.drawText("账单详情",356,253,p);
                c.drawText("交易对方      街角超市",100,411,p);
                c.drawText("商品说明      日用品",100,540,p);
                c.drawText("账户余额",104,704,p);c.drawText("520.67",110,814,p);
                p.setTextSize(45);
                c.drawText("交易时间    2026-11-18 19:25",99,945,p);
                c.drawText("交易单号    DEMO202689999876",99,1072,p);
            }else if(which==52){
                c.drawText("微信支付",380,128,p);c.drawText("账单详情",369,259,p);
                c.drawText("春天超市",365,421,p);p.setTextSize(84);
                c.drawText("-32.70",339,590,p);p.setTextSize(48);
                c.drawText("当前状态       支付成功",102,787,p);
                c.drawText("商品说明       牛奶面包",102,912,p);
                c.drawText("支付时间       2026-11-16 07:36",102,1064,p);
            }else if(which==53){
                // Deliberately blank image to exercise a failed replacement.
            }else{
                c.drawText("支付成功",350,240,p);
                c.drawText(share?"实付金额  36.50 元":"实付金额  57.30 元",180,490,p);
                c.drawText("商户名称  青穗咖啡店",130,670,p);
                p.setTextSize(36);c.drawText("青穗记账测试样例",330,1050,p);
            }
            ContentValues row=new ContentValues();
            row.put(MediaStore.Images.Media.DISPLAY_NAME,"QingsuiFixture"+which+"-"+System.currentTimeMillis()+".png");
            row.put(MediaStore.Images.Media.MIME_TYPE,"image/png");
            row.put(MediaStore.Images.Media.RELATIVE_PATH,"Pictures/QingsuiFixtures");
            row.put(MediaStore.Images.Media.IS_PENDING,1);
            ContentResolver cr=getContentResolver();
            Uri uri=cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,row);
            try(OutputStream out=cr.openOutputStream(uri)){image.compress(Bitmap.CompressFormat.PNG,100,out);}
            row.clear();row.put(MediaStore.Images.Media.IS_PENDING,0);cr.update(uri,row,null,null);
            image.recycle();
            if(share)startActivity(new Intent(Intent.ACTION_SEND).setType("image/*").setPackage("cn.qingsui.ledger")
                    .putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        }catch(Exception ex){throw new RuntimeException(ex);}
    }
}
