package cn.qingsui.ledger;

import org.junit.Test;
import static org.junit.Assert.*;

public final class ReceiptGateTest {
    private static final String WX="com.tencent.mm", ALI="com.eg.android.AlipayGphone";
    private final ReceiptGate g=new ReceiptGate();
    @Test public void onlyOneEmptyWechatVisitCanBeUsed(){
        open(WX,4,"service.MMWebViewUI",100);
        assertTrue(g.emptyWechatPage(200));
        g.consume("detail");
        for(int i=0;i<100;i++){
            g.signal(WX,4,"service.MMWebViewUI",i%2==0,false,"",1100+i*10);
            assertFalse(g.emptyWechatPage(1100+i*10));
        }
        open(WX,5,"service.MMWebViewUI",3000);
        assertTrue(g.emptyWechatPage(3300));
        g.observedList();assertFalse(g.emptyWechatPage(3500));
        open(WX,6,"service.MMWebViewUI",3800);
        g.waitForResult(3900);assertFalse(g.emptyWechatPage(4600));
        g.manual(WX,6,4600);assertFalse(g.emptyWechatPage(4700));
        open(ALI,7,"service.XRiverActivity",5000);assertFalse(g.emptyWechatPage(5200));
        open(WX,8,"service.WalletActivity",5600);assertFalse(g.emptyWechatPage(6000));
    }
    @Test public void emptyWechatWindowNeedsIndependentOcrProof(){
        String s="泉溪茶室\n-21.35\n当前状态   支付成功\n支付金额   21.35元\n付款方式  零钱";
        assertTrue(ReceiptGate.wechatWindowReceipt(s));
        String imperfect="松月茶室\n-21.35\n当前状态 支付成功\n付欵方式 零钱";
        assertTrue(ReceiptGate.wechatWindowReceipt(imperfect));
        assertFalse(ReceiptGate.wechatWindowReceipt(imperfect.replace("零钱","优惠券")));
        assertFalse(ReceiptGate.wechatWindowReceipt(imperfect.replace("当前状态","活动介绍")));
        assertFalse(ReceiptGate.wechatWindowReceipt(imperfect.replace("-21.35","余额21.35")));
        assertFalse(ReceiptGate.wechatWindowReceipt("消息中心\n"+imperfect));
        assertTrue(ReceiptGate.wechatWindowReceipt("松月商店\n−12.50\n当前状态 支付成功\n商品说明 点心\n支付时间 2026年12月21日 17:36:51"));
        assertTrue(ReceiptGate.wechatWindowReceipt("交易详情\n收款成功\n收款金额 26.00元\n交易时间 2026-12-25 16:52"));
        assertTrue(ReceiptGate.wechatWindowReceipt("账单详情\n林间超市\n-31.20\n付款方式 零钱\n支付时间 2026-12-28 14:31"));
        for(String row:new String[]{"","微信","支付成功\n￥89.00","微信支付\n支付成功后可领取\n100元券",
               "全部账单\n青禾水果店\n-12.40\n-37.80","账单详情\n待付款\n支付金额 9.80元\n付款方式 零钱",
               "微信文章\n支付成功\n¥19.90\n下一篇","交易记录\n"+s,"消息中心\n"+s,"如何查看账单详情\n"+s,
               s+"\n输入支付密码",s+"\n验证码",s+"\n聊天记录",s+"\n-23.00",s+"\n支付失败",s+"\n去付款"})
            assertFalse(row,ReceiptGate.wechatWindowReceipt(row));
    }
    @Test public void onlyExactWindowTitlesCanStandInForAnEmptyTree(){
        assertEquals("账单详情",ReceiptGate.windowCue(" 账单详情 - 微信 "));
        assertEquals("交易明细",ReceiptGate.windowCue("交易明细"));
        assertEquals("全部账单",ReceiptGate.windowCue("全部账单"));
        for(String text:new String[]{null,"","微信","支付成功","我的账单详情","查看账单详情","支付成功后可查看账单详情","任意网页"})
            assertEquals("",ReceiptGate.windowCue(text));
    }
    @Test public void footerCannotReopenDismissedSheetAndRealNavigationStillWorks(){
        open(ALI,14,"service.XRiverActivity",200);
        g.consume("detail");
        assertTrue(g.allowProposal(101));
        assertTrue(g.signal(ALI,14,"",false,false,"全部账单",2000));
        g.consume("detail");
        assertFalse(g.allowProposal(101));
        assertTrue(g.allowProposal(102));
        g.observedList();
        assertTrue(g.allowProposal(102));
        assertFalse(g.allowProposal(102));
        g.manual(ALI,14,3000);
        assertTrue(g.allowProposal(102));
        g.consume("detail");
        assertTrue(g.signal(ALI,14,"",false,true,"确认付款",4000));
        assertTrue(g.allowProposal(102));
        assertEquals("result",g.automaticScene("支付成功\n支付金额 29.80元\n付款时间 2026-12-18 13:20\n付款方式 余额",false,4500));
        assertEquals("detail",g.automaticScene("账单详情\n支付成功\n支付金额 29.80元\n付款时间 2026-12-18 13:20\n付款方式 余额",false,4600));
    }
    @Test public void promotionsFeedsAndGenericClicksStayQuiet(){
        open(WX,4,"service.MMWebViewUI",100);
        for(String text:new String[]{"最近交易\n小满书店\n-32.05","消息中心\n支付成功\n￥19.20\n查看账单详情",
            "支付成功后可领取\n￥88.00","会员中心\n当前状态\n已开通\n优惠券\n¥99.00\n查看账单详情","小满店\n-29.80",
            "订单详情\n商品原价 89.00元\n立即下单","退款详情\n退款处理中\n￥12.00","搜索结果\n交易成功\n¥33.00",
            "支付教程\n支付成功\n金额 29.90","支付成功\n¥19.90\n输入支付密码","聊天记录\n账单详情\n支付成功\n¥19.90"}){
            assertEquals(text,"",g.automaticScene(text,false,150));
        }
        long initial=g.token();
        for(int i=1;i<=200;i++)g.signal(WX,4,"",false,true,"查看优惠详情",100+100L*i);
        assertEquals(initial,g.token());
        assertFalse(g.startCheck(22222));
        assertFalse(g.signal(WX,4,"service.MMWebViewUI",true,false,"",22500));
        assertTrue(g.signal(WX,4,"",false,true,"查看账单详情",23000));
        assertEquals("detail",g.automaticScene("小满店\n-29.80",false,23210));
        g.consume("detail");
        long once=g.token();
        for(int i=0;i<500;i++){
            assertFalse(g.signal(WX,4,"",false,true,"查看优惠详情",24000L+i*500));
            assertFalse(g.loaded(24000L+i*500));
        }
        assertEquals(once,g.token());
    }
    @Test public void verifiedReceiptsCanUseStructureInsteadOfTheExactTitle(){
        open(ALI,6,"service.XRiverActivity",100);
        for(String text:new String[]{"交易详情\n清泉公司\n−29.80","微信支付凭证\n支付金额 9.90元\n付款方式 零钱",
            "清泉公司\n−29.80\n当前状态 支付成功\n付款方式 零钱","转账凭证\n+37.08\n已收款",
            "交易记录详情\n山间花店\n-23.47\n交易成功","退款详情\n退款成功\n退款金额 26.58元",
            "商品金额 ¥199.00\n运费 ¥9.00\n本单实付（元） 203.00\n店铺名称 柳溪手作\n支付完成时间 2026-12-19 13:24:10",
            "收款单位名称 青河餐饮\n实际付款金额(人民币元) 35.80\n交易时间 2026/10/18 18:23",
            "账单详情\n交易成功\n商户名称 松山文具店\n交易时间 2026-12-21 17:34\n交易单号 DEMOPARTIAL1001"}){
            assertEquals(text,"detail",g.automaticScene(text,false,220));
        }
        for(String text:new String[]{"支付成功\n￥19.80","付款成功\n实付金额 35元\n商户名称 星光茶铺","微信支付\n成功向小星面馆付款28.88元\n付款方式 零钱"}){
            assertEquals(text,"result",g.automaticScene(text,false,220));
        }
    }
    @Test public void lateLoadDoesNotPollOrReopenUnrelatedWindows(){
        open(ALI,6,"service.XRiverActivity",100);
        for(int i=0;i<4;i++)assertTrue(g.startCheck(200+i*700));
        assertFalse(g.canCheck(2600));
        assertTrue(g.loaded(3100));assertTrue(g.startCheck(3350));
        assertFalse(g.loaded(3450));assertFalse(g.startCheck(3600));
        assertFalse(g.loaded(5100));
        assertTrue(g.signal(ALI,6,"",false,false,"全部账单",5300));
        assertTrue(g.signal(ALI,6,"",false,true,"小满店 −29.80",5550));
        assertTrue(open(ALI,7,"service.XRiverActivity",5750));
        assertEquals("detail",g.automaticScene("",false,5980));
        g.consume("detail");
        assertTrue(open(ALI,8,"service.XRiverActivity",6400));
        assertEquals("",g.automaticScene("",false,6680));
    }
    @Test public void priceOrOrderChangeInvalidatesDelayedOverlayButAdChangeDoesNot(){
        String s="交易详情\n小满茶坊\n-23.40\n付款时间 2026-12-18 17:25\n交易号 S2345678\n";
        assertNotEquals(0,ReceiptGate.identity(s));
        assertEquals(ReceiptGate.identity(s),ReceiptGate.identity(s+"会员权益 35.00"));
        assertNotEquals(ReceiptGate.identity(s),ReceiptGate.identity(s.replace("23.40","45.30")));
        assertNotEquals(ReceiptGate.identity(s),ReceiptGate.identity(s.replace("S2345678","S2345679")));
    }
    @Test public void repaymentAndDiscountHeaders(){
        String h="全部账单\n账单详情\n花呗还款\n321.65\n还款成功\n付款方式\n余额\n我的订单";
        assertTrue(ReceiptGate.linkedReceipt(h));
        for(String bad:new String[]{"待还款","还款中","本期应还","密码输入","还款失败"})
            assertFalse(ReceiptGate.linkedReceipt(h.replace("还款成功",bad)));
        String d="账单详情\n山间超市\n-36.70\n交易成功\n付款时间\n2026-12-16 19:45\n付款方式\n余额\n40.00\n平台优惠明细\n-3.30\n交易单号 TEST12345678\n全部账单";
        assertTrue(ReceiptGate.linkedReceipt(d));
        String partial=d.replace("账单详情","商品说明 图书\n交易对方 样例店");
        assertTrue(ReceiptGate.discountReview(partial));
        assertFalse(ReceiptGate.linkedReceipt(partial));
        assertFalse(ReceiptGate.discountReview(partial+"\n聊天记录"));
        assertFalse(ReceiptGate.discountReview(partial+"\n待付款"));
        assertFalse(ReceiptGate.discountReview(partial+"\n-28.09"));
        assertFalse(ReceiptGate.linkedReceipt(d+"\n交易时间 2026-12-17 13:15"));
        assertFalse(ReceiptGate.linkedReceipt(d+"\n请输入支付密码"));
    }
    @Test public void fulfilledOrderWithoutAnExplicitPaymentStatus(){
        String bill="交易详情\n林间文具店\n−1,263.78\n已完成\n付款时间\n2026-12-16 19:45:26\n支付方式\n余额\n已优惠 8.12元\n查看物流\n退款/售后\n全部账单";
        for(String title:new String[]{"交易详情","账单详情","订单详情","支付详情","收支详情"}){
            String page=bill.replace("交易详情",title);
            assertTrue(ReceiptGate.linkedReceipt(page));
            assertEquals("detail",g.walletScene(page));
            assertEquals("",ReceiptGate.imageRejection(page,true));
            assertEquals("",g.walletScene(page+"\n-12.19"));
            assertEquals("",g.walletScene(page+"\n交易时间\n2026-12-17 09:00"));
        }
        for(String bad:new String[]{"待付款","待确认支付","退款处理中","退款中","未完成支付","订单已关闭","请输入支付密码","聊天记录","交易失败","支付已取消","去支付"}){
            assertEquals(bad,"",g.walletScene(bill.replace("已完成",bad)));
        }
        for(String remove:new String[]{"交易详情","−1,263.78","付款时间","支付方式","2026-12-16 19:45:26"}){
            assertFalse(ReceiptGate.linkedReceipt(bill.replace(remove,"")));
        }
    }
    @Test public void alipayXRiverLinksCanOnlyOpenSingleReceiptReviews(){
        String activity="com.example.web.XRiverActivity";
        assertTrue(open(ALI,41,activity,1000));
        assertTrue(g.blankWebView());
        String bill="山间超市\n-33.70\n交易成功\n付款方式\n支付宝余额\n交易时间\n2026-12-20 14:39\n交易对方\n山间超市\n商家订单号\nSTORE12123456";
        for(String label:new String[]{"全部账单","查看我的订单，按钮","账单统计","我的订单","搜索账单"}){
            assertEquals("detail",g.walletScene(bill+"\n"+label));
            assertEquals("detail",g.walletScene(label+"\n"+bill));
            assertEquals("",g.walletScene(bill+"\n"+label+"\n"+bill));
            assertEquals("",g.walletScene(bill+"\n"+label+"\n请输入支付密码"));
            assertEquals("",g.walletScene(bill+"\n"+label+"\n聊天记录"));
        }
        assertEquals("",g.walletScene("我的订单\n-5.00\n交易成功\n-7.00"));
        assertEquals("",g.walletScene("购物车\n全部订单\n交易成功"));
        g.consume("detail");
        assertFalse(g.signal(ALI,41,"",false,false,"",4200));
        assertTrue(open(ALI,42,"com.example.web.H5Activity$Sub",4201));
        assertTrue(g.blankWebView());
    }
    @Test public void selectedReceiptLinksRequireEvidenceAndRemainManual(){
        String detail="青山书屋\n-13.80\n当前状态 支付成功\n付款时间 2026-11-18 10:00\n付款方式 零钱\n账单服务\n";
        for(String link:new String[]{"全部账单","我的订单","账单统计","发送消息","本月支出 ¥987.65"}){
            assertTrue(ReceiptGate.blocked(detail+link));
            assertEquals("",ReceiptGate.imageRejection(detail+link,true));
            assertFalse(ReceiptGate.imageRejection(detail+link,false).isEmpty());
            assertEquals("",g.scene(detail+link));
        }
        assertEquals("excluded_list",ReceiptGate.imageRejection("全部账单\n超市 -58.30\n书店 -23.18",true));
        assertEquals("excluded_chat",ReceiptGate.imageRejection(detail+"按住 说话\n全部账单",true));
        assertEquals("excluded_private",ReceiptGate.imageRejection(detail+"请输入支付密码\n全部账单",true));
        assertEquals("excluded_state",ReceiptGate.imageRejection(detail+"等待付款\n全部账单",true));
    }
    private boolean open(String pkg,int id,String cls,long t){
        return g.signal(pkg,id,cls,true,false,"",t);
    }
    @Test public void noTimerReplaysAfterAdOrClockTick(){
        assertTrue(open(ALI,9,"PaymentResult",1000));
        assertTrue(g.startCheck(1400));
        assertEquals("result",g.scene("支付成功\n￥8.88\n本月可省 10 元"));
        long epoch=g.token();g.consume();
        for(int n=1;n<=2000;n++){
            long time=1400+n*1000L;
            assertFalse(g.signal(ALI,9,"",false,false,"",time));
            assertFalse(open(ALI,9,"PaymentResult",time));
            assertFalse(g.signal(ALI,9,"",false,true,"领取会员券",time));
            assertFalse(g.startCheck(time));assertEquals(epoch,g.token());
        }
        assertTrue(open(ALI,10,"PaymentResult",2100000));
        assertNotEquals(epoch,g.token());
    }
    @Test public void sameWindowPayActionCanStartANewVisit(){
        assertTrue(open(WX,11,"WalletUI",5));
        g.consume();
        assertTrue(g.signal(WX,11,"",false,true,"确认付款",300));
        assertTrue(g.paymentArmed(350));
        assertEquals("",g.scene("待付款\n￥45.00"));
        assertEquals("result",g.scene("支付成功\n￥45.00"));
        g.consume();assertFalse(g.paymentArmed(350));
        assertFalse(g.signal(WX,11,"",false,false,"",500000));
    }
    @Test public void detailBeforeSuccessAndSensitivePagesBlocked(){
        open(WX,3,"WebViewUI",100);
        for(String value:new String[]{"清泉自来水\n−29.80","微信支付\n清泉\n-\n29\n.80","账单详情\n交易成功\n¥7.50","当前状态\n支付成功\n￥7.50","微信支付凭证\n支付金额 ¥5.23","交易详情\n已付款\n交易时间 2026年12月8日\n付款方式 微信零钱\n-23.55"}){
            assertEquals(value,"detail",g.scene(value));assertTrue(value,ReceiptGate.amount(value));
        }
        for(String value:new String[]{"聊天记录\n支付成功\n¥9.00","全部账单\n-50.99","待付款\n¥1.00","请输入支付密码\n¥90.00","支付失败","按住 说话\n会员权益\n-6.20"})assertEquals(value,"",g.scene(value));
        assertEquals("",g.scene("¥36.50"));
        assertTrue(open(WX,4,"com.tencent.mm.plugin.wallet.bill.WalletBillDetailUI",500));
        assertEquals("detail",g.scene("清泉商店\n支付成功\n￥30.30"));
    }
    @Test public void waitingForResultDoesNotNeedAnAccessibleButton(){
        open(WX,4,"WebViewUI",0);
        assertTrue(g.startCheck(350));
        assertTrue(ReceiptGate.checkout("订单待付款"));
        assertEquals("",g.scene("订单待付款\n¥28.43"));
        g.waitForResult(350);
        assertTrue(g.signal(WX,4,"",false,false,"",8200));
        assertTrue(g.startCheck(8600));
        assertEquals("result",g.scene("支付成功\n￥28.43"));
        g.consume();
        assertFalse(g.signal(WX,4,"",false,false,"",74000));
    }
    @Test public void boundedEmptyWebviewRetriesAndCancellation(){
        open(WX,5,"WebViewUI",0);
        for(int i=0;i<4;i++)assertTrue(g.startCheck(20+i));
        assertFalse(g.startCheck(600));assertFalse(g.startCheck(2000));
        g.clear();assertFalse(g.startCheck(2001));
        g.manual(WX,9,5000);
        assertTrue(g.startCheck(5001));assertFalse(g.startCheck(5002));
        assertEquals("detail",g.scene("支付成功\n¥90.00"));
        g.consume();assertFalse(g.signal(WX,9,"",false,false,"",10000));
    }
    @Test public void opaqueWebViewNeedsDeliberateAction(){
        open(WX,32,"com.tencent.mm.plugin.webview.ui.tools.MMWebViewUI",100);
        assertTrue(g.blankWebView());
        assertEquals("",g.scene(""));
        for(int n=0;n<4;n++)assertTrue(g.startCheck(200+n*650));
        assertFalse(g.startCheck(3800));
        assertFalse(g.signal(WX,32,"",false,false,"",4100));
        g.manual(WX,32,4200);
        assertEquals("detail",g.scene(""));
        assertFalse(g.blankWebView());
        assertEquals("",g.scene("请输入支付密码"));
        g.consume("detail");
        open(WX,33,"com.tencent.mm.ui.LauncherUI",4700);
        assertFalse(g.blankWebView());
    }
    @Test public void manualCaptureStaysConsumedUntilTheNextBillInTheSameWebView(){
        String web="com.tencent.mm.plugin.webview.ui.tools.MMWebViewUI";
        assertTrue(open(WX,37,web,1));
        g.manual(WX,37,240);
        g.consume("detail");
        long first=g.token();
        for(int i=0;i<20;i++){
            assertFalse(open(WX,37,web,500+i*500));
            assertFalse(g.signal(WX,37,"",false,false,"账单详情",520+i*500));
        }
        assertEquals(first,g.token());
        assertTrue(g.signal(WX,37,"",false,false,"微信支付账单",11000));
        assertTrue(g.signal(WX,37,"",false,false,"交易记录详情",11200));
        assertNotEquals(first,g.token());
        assertEquals("detail",g.scene("支付成功\n¥7.80"));
        g.consume("detail");
        assertFalse(g.signal(WX,37,"",false,false,"支付成功",11800));
        assertTrue(g.signal(WX,37,"",false,true,"查看转账凭证",12500));
        assertEquals("detail",g.scene("交易成功\n￥25.00"));
    }
    @Test public void opaqueAlipayPageDoesNotBecomeAPayment(){
        assertTrue(open(ALI,2,"service.H5Activity",0));
        assertTrue(g.blankWebView());
        assertEquals("",g.scene("返回\n更多"));
        assertEquals("",g.scene("请输入支付密码\n￥120"));
        assertEquals("",g.scene("等待付款\n¥38.50"));
        for(String title:new String[]{"电子回单","转账凭证","交易记录详情","退款明细","收款凭证","付款明细"}){
            assertTrue(ReceiptGate.title(title));
            assertEquals("detail",g.scene(title+"\n交易成功\n金额 27.90元"));
        }
        assertFalse(ReceiptGate.selectedDetail("查看更多"));
        assertFalse(ReceiptGate.selectedDetail("立即付款"));
    }
    @Test public void delayedFieldsDoNotCancelTheOriginalDetail(){
        String a="账单详情\n青禾茶店\n-21.50";
        String b=a+"\n支付时间 2026-12-30 12:03:12";
        String c=b+"\n交易单号 B1DEMO0001";
        String d=c+"\n已优惠 2.50元\n推荐服务\n利息7.2折，立减25.12元\n去分期";
        ReceiptGate.Snapshot original=new ReceiptGate.Snapshot(a);
        assertTrue(original.continues(b));
        assertTrue(original.continues(d));
        assertTrue(new ReceiptGate.Snapshot(b).continues(c));
        assertTrue(new ReceiptGate.Snapshot(c).continues(d));
        assertFalse(original.continues(b.replace("青禾茶店","松溪书屋")));
        assertFalse(original.continues(b.replace("21.50","21.51")));
        assertFalse(new ReceiptGate.Snapshot(b).continues(c.replace("12:03","12:04")));
        assertFalse(new ReceiptGate.Snapshot(c).continues(d.replace("0001","0002")));
        assertFalse(new ReceiptGate.Snapshot(c).continues(b));
        assertFalse(new ReceiptGate.Snapshot(b).continues(c.replace("03:12","03:18")));
        assertTrue(new ReceiptGate.Snapshot(b.replace("03:12","03")).continues(c));
        assertFalse(original.continues("全部账单"));
    }
}
