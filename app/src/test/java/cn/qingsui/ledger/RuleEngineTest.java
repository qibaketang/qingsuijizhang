package cn.qingsui.ledger;
import org.junit.*;
import static org.junit.Assert.*;
import org.json.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;

public class RuleEngineTest {
    private RuleEngine engine;
    private String state;
    private long now=1798185600000L;
    @Test public void optInWechatBrowserResultOnlyReturnsAnEditableProposal()throws Exception{
        JSONObject data=new JSONObject(state);
        JSONObject flags=data.getJSONObject("auto");
        flags.put("wxOcr",true).put("direct",true).put("details",true).remove("wxBlankOcr");
        String raw="泉溪茶室\n-21.35\n当前状态   支付成功\n支付金额   21.35元\n付款方式  零钱";
        String ev=new JSONObject().put("app","wx").put("channel","screen").put("interactive",true)
            .put("hint","wxWindow").put("text",raw).put("now",now).toString();
        assertTrue(engine.process(data.toString(),ev).isEmpty());
        flags.put("wxBlankOcr",true);
        JSONObject response=new JSONObject(engine.process(data.toString(),ev));
        assertFalse(response.has("state"));
        assertEquals(2135,response.getJSONObject("review").getInt("cents"));
        assertEquals("泉溪茶室",response.getJSONObject("review").getString("merchant"));
        flags.put("wxOcr",false);assertTrue(engine.process(data.toString(),ev).isEmpty());
    }
    private JSONObject interactive(String input,String hint)throws Exception{
        String answer=engine.process(state,new JSONObject().put("app","ali").put("channel","screen")
                .put("interactive",true).put("hint",hint).put("text",input).put("now",now).toString());
        return answer.isEmpty()?new JSONObject():new JSONObject(answer);
    }
    @Test public void singleFieldsAndMissingPriceRemainEditable()throws Exception{
        JSONObject row=interactive("订单详情\n商品金额 ¥199.00\n运费 ¥9.00\n已减免 ¥5.00\n本单实付（元） 203.00\n店铺名称 柳溪手作\n支付完成时间 2026-12-19 13:24:10\n商品标题 拼图","detail").getJSONObject("review");
        assertEquals(20300,row.getInt("cents"));assertEquals(500,row.getInt("discount"));
        assertEquals("柳溪手作",row.getString("merchant"));assertEquals("拼图",row.getString("note"));
        String missing="账单详情\n交易成功\n商户名称 松山文具店\n商品说明 彩笔\n交易时间 2026-12-21 17:34\n交易单号 DEMOPARTIAL1001";
        assertTrue(ReceiptGate.incompleteDetail(missing));
        JSONObject part=interactive(missing,"partial").getJSONObject("review");
        assertEquals("松山文具店",part.getString("merchant"));assertEquals(0,part.getInt("cents"));
        assertEquals("17:34",part.getString("time"));assertEquals("彩笔",part.getString("note"));
        assertFalse(interactive(missing+"\n聊天记录","partial").has("review"));
    }
    @Test public void ambiguousSuccessOffersOnlyPayableOptions()throws Exception{
        JSONObject proposal=interactive("支付成功\n支付金额 11.00元\n支付金额 12.00元\n账户余额 203.00元\n商户名称 云山咖啡","result");
        assertFalse(proposal.has("state"));
        JSONObject row=proposal.getJSONObject("review");
        assertEquals(0,row.getInt("cents"));assertEquals(2,row.getJSONArray("choices").length());
        assertEquals("云山咖啡",row.getString("merchant"));
        assertEquals(0,interactive("消息中心\n支付成功\n￥26.80\n查看账单详情","result").length());
    }
    @Test public void selectedWalletDetailWithFooterStaysEditable()throws Exception{
        String input="清泉自来水有限公司\n−29.80\n当前状态 支付成功\n商品说明 水费缴纳\n支付时间 2026年11月12日 09:36\n付款方式 零钱\n交易单号 123456789098765\n账单服务\n我的订单\n账单统计\n本月支出 999.99";
        assertEquals("",ReceiptGate.imageRejection(input,true));
        String result=engine.process(state,new JSONObject().put("app","wx").put("channel","screen")
            .put("hint","picked").put("text",input).put("now",now).toString());
        JSONObject packet=new JSONObject(result),review=packet.getJSONObject("review");
        assertFalse(packet.has("state"));
        assertTrue(review.getBoolean("picked"));
        assertEquals(2980,review.getLong("cents"));
        assertEquals("清泉自来水有限公司",review.getString("merchant"));
        assertEquals("水费缴纳",review.getString("note"));
        assertEquals("2026-11-12",review.getString("date"));
        assertEquals("09:36",review.getString("time"));
        assertFalse(result.contains("123456789098765"));
    }
    @Test public void repaymentAndDiscountThroughAndroidEngine()throws Exception{
        String repayment="全部账单\n账单详情\n花呗还款\n321.65\n还款成功\n付款方式\n余额\n我的订单";
        String discount="账单详情\n山间超市\n-36.70\n交易成功\n付款时间\n2026-12-16 19:45\n付款方式\n余额\n40.00\n平台优惠明细\n-3.30\n交易单号 TEST12345678\n全部账单";
        for(String input:new String[]{repayment,discount,discount.replace("40.00","41.00")}){
            String hint=new ReceiptGate().walletScene(input);
            assertEquals("detail",hint);
            JSONObject packet=new JSONObject(engine.process(state,new JSONObject().put("app","ali").put("channel","screen")
                .put("hint",hint).put("text",input).put("now",now).toString()));
            assertFalse(packet.has("state"));
            JSONObject r=packet.getJSONObject("review");
            if(input.equals(repayment)){
                assertEquals(32165,r.getInt("cents"));
                assertTrue(r.getBoolean("excluded")||r.getString("type").equals("move"));
            }else if(input.equals(discount)){
                assertEquals(3670,r.getInt("cents"));
                assertEquals(330,r.getInt("discount"));
            }else{
                assertEquals(0,r.getInt("cents"));
                assertTrue(r.getJSONArray("choices").length()>0);
            }
        }
    }
    @Test public void discountWithSeparatedFields()throws Exception{
        String text="全部账单，按钮\n湖畔书店\n−58.75\n交易成功\n付款时间\n星期五\n2026-12-18 14:12:16\n支付方式 余额\n交易对方 湖畔书店\n商品说明 图书\n63.00\n优惠详情\n−4.25\n退款/售后\n流水号 DEMO88991122\n交易明细\n全部账单";
        for(String t:new String[]{text,text.replace("流水号 DEMO88991122",""),text.replace("−4.25","+4.25")}){
            String hint=new ReceiptGate().walletScene(t);
            assertEquals("detail",hint);
            JSONObject packet=new JSONObject(engine.process(state,new JSONObject().put("app","ali").put("channel","screen")
                .put("hint",hint).put("text",t).put("now",now).toString()));
            assertFalse(packet.has("state"));
            JSONObject r=packet.getJSONObject("review");
            assertEquals(5875,r.getInt("cents"));
            assertEquals(425,r.getInt("discount"));
            assertEquals("湖畔书店",r.getString("merchant"));
        }
        for(String extra:new String[]{"请输入支付密码","聊天记录","待付款","付款失败","交易时间 2026-12-19 15:00","另一家\n-45.10","交易详情"}){
            assertFalse(ReceiptGate.splitPayment(text+"\n"+extra));
        }
    }
    @Test public void phoneOcrDiscountStatusIsManualOnly()throws Exception{
        String input="湖畔书店\n-58.75\n交易成戍功\n付款时间\n星期五\n2026-12-18 14:12:16\n支付方式余額\n交易对方湖畔书店\n商品说明图书\n63.00\n优惠详情\n-4.25\n退款/售后\n流水号DEMO88991122\n交易明细\n全部账单";
        JSONObject e=new JSONObject().put("app","ali").put("channel","screen").put("text",input).put("now",now);
        assertFalse(ReceiptGate.splitPayment(input));
        assertTrue(engine.process(state,e.put("hint","detail").toString()).isEmpty());
        JSONObject packet=new JSONObject(engine.process(state,e.put("hint","picked").toString()));
        assertFalse(packet.has("state"));
        JSONObject r=packet.getJSONObject("review");
        assertTrue(r.getBoolean("picked"));
        assertEquals(5875,r.getInt("cents"));
        assertEquals(425,r.getInt("discount"));
        assertEquals("湖畔书店",r.getString("merchant"));
        assertEquals("图书",r.getString("note"));
        assertTrue(r.getString("reason").contains("状态"));
    }
    @Before public void setUp()throws Exception{
        engine=new RuleEngine(new String(Files.readAllBytes(Paths.get("src/main/assets/ledger.js")),StandardCharsets.UTF_8));
        state=new String(Files.readAllBytes(Paths.get("src/test/resources/test-ledger.json")),StandardCharsets.UTF_8);
    }
    private JSONObject capture(String text,String pkg,String channel)throws Exception{
        String result=engine.process(state,new JSONObject().put("app",pkg).put("channel",channel).put("now",now).put("text",text).toString());
        if(result.isEmpty())return null;
        JSONObject packet=new JSONObject(result);
        if(packet.has("state"))state=packet.getJSONObject("state").toString();
        return packet;
    }
    @Test public void wechatVoucherAndDuplicate() throws Exception{
        String detail="微信支付\n微信支付凭证\n支付金额：￥18.60\n收款方：小满食堂\n交易单号：12345678901234567\n零钱余额 199.00元";
        JSONObject packet=capture(detail,"com.tencent.mm","notification");
        assertNotNull(packet);
        assertEquals("booked",packet.getJSONObject("candidate").getString("status"));
        assertEquals(1860,packet.getJSONObject("candidate").getInt("cents"));
        assertFalse(state.contains("12345678901234567"));
        assertFalse(state.contains("199.00"));
        now+=2000;
        assertNull(capture(detail,"com.tencent.mm","screen"));
        assertEquals(1,new JSONObject(state).getJSONArray("inbox").length());
        assertEquals(1,new JSONObject(state).getJSONArray("records").length());
    }
    @Test public void draftDoesNotMutateTheLedger()throws Exception{
        String before=state;
        JSONObject packet=capture("清泉自来水有限公司\n−\n29\n.80\n当前状态\n支付成功\n商品\n自来水费缴纳\n支付时间\n2026年12月21日 10:55:47","wx","screen");
        assertFalse(packet.has("state"));
        JSONObject p=packet.getJSONObject("review");
        assertEquals(2980,p.getInt("cents"));
        assertEquals("居家生活-水费",p.getString("category"));
        assertEquals("清泉自来水有限公司",p.getString("merchant"));
        assertEquals(before,state);
    }
    @Test public void wechatServiceMessageAndCrossChannel()throws Exception{
        String msg="微信\n[2条] 微信支付: 你向雨林面馆付款 12.65元";
        assertEquals(1265,capture(msg,"wx","notification").getJSONObject("candidate").getInt("cents"));
        now+=7000;
        // A1 assets omit channel on a booked record. PR #2 preserves it and
        // routes weak cross-channel matches to the inbox instead of dropping them.
        boolean legacy=!new JSONObject(state).getJSONArray("records").getJSONObject(0).has("channel");
        JSONObject second=capture("支付成功\n￥12.65\n雨林面馆","wx","screen");
        String saved=state;
        JSONObject detail=capture("账单详情\n雨林面馆\n-12.65\n当前状态 支付成功","wx","screen");
        assertEquals(saved,state);
        assertEquals(1,new JSONObject(state).getJSONArray("records").length());
        if(legacy){
            assertNull(second);assertNull(detail);
            assertEquals(1,new JSONObject(state).getJSONArray("inbox").length());
            return;
        }
        assertFalse(second.has("skip"));
        JSONObject item=second.getJSONObject("candidate");
        assertEquals("pending",item.getString("status"));
        assertTrue(item.getString("reason").startsWith("疑似重复"));
        org.json.JSONArray inbox=new JSONObject(saved).getJSONArray("inbox");
        assertEquals(2,inbox.length());
        assertEquals(item.getString("id"),inbox.getJSONObject(1).getString("id"));
        assertEquals("pending",inbox.getJSONObject(1).getString("status"));
        assertTrue(detail.has("review"));
    }
    @Test public void onlyTimestampedMessagesHaveStableReferences(){
        assertEquals("",RuleEngine.messageRef("slot",0,"sample"));
        assertEquals("",RuleEngine.messageRef("",100,"sample"));
        String ref=RuleEngine.messageRef("slot",100,"sample");
        assertFalse(ref.isEmpty());
        assertEquals(ref,RuleEngine.messageRef("slot",100,"sample"));
        assertNotEquals(ref,RuleEngine.messageRef("slot",101,"sample"));
        assertNotEquals(ref,RuleEngine.messageRef("other",100,"sample"));
        assertNotEquals(ref,RuleEngine.messageRef("slot",100,"changed"));
    }
    @Test public void rejectsSensitiveContentAndUnknownPackages() throws Exception{
        assertNull(capture("同学群\n支付成功 55.55元","com.tencent.mm","notification"));
        assertNull(capture("交易提醒\n支付成功 55.55元","unknown.app","notification"));
        assertNull(capture("支付成功 55.55元，验证码 123456","com.eg.android.AlipayGphone","screen"));
        assertNull(capture("已取消支付 3.20 元","com.eg.android.AlipayGphone","notification"));
    }
    @Test public void detectsRefund()throws Exception{
        JSONObject p=capture("退款成功，退款金额 5.20元\n商户名称：样例餐厅","com.eg.android.AlipayGphone","notification").getJSONObject("candidate");
        assertEquals(520,p.getInt("cents"));
        assertEquals("in",p.getString("type"));
        assertEquals("其他收入-退款",p.getString("category"));
    }
    @Test public void respectsDirectionAndPartialRefunds()throws Exception{
        JSONObject p=capture("你向小满转账50.15元，对方已收款","ali","notification").getJSONObject("candidate");
        assertEquals("out",p.getString("type"));
        assertEquals(5015,p.getInt("cents"));
        JSONObject refund=capture("支付成功\n支付金额120.00元\n部分退款成功\n退款金额22.60元","ali","screen").getJSONObject("candidate");
        assertEquals("in",refund.getString("type"));
        assertEquals("pending",refund.getString("status"));
        assertEquals(2260,refund.getInt("cents"));
        assertEquals(1,new JSONObject(state).getJSONArray("records").length());
    }
    @Test public void protectsDirectoryPreferencesAndAmountPrecision()throws Exception{
        JSONObject s=new JSONObject(state);
        s.getJSONObject("auto").put("watch",true).put("apps",new JSONArray().put("wm"));
        state=s.toString();
        JSONObject f=capture("美团外卖\n支付成功\n实付金额30.20元","","folder").getJSONObject("candidate");
        assertEquals("wm",f.getString("app"));
        assertEquals("booked",f.getString("status"));
        assertNull(capture("美团\n支付成功16.80元","","folder"));
        assertNull(capture("支付成功12.345元","","folder"));
        assertNull(capture("支付成功37.80美元","","folder"));
        JSONObject unknown=capture("支付成功 18.20元","","folder").getJSONObject("candidate");
        assertEquals("pending",unknown.getString("status"));
    }
    @Test public void appliesRecurringPlanOnlyOnce()throws Exception{
        JSONObject s=new JSONObject(state);
        JSONObject plan=new JSONObject("{\"id\":\"p1\",\"book\":\"daily\",\"type\":\"out\",\"time\":\"00:00\",\"category\":\"居家生活-房租\",\"active\":true,\"cents\":10000,\"next\":\"2026-01-31\",\"start\":\"2026-01-31\",\"end\":\"2026-03-31\",\"step\":1,\"unit\":\"month\"}");
        s.getJSONArray("plans").put(plan);
        state=s.toString();
        JSONObject packet=capture("","","plan");
        assertEquals(3,packet.getInt("count"));
        JSONArray recs=packet.getJSONObject("state").getJSONArray("records");
        assertEquals("2026-02-28",recs.getJSONObject(1).getString("date"));
        assertEquals("2026-03-31",recs.getJSONObject(2).getString("date"));
        assertNull(capture("","","plan"));
    }
    @Test public void activeReviewAndBlankReceiptAreNotPosted()throws Exception{
        JSONObject db=new JSONObject(state);
        db.getJSONObject("auto").put("enabled",true).put("access",true).put("details",true).put("minCents",99999);
        JSONObject event=new JSONObject().put("app","wx").put("channel","screen").put("now",now)
            .put("hint","picked").put("text","转账详情\n+36.80\n转账时间 12月27日 10:10\n当前状态 已收款");
        JSONObject packet=new JSONObject(engine.process(db.toString(),event.toString()));
        assertFalse(packet.has("state"));
        assertEquals(3680,packet.getJSONObject("review").getInt("cents"));
        assertEquals("in",packet.getJSONObject("review").getString("type"));
        event.put("hint","empty").put("text","-");
        packet=new JSONObject(engine.process(db.toString(),event.toString()));
        assertFalse(packet.has("state"));
        assertEquals(0,packet.getJSONObject("review").getInt("cents"));
        assertTrue(packet.getJSONObject("review").getBoolean("picked"));
    }
    @Test public void selectedTotalsRespectCouponAndRefundRows()throws Exception{
        JSONObject e=new JSONObject().put("app","ali").put("channel","screen").put("now",now).put("hint","picked");
        e.put("text","支付宝\n账单详情\n青禾服装店\n-1,585.69\n交易成功\n订单金额 1,609.85元\n红包 -24.16");
        JSONObject packet=new JSONObject(engine.process(state,e.toString()));
        assertFalse(packet.has("state"));
        JSONObject paid=packet.getJSONObject("review");
        assertEquals(158569,paid.getInt("cents"));
        assertEquals(2416,paid.getInt("discount"));
        assertEquals("青禾服装店",paid.getString("merchant"));
        e.put("text","退款详情\n+26.58\n退款成功\n原支付金额 30.00元");
        JSONObject refund=new JSONObject(engine.process(state,e.toString())).getJSONObject("review");
        assertEquals(2658,refund.getInt("cents"));
        assertEquals("in",refund.getString("type"));
        e.put("text","账单详情\n交易对方 街角超市\n账户余额\n520.67\n交易单号 DEMONUMBER123456");
        JSONObject missing=new JSONObject(engine.process(state,e.toString())).getJSONObject("review");
        assertEquals(0,missing.getInt("cents"));
        assertFalse(missing.has("choices"));
        assertEquals("街角超市",missing.getString("merchant"));
        assertFalse(missing.optString("order","").isEmpty());
        assertFalse(missing.toString().contains("DEMONUMBER123456"));
    }
}
