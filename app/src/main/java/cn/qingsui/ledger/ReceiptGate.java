package cn.qingsui.ledger;

import java.util.regex.*;
import java.util.EnumSet;
import cn.qingsui.ledger.ReceiptDiagnostics.Signal;
import cn.qingsui.ledger.ReceiptDiagnostics.Step;

/**
 * A window transition or an explicit navigation arms a short inspection.
 * Content churn can only finish that inspection. Once consumed, the same page
 * cannot re-arm itself, regardless of elapsed time, changing ads or clock ticks.
 */
final class ReceiptGate {
    private static final Pattern RESULT=Pattern.compile("成功向.{1,28}(?:付款|支付|转账)|你已向.{1,28}付款|支付成功|付款成功|付款已完成|支付已完成|已成功支付|已成功付款|收款成功|交易成功|转账成功|提现成功|支付完成|付款完成|成功付款|已到账|成功到账|到账成功|退款成功|退款到账|已存入零钱|红包已存入|收款到账|转账到账|还款成功|扣款成功|扣费成功|消费成功|成功支付|二维码收款");
    private static final Pattern DETAIL=Pattern.compile("(^|[，,\\n\\s])(?:账单详情|交易详情|支付详情|收支详情|订单详情|转账详情|退款详情|付款详情|收款详情|红包详情|账单明细|交易明细)(?:[，,\\n\\s:：]|$)|当前状态|账单服务|账单分类|对订单有疑|申请电子凭证|查看往来转账|支付凭证|付款凭证");
    private static final Pattern SIGNED=Pattern.compile("(?:^|[，,\\s])\\s*[¥￥]?\\s*[+＋﹣－−–—-]\\s*[¥￥]?\\s*[\\d０-９][\\d０-９,， \\t]*\\s*[.．。]\\s*[\\d０-９]{1,2}(?:元|[,，\\s]|$)");
    private static final Pattern DISCOUNT=Pattern.compile("(?:优惠券?|优惠金额|立减|红包抵扣|折扣|抵扣|减免|积分|商户优惠|平台优惠|已省|返现|已优惠|手续费|运费)\\s*[:：]?\\s*[¥￥]?\\s*[+＋﹣－−–—-]\\s*[¥￥]?\\s*\\d+(?:\\.\\d{1,2})?\\s*元?");
    private static final Pattern MONEY=Pattern.compile("[¥￥]\\s*[+−-]?\\s*[\\d０-９]|[\\d０-９]\\s*(?:[.．。]\\s*[\\d０-９]{1,2}(?:元|\\s|$)|元)|(?:实付|支付金额|付款金额|交易金额|扣款金额|收款金额|退款金额)\\s*[:：]?\\s*[\\d０-９]");
    private static final Pattern FIELD=Pattern.compile("支付时间|交易时间|付款时间|付款方式|支付方式|交易单号|商户单号|商户全称|商品说明|收款方|收款时间|交易对方");
    private static final Pattern LIST_LINK=Pattern.compile("(?:返回|查看|进入|前往)(?:全部账单|全部交易|账单列表|交易列表|我的订单|全部订单)");
    private static final Pattern NAV_DETAIL=Pattern.compile("^(?:账单|交易|交易记录|支付|收支|订单|转账|退款|付款|收款|红包)(?:详情|明细)$|^(?:微信|支付宝)?(?:付款|支付|交易|转账|收款)凭证$|^电子回单$");
    private static final Pattern RECEIPT_TITLE=Pattern.compile("(?:^|[\\s，,])(?:交易记录详情|付款明细|收款明细|转账明细|退款明细|支付明细|订单明细|交易凭证|收款凭证|转账凭证|电子回单)(?:[\\s，,:：]|$)");
    private static final Pattern NAV_RESULT=Pattern.compile("^(?:支付|付款|交易|转账|收款|扣款|还款|退款)(?:成功|完成|已完成)$");
    private static final Pattern LIST=Pattern.compile("全部账单|全部交易|账单列表|交易列表|本月支出|本月收入|搜索账单|账单统计|交易记录列表|收支明细列表|月度账单|导出账单|全部订单|我的订单");
    private static final Pattern CHECKOUT=Pattern.compile("确认付款|确认支付|立即付款|立即支付|待付款|待支付|请支付|请付款|支付中|正在付款|等待支付|即将进行支付|确认转账|付款码|扫码付款|支付订单|付款给|输入支付密码|请输入支付密码|验证指纹|正在支付");
    private static final Pattern ACTION=Pattern.compile("^(确认支付|立即支付|立即付款|确认付款|支付|付款|去支付|去付款|确认转账|支付订单|扫码支付|扫码付款|完成付款|立即购买|人脸支付|指纹支付)(?:[¥￥\\s\\d.元]*)$");
    private static final Pattern BAD=Pattern.compile("验证码|输入支付密码|请输入密码|请输入短信|请输入银行卡|忘记密码|重置密码|卡安全码|支付密码|支付失败|支付取消|付款失败|交易关闭|待支付|等待付款|待付款|聊天信息|聊天记录|发送消息|按住\\s*说话|更多功能按钮|切换到语音|切换到按住说话|表情按钮|群聊信息|切换到键盘");
    private static final Pattern DETAIL_CLASS=Pattern.compile("(?i)(?:Wallet|WcPay|Pay|Remittance|Trade|Order|Bill|Record|Transfer).*(?:BillDetail|OrderInfoDetail|TradeDetail|BillInfo|OrderDetail|RecordDetail|TransactionDetail|RemittanceDetail)|(?:WalletBillDetail|BillDetail|WalletBalanceFetchDetail|RemittanceDetail|WalletRecordDetail|TransferDetail)");
    private static final Pattern RESULT_CLASS=Pattern.compile("(?i)Wallet(?:Mix)?OrderInfoUI|CashierPayResult|WalletPaySuccess|WalletPayResult|PayResultActivity|PaySuccessActivity|WCPayResult|RemittanceResult");
    private long epoch,deadline,armedUntil,delayedCheck,detailUntil;
    private static final Pattern WALLET_WEB=Pattern.compile("(?:^|\\.)(?:MMWebViewUI|H5Activity|H5TransActivity|XRiverActivity|NebulaActivity)(?:\\$[\\w$]*)?$");
    private static final Pattern RECEIPT_TIME=Pattern.compile("(?:交易|支付|付款|收款)时间\\s*[:：]?\\s*20\\d\\d");
    private static final Pattern TIME_LABEL=Pattern.compile("(?:交易|支付|付款|收款|创建)时间");
    private String detailSource="";
    private String pkg="",activity="",hint="";
    private int window=-1,eventWindow=-1,remaining;
    private String route="";
    private boolean lateTitle,lateContent,detailWindow;
    private boolean webTransition,walletWeb,emptyWechatEntry;
    private boolean consumed,manual;
    private int shownWindow=-1,shownKey;
    private String shownPackage="";
    private int paymentChanges;
    // A payment button extends the allowed transition; it never records an expense by itself.
    boolean signal(String source,int id,String type,boolean state,boolean click,String cue,long now){
        boolean other=!pkg.equals(source)||window!=id&&eventWindow!=id&&id>=0;
        boolean newClass=state&&!type.isEmpty()&&!type.startsWith("android.")&&!type.startsWith("androidx.")&&!type.equals(activity);
        boolean payment=click&&ACTION.matcher(cue).matches();
        boolean detailAction=click&&selectedDetail(cue);
        boolean fromList=click&&route.equals("list")&&!payment&&!listTitle(cue);
        if(detailAction){detailSource=source;detailUntil=now+4800;}
        boolean list=listTitle(cue)||click&&LIST_LINK.matcher(cue).matches();
        // A WebView may replace the entire page without changing its Activity or
        // window ID. Only exact navigation titles signal a new route.
        String title=list?"list":NAV_DETAIL.matcher(cue).matches()?"detail":NAV_RESULT.matcher(cue).matches()?"result":"";
        boolean transition=(!click||list)&&!title.isEmpty()&&!title.equals(route)
            &&(!consumed||list||route.equals("list")||state&&!route.isEmpty());
        if(transition&&!other&&!newClass&&!state&&title.equals("result")&&route.equals("detail"))transition=false;
        boolean navigated=transition||detailAction||payment||fromList;
        if(other||newClass||navigated){
            if(other){if(!pkg.equals(source))armedUntil=0;activity="";hint="";eventWindow=window=-1;}
            pkg=source;if(id>=0)eventWindow=window=id;
            if(other)walletWeb=false;
            if(state&&!type.startsWith("android.")){
                activity=type;
                walletWeb=WALLET_WEB.matcher(type).find();
            }
            if(payment){forgetProposal();armedUntil=now+65000;delayedCheck=now+3200;paymentChanges=0;}
            if(list)armedUntil=0;
            if(list||payment||!source.equals(detailSource))detailUntil=0;
            boolean following=now<detailUntil&&source.equals(detailSource)&&
                (detailAction||walletWeb||activity.matches("(?i).*(?:WebView|Wallet|Bill|Detail|Record|PayUI).*"));
            route=payment?"checkout":detailAction?"detail":title;
            detailWindow=state&&title.equals("detail");
            emptyWechatEntry=route.isEmpty()&&walletWeb&&(state&&(other||newClass)||fromList)&&
                activity.matches("(?:.*\\.)?MMWebViewUI(?:\\$[\\w$]*)?");
            lateTitle=lateContent=false;
            webTransition=walletWeb||activity.matches("(?i).*(WebView|Wallet|Bill|Cashier|Pay|Trade|Browser|H5).*")||navigated;
            hint=payment||list?"":title.equals("detail")||following||DETAIL_CLASS.matcher(activity).find()?"detail":
                 RESULT_CLASS.matcher(activity).find()||title.equals("result")?"result":"";
            open(now,click?5:4);
        }else if(!consumed&&paymentArmed(now)&&now>=delayedCheck&&!canCheck(now)&&paymentChanges<12){
            // A password or biometric prompt can outlive the initial transition.
            // Wake only on an actual subsequent event. A checkout is never a receipt.
            paymentChanges++;delayedCheck=now+3200;open(now,3);
        }else if(!consumed&&!lateTitle&&!canCheck(now)&&!list&&!title.isEmpty()){
            lateTitle=true;open(now,3);
        }
        return canCheck(now);
    }
    // At most one extra check for a delayed structural update in this visit.
    // A ticker or a generic text change cannot extend the original deadline.
    boolean loaded(long now){
        if(consumed||lateContent||remaining>0||now>deadline||route.equals("list")||!walletWeb&&!hasCue())return false;
        lateContent=true;remaining=1;return true;
    }
    private void open(long now,int count){
        epoch++;remaining=count;consumed=false;manual=false;
        deadline=now+4800;
    }
    void manual(String source,int id,long now){
        if(!source.equals(pkg)||id!=window){activity="";walletWeb=false;}
        pkg=source;eventWindow=window=id;route=hint="detail";open(now,1);manual=true;
    }
    boolean canCheck(long now){return !consumed&&remaining>0&&now<=deadline;}
    boolean startCheck(long now){if(!canCheck(now))return false;remaining--;return true;}
    Step inactiveReason(long now){
        if(consumed)return Step.CONSUMED;
        if(deadline==0)return Step.NOT_ARMED;
        return now>deadline?Step.EXPIRED:Step.LIMIT_REACHED;
    }
    boolean isManual(){return manual;}
    boolean closed(){return consumed;}
    boolean hasCue(){return !hint.isEmpty();}
    boolean blankWebView(){return walletWeb&&!manual&&!consumed&&!hasCue();}
    // Must be an actual entry into the wallet browser, not a content update.
    // The source, Android version and the two independent opt-ins are checked
    // by LedgerStore before the service is allowed to use this signal.
    boolean emptyWechatPage(long now){
        return emptyWechatEntry&&blankWebView()&&route.isEmpty()&&!paymentArmed(now)&&window>=0;
    }
    boolean mayLoad(){return webTransition||hasCue();}
    void bindRoot(int actual){if(actual>=0)window=actual;}
    // A genuine list, observed during a bounded inspection, is also a way
    // back from a prior transaction when the page title event was omitted.
    void observedList(){route="list";hint="";detailWindow=false;armedUntil=detailUntil=0;forgetProposal();}
    // A footer link can announce "全部账单" without the user actually going
    // back to the list. Only a verified list, new purchase or different receipt
    // should re-open the same proposal in this window. Manual requests always win.
    private void forgetProposal(){shownWindow=-1;shownPackage="";}
    boolean allowProposal(int key){
        if(!manual&&shownPackage.equals(pkg)&&window==shownWindow&&key==shownKey)return false;
        shownPackage=pkg;shownWindow=window;shownKey=key;return true;
    }
    static boolean list(String text){return LIST.matcher(LIST_LINK.matcher(text).replaceAll("")).find();}
    static boolean listTitle(String cue){return cue.equals("账单")||cue.equals("交易记录")||cue.equals("微信支付账单")||LIST.matcher(cue).matches();}
    static boolean selectedDetail(String cue){
        return NAV_DETAIL.matcher(cue).matches()||cue.matches("(?:打开|查看|进入|本笔)(?:交易|账单|订单|付款|支付|转账|收款|退款)(?:详情|明细|凭证)(?:[，, ]*按钮)?")||
            SIGNED.matcher(cue).find()&&!DISCOUNT.matcher(cue).find()&&!list(cue);
    }
    static boolean title(String cue){return NAV_DETAIL.matcher(cue).matches()||NAV_RESULT.matcher(cue).matches()||listTitle(cue);}
    // A window title is independent of the WebView's text tree. Match only
    // exact navigation labels. Never forward a page's arbitrary title.
    static String windowCue(CharSequence value){
        if(value==null||value.length()>30)return "";
        String s=value.toString().trim().replaceFirst("\\s*[-–·|]\\s*(微信|支付宝)$","").trim();
        return NAV_DETAIL.matcher(s).matches()||listTitle(s)?s:"";
    }
    static boolean checkout(String s){return CHECKOUT.matcher(s).find();}
    void waitForResult(long now){
        if(consumed||paymentArmed(now))return;
        // A click event can be lost if the button is removed synchronously.
        // This only arms future, bounded window events. A pending page never writes.
        armedUntil=now+65000;delayedCheck=now+3000;paymentChanges=0;
    }
    boolean paymentArmed(long now){return now<=armedUntil&&armedUntil!=0;}
    String pkg(){return pkg;}
    int window(){return window;}
    long token(){return epoch;}
    void consume(){consumed=true;armedUntil=0;remaining=0;detailUntil=0;emptyWechatEntry=false;}
    void consume(String scene){route=scene;consume();}
    void clear(){forgetProposal();detailWindow=walletWeb=false;pkg="";activity="";eventWindow=window=-1;hint=route="";epoch++;consume();}
    private static final Pattern PRIVATE=Pattern.compile("验证码|校验码|动态密码|输入密码|请输入密码|请输入短信|请输入银行卡|忘记密码|重置密码|卡安全码|支付密码|登录密码|交易密码|短信口令|银行卡密码");
    private static final Pattern CHAT=Pattern.compile("聊天信息|聊天记录|按住\\s*说话|更多功能按钮|切换到语音|切换到按住说话|表情按钮|群聊信息|切换到键盘|公众号会话|搜索聊天");
    private static final Pattern RECEIPT_STATE=Pattern.compile("当前状态|交易状态|支付成功|付款成功|交易成功|已支付|付款完成|已付款|已收款|退款成功");
    private static final Pattern RECEIPT_META=Pattern.compile("支付时间|付款时间|交易时间|收款时间|创建时间|支付方式|付款方式|交易单号|交易号|订单号|商户单号|商品说明|商户全称|交易对方|收款方");
    private static final Pattern ORDER_TITLE=Pattern.compile("账单详情|交易详情|订单详情|付款详情|支付详情|收支详情");
    private static final Pattern ORDER_TIME=Pattern.compile("(?:支付|交易|付款|收款)时间[\\s:：，,]*+(?:20\\d\\d[年./-]\\d{1,2}[月./-]\\d{1,2}|(?:今天|昨天)?\\s*\\d{1,2}[:：]\\d{2})");
    private static final Pattern PAID_VIA=Pattern.compile("(?:支付|付款|扣款)方式|付款账户|支付渠道");
    private static final Pattern ORDER_UNSETTLED=Pattern.compile("未支付|未付款|未完成支付|待确认支付|待扣款|等待支付|立即支付|立即付款|确认支付|确认付款|去支付|去付款|正在支付|支付中|支付处理中|交易失败|交易取消|交易已关闭|订单取消|订单已取消|订单关闭|订单已关闭|支付已取消|已取消支付|退款中|退款处理中|申请退款中|退款失败");
    // Some orders display logistics or fulfilment instead of a payment state.
    // Only a full single-detail header with actual payment fields qualifies.
    // It can open a proposal, never an automatic payment result.
    static boolean orderHeader(String text){
        return ORDER_TITLE.matcher(text).find()&&PAID_VIA.matcher(text).find()&&
            ORDER_TIME.matcher(text).find()&&
            SIGNED.matcher(DISCOUNT.matcher(text).replaceAll(" ")).find()&&!ORDER_UNSETTLED.matcher(text).find();
    }

    // A single wallet receipt can contain links to a list or to merchant support.
    // These are candidates for review only. The shared parser independently
    // checks competing rows and never treats a navigation link as a payment.
    static boolean detailWithLinks(String text){
        if(!(list(text)||text.contains("发送消息")))return false;
        if(hardStop(text)||ORDER_UNSETTLED.matcher(text).find())return false;
        return RECEIPT_META.matcher(text).find()&&
                (RECEIPT_STATE.matcher(text).find()||DETAIL.matcher(text).find()&&amount(text)||orderHeader(text));
    }
    static boolean hardStop(String text){
        return PRIVATE.matcher(text).find()||CHAT.matcher(text).find()||BAD.matcher(text.replace("发送消息","")).find();
    }
    static boolean repayment(String text){
        return text.contains("花呗")&&Pattern.compile("还款成功|成功还款|已还款|还款已成功|还款已完成").matcher(text).find()
            &&Pattern.compile("账单详情|交易详情|还款详情|还款凭证").matcher(text).find()
            &&Pattern.compile("付款方式|支付方式|还款方式|还款时间").matcher(text).find()
            &&!Pattern.compile("还款失败|还款中|还款处理中|待还款|确认还款|立即还款|未还款|还款已撤销").matcher(text).find()
            &&!hardStop(text)&&!ORDER_UNSETTLED.matcher(text).find()&&amount(text)&&!statementRows(text);
    }
    // The date may be separated from its label by a weekday or an icon.
    // Count the labels, not just adjacent date strings. No two independent
    // payment times or receipt titles are allowed on this review path.
    private static final Pattern BREAKDOWN_TITLE=Pattern.compile("(?m)^[ \\t]*(?:账单详情|交易详情|交易明细|账单明细|订单详情|付款详情|支付详情|收款详情|收支详情|转账详情|退款详情)[ \\t]*$");
    private static final Pattern PAYMENT_TIME=Pattern.compile("(?:支付|交易|付款|收款)时间");
    private static final Pattern DATE_VALUE=Pattern.compile("20\\d\\d[年./-]\\d{1,2}[月./-]\\d{1,2}");
    private static final Pattern DISCOUNT_WORD=Pattern.compile("优惠|折扣|抵扣|立减|已省|减免");
    private static final Pattern ORDER_REF=Pattern.compile("交易号|交易单号|订单号|商户单号|订单编号|流水号|转账单号");
    private static final Pattern PARTY=Pattern.compile("交易对方|收款方(?!式)|付款方(?!式)|商户名称|商家名称|商户全称|商户信息|收款商户|店铺名称");
    private static final Pattern PRODUCT=Pattern.compile("商品说明|商品名称|商品信息|商品描述|商品详情|交易说明|服务名称|付款说明");
    private static final Pattern PAID_STATE=Pattern.compile("交易成功|已支付|已付款|付款完成|支付成功|付款成功|收款成功|已收款|转账成功|退款成功");
    private static final Pattern PRICE_ROW=Pattern.compile("(?m)^[ \\t]*[¥￥]?[ \\t]*[+＋﹣－−–—-][ \\t]*[¥￥]?[ \\t]*[\\d,， ]+[.．]\\d{1,2}[ \\t]*元?[ \\t]*$");
    private static boolean once(Pattern pattern,String text){
        Matcher m=pattern.matcher(text);
        return m.find()&&!m.find();
    }
    // A partial WebView may have only the payment body and no title yet.
    // Never infer a transaction from that partial view. Offer one explicit
    // action if all the other payment fields are present and unambiguous.
    static boolean discountReview(String text){
        if(!DISCOUNT_WORD.matcher(text).find()||hardStop(text)||ORDER_UNSETTLED.matcher(text).find()||
           !once(PAYMENT_TIME,text)||!PAID_VIA.matcher(text).find()||!DATE_VALUE.matcher(text).find())return false;
        Matcher titles=BREAKDOWN_TITLE.matcher(text);
        boolean titled=titles.find();
        if(titled&&titles.find())return false;
        boolean identified=PARTY.matcher(text).find()&&PRODUCT.matcher(text).find();
        if(!identified&&!(titled&&ORDER_REF.matcher(text).find()))return false;
        Matcher rows=PRICE_ROW.matcher(text);
        return rows.find()&&rows.find()&&!rows.find()&&once(PAID_STATE,text);
    }
    static boolean splitPayment(String text){
        return discountReview(text)&&BREAKDOWN_TITLE.matcher(text).find();
    }
    static boolean linkedReceipt(String text){
        if(repayment(text)||splitPayment(text))return true;
        if(!detailWithLinks(text)||!amount(text)||statementRows(text))return false;
        if(orderHeader(text))return true;
        return RECEIPT_STATE.matcher(text).find()&&
                (RECEIPT_TIME.matcher(text).find()||DETAIL.matcher(text).find()||
                 TIME_LABEL.matcher(text).find()&&SIGNED.matcher(text).find()||
                 text.matches("(?s).*(交易单号|支付宝交易号|商户单号|商家订单号).*"));
    }
    private static boolean statementRows(String text){
        if(!LIST.matcher(text).find()&&!text.contains("发送消息"))return false;
        Matcher times=RECEIPT_TIME.matcher(text);
        if(times.find()&&times.find())return true;
        Matcher prices=SIGNED.matcher(DISCOUNT.matcher(text).replaceAll(" "));
        if(!prices.find())return false;
        return prices.find(Math.max(prices.start()+1,prices.end()-1));
    }
    String walletScene(String text){
        if(linkedReceipt(text))return "detail";
        return scene(text);
    }
    static String imageRejection(String text,boolean picked){
        if(PRIVATE.matcher(text).find())return "excluded_private";
        if(CHAT.matcher(text).find())return "excluded_chat";
        if(!blocked(text))return "";
        if(picked&&detailWithLinks(text))return "";
        if(BAD.matcher(text.replace("发送消息","")).find())return "excluded_state";
        return list(text)?"excluded_list":"excluded_chat";
    }
    static boolean blocked(String s){return BAD.matcher(s).find()||s.contains("花呗")&&Pattern.compile("本期应还|待还款|立即还款|确认还款|还款失败|还款处理中|还款中").matcher(s).find()&&!repayment(s)||list(s)||statementRows(s);}
    static boolean amount(String s){return MONEY.matcher(s).find()||SIGNED.matcher(s).find()||PAID_VALUE.matcher(s).find();}
    // A phrase anywhere on a page is only a candidate. Check the visible
    // structure before requesting an image or sending a proposal to the app.
    private static final Pattern BILL_TITLE=Pattern.compile("(?m)^[ \\t]*(?:(?:微信|支付宝)?(?:账单|交易记录|交易|订单|转账|收支|付款|支付|收款|退款|还款|红包)(?:详情|明细|凭证)|电子回单)(?:[，, ]*(?:标题|页面))?[ \\t]*$");
    private static final Pattern RESULT_HEADING=Pattern.compile("(?m)^(?:(?:微信|支付宝)[ ·]*)?(?:(?:支付|付款|转账|收款|扣款|扣费|消费|交易|提现|还款|退款)(?:已)?(?:成功|完成|到账)|已成功(?:支付|付款)|成功(?:支付|付款|到账)|到账成功|红包已存入零钱|已存入零钱)(?=\\s|$|[¥￥:：,，!！\\d])");
    private static final Pattern FEED=Pattern.compile("(?m)^[ \\t]*(?:消息(?:中心|列表|通知|盒子)?|通知中心|服务通知|最近(?:交易|消费|账单|订单|转账)|交易记录|收支记录|收支统计|账单概览|账单分析|消费记录|钱包首页|账单|交易列表|订单列表|我的优惠券|优惠券中心|积分明细|零钱明细|余额明细|领券中心|搜索结果|全部记录|资金明细|账单汇总|支付助手|历史订单|交易查询)(?:[ \\t:：>›]|$)");
    private static final Pattern PREVIEW=Pattern.compile("支付示例|账单示例|交易示例|示例账单|模拟支付|如何(?:查看|查询|确认)|支付教程|(?:支付|付款|消费|交易|下单)成功(?:后|即|有礼|可领|可得|享受)|成功[即后]可");
    private static final Pattern PAID_LABEL=Pattern.compile("(?:(?:本次|本单|优惠后|折后)?(?:实际(?:支付|付款|扣款|到账|收款|缴费)|实付|实收|已付|已支付|实扣|实缴)(?:金额|款项|总额|合计|款)?|(?:支付|付款|扣款|收款|退款|转账|交易|还款|到账|消费)金额)");
    private static final Pattern PAID_VALUE=Pattern.compile("(?m)(?:^|[\\s，,])"+PAID_LABEL+"\\s*(?:[（(](?:人民币)?元[）)])?[\\s:：¥￥+−-]*\\d{1,10}(?:[.．]\\d{1,2})?(?=\\s|元|$)");
    private static final Pattern VALID_TIME=Pattern.compile("(?:支付|交易|付款|收款|入账|扣款|还款|转账|退款|到账)(?:成功|完成|发生)?(?:时间|日期|时刻|日期时间)[\\s:：，,]*(?:(?:星期|周)[一二三四五六日天]\\s*)?(?:20\\d\\d[年./-]\\d{1,2}[月./-]\\d{1,2}|\\d{1,2}[月/-]\\d{1,2}|(?:今天|昨天|前天)?\\s*\\d{1,2}[:：]\\d{2})");
    private static final Pattern VALID_ID=Pattern.compile("(?:交易|订单|支付|商户|商家|转账|流水|凭证)(?:单号|订单号|编号|流水号|号)[\\s:：]*[0-9A-Za-z_-]{7,80}");
    private static final Pattern PAID_PARTY=Pattern.compile("交易(?:对方|对象)|对方(?:户名|名称|商户)|(?:收款|付款)(?:方(?!式)|商户|商家|单位|人)|(?:商户|商家|店铺|卖家|门店)(?:全称|名称|信息|简称)|收款来自|付款给");
    private static final Pattern BODY_STATE=Pattern.compile("当前状态|交易状态|支付状态|付款状态|订单状态|已支付|已付款|已收款|已到账|已扣款|已还款|已退款|已完成|交易完成");
    private static final Pattern UNSAFE_ACTION=Pattern.compile("去付款|立即下单|提交订单|确认下单|请付款|请支付|待收款|等待对方收款|待到账|支付未成功|支付取消|交易未成功|付款未成功|预计到账|重新支付|立即购买|支付超时|支付失败|扣款失败|未到账");
    // This read-only description never participates in the decision.
    static void observe(ReceiptDiagnostics.Trace trace,int nodes,String text){
        if(!trace.live())return;
        try{trace.observe(nodes,signals(text));}
        catch(RuntimeException ignored){} // Observation must not interrupt recognition.
    }
    static EnumSet<Signal> signals(String text){
        EnumSet<Signal> flags=EnumSet.noneOf(Signal.class);
        if(BILL_TITLE.matcher(text).find())flags.add(Signal.TITLE);
        if(RECEIPT_STATE.matcher(text).find()||RESULT.matcher(text).find())flags.add(Signal.STATUS);
        if(amount(text))flags.add(Signal.AMOUNT);
        if(TIME_LABEL.matcher(text).find())flags.add(Signal.TIME);
        if(ORDER_REF.matcher(text).find())flags.add(Signal.ORDER);
        if(PAID_VIA.matcher(text).find())flags.add(Signal.METHOD);
        if(list(text))flags.add(Signal.LIST);
        return flags;
    }
    static boolean overview(String text){return FEED.matcher(text).find()||PREVIEW.matcher(text).find();}
    static boolean settled(String text){
        return !hardStop(text)&&!ORDER_UNSETTLED.matcher(text).find()&&!UNSAFE_ACTION.matcher(text).find();
    }
    // Opaque web pages have no trustworthy navigation title. The bitmap must
    // independently identify one receipt. A payment slogan or a price alone
    // cannot do that, and this route must never be treated as a new payment.
    static boolean wechatWindowReceipt(String text){
        if(text==null||text.isEmpty())return false;
        String s=text.replaceAll("(?<=[\\u4e00-\\u9fff])[ \\t]+(?=[\\u4e00-\\u9fff])","");
        if(!settled(s)||overview(s)||blocked(s)&&!linkedReceipt(s)||!amount(s))return false;
        if(!imageRejection(s,linkedReceipt(s)).isEmpty())return false;
        Matcher dates=PAYMENT_TIME.matcher(s);
        if(dates.find()&&dates.find())return false;
        Matcher titles=BILL_TITLE.matcher(s);
        boolean title=titles.find();
        if(title&&titles.find())return false;
        String body=DISCOUNT.matcher(s).replaceAll(" ");
        Matcher prices=PRICE_ROW.matcher(body);
        if(prices.find()&&prices.find())return false;
        boolean signed=SIGNED.matcher(body).find();
        boolean explicit=PAID_VALUE.matcher(body).find();
        boolean status=PAID_STATE.matcher(s).find()||s.contains("交易完成")||s.contains("已到账");
        boolean dated=VALID_TIME.matcher(s).find(),id=VALID_ID.matcher(s).find();
        boolean method=PAID_VIA.matcher(s).find(),item=PRODUCT.matcher(s).find()||PAID_PARTY.matcher(s).find();
        boolean fields=s.contains("当前状态")||s.contains("交易状态");
        boolean money=signed||explicit||title&&status&&PRICE_WITH_UNIT.matcher(s).find();
        if(!money)return false;
        if(status&&(fields||title)&&(method||dated||id||item))return true;
        // OCR can lose a character in 付款方式. Only accept the surviving
        // label and a wallet value alongside both a signed total and status.
        if(signed&&status&&fields&&RECEIPT_STATUS_ROW.matcher(s).find()&&WALLET_METHOD.matcher(s).find())return true;
        if(status&&(dated||id)&&(method||item))return true;
        return signed&&(title||fields)&&dated&&(method||id);
    }
    private static final Pattern RECEIPT_STATUS_ROW=Pattern.compile("(?m)^(?:当前|交易)状态[\\s:：]*(?:支付成功|付款成功|交易成功|已支付|已付款|收款成功|已收款|已到账)[ \\t]*$");
    private static final Pattern WALLET_METHOD=Pattern.compile("(?m)^[\\u4e00-\\u9fff]{0,2}方式[\\s:：]*(?:零钱(?:通)?|银行卡|储蓄卡|信用卡|亲属卡)[ \\t]*$");
    private static final Pattern PRICE_WITH_UNIT=Pattern.compile("(?m)^[ \\t]*[￥¥][ \\t]*[\\d,，]+[.．]\\d{1,2}[ \\t]*元?[ \\t]*$");
    static boolean incompleteDetail(String text){
        return BILL_TITLE.matcher(text).find()&&VALID_ID.matcher(text).find()&&VALID_TIME.matcher(text).find()&&
            PAID_PARTY.matcher(text).find()&&PAID_STATE.matcher(text).find()&&settled(text)&&!overview(text)&&!blocked(text);
    }
    // Only the payment total, never an order total or a wallet balance, can
    // justify a prompt without a visible receipt title.
    String automaticScene(String text,boolean linked,long now){
        if(manual)return linked?"detail":scene(text);
        if(!settled(text)||overview(text)||!linked&&blocked(text))return "";
        boolean title=BILL_TITLE.matcher(text).find()||DETAIL_CLASS.matcher(activity).find();
        boolean metaTime=VALID_TIME.matcher(text).find(),id=VALID_ID.matcher(text).find();
        boolean method=PAID_VIA.matcher(text).find(),party=PAID_PARTY.matcher(text).find();
        boolean signed=SIGNED.matcher(DISCOUNT.matcher(text).replaceAll(" ")).find();
        boolean price=PAID_VALUE.matcher(text).find();
        boolean confirmed=RESULT.matcher(text).find(),state=confirmed||BODY_STATE.matcher(text).find();
        boolean description=PRODUCT.matcher(text).find();
        boolean detail=title||hint.equals("detail"),money=amount(text);
        boolean heading=RESULT_HEADING.matcher(text).find()||hint.equals("result");
        if(linked&&(repayment(text)||splitPayment(text)||orderHeader(text)))return "detail";
        boolean metadata=metaTime||id||method||party;
        if((detail||linked)&&(price||signed||state&&(money||metadata)||money&&metadata))return "detail";
        if(paymentArmed(now)&&heading&&confirmed&&!signed&&!linked&&!detail)return "result";
        boolean datedPayment=metaTime&&(id||method||party||price||state||signed);
        boolean identified=id&&(method||party||description)&&!heading;
        boolean signedReceipt=signed&&(state||method||party||id||description);
        boolean stateField=state&&RECEIPT_META.matcher(text).find()&&
            (DETAIL.matcher(text).find()||text.contains("交易状态"));
        if((signed||price||state&&money)&&(datedPayment||identified||signedReceipt||stateField))return "detail";
        // A named detail with no accessible amount may use opted-in OCR.
        // A generic, blank WebView never qualifies on the Activity alone.
        if(!money&&(title||detailWindow||hint.equals("detail")&&now<detailUntil&&walletWeb||
                state&&(metaTime||id)&&(party||method)))return "detail";
        if(confirmed&&(heading||paymentArmed(now)||price&&(party||method||id)||
            text.matches("(?s).*(?:成功向|你已向).{1,28}(?:付款|支付|转账).*")))return "result";
        if(hint.equals("result")&&!money)return "result";
        return "";
    }
    // Opaque in-memory comparison to detect a switch between two transactions
    // in the same window while the worker is preparing the review.
    private static final Pattern PRIMARY=Pattern.compile("(?:[¥￥+＋﹣－−–—-]\\s*[¥￥]?\\s*)?\\d[\\d,，]*[.．]\\d{1,2}(?!\\d)");
    // Per-visit evidence for delayed callbacks only. Keep the exact key below
    // for suppressing repeat prompts; compatibility is directional, not equality.
    static final class Snapshot {
        private final int order, time, clock, seconds, price, heading;
        Snapshot(String text){
            Matcher id=VALID_ID.matcher(text),when=VALID_TIME.matcher(text),money=PRIMARY.matcher(text);
            order=id.find()?id.group().hashCode():0;
            boolean dated=when.find();
            time=dated?when.group().hashCode():0;
            int colon=dated?clockColon(text,when.end()):-1;
            clock=colon<0?0:text.substring(colon>=2&&Character.isDigit(text.charAt(colon-2))?colon-2:colon-1,colon+3).hashCode();
            seconds=colon>=0&&colon+5<text.length()&&":：".indexOf(text.charAt(colon+3))>=0&&
                Character.isDigit(text.charAt(colon+4))&&Character.isDigit(text.charAt(colon+5))?
                text.substring(colon+4,colon+6).hashCode():0;
            if(money.find()){
                price=money.group().hashCode();
                String prefix=text.substring(0,money.start()).trim();
                int split=prefix.lastIndexOf('\n');
                // Only compare a name in the title / name / amount layout.
                // A changing banner or a navigation control is not a merchant.
                String title=split<0?"":prefix.substring(0,split).trim();
                title=title.substring(title.lastIndexOf('\n')+1).trim();
                heading=BILL_TITLE.matcher(title).matches()?prefix.substring(split+1).trim().hashCode():0;
            }else price=heading=0;
        }
        // VALID_TIME may stop at the date. Compare an adjacent HH:mm as
        // well, so two purchases on the same day need not share a key.
        private static int clockColon(String text,int start){
            while(start<text.length()&&Character.isWhitespace(text.charAt(start)))start++;
            int end=start;
            while(end<text.length()&&end-start<2&&Character.isDigit(text.charAt(end)))end++;
            if(end==start||end+2>=text.length()||":：".indexOf(text.charAt(end))<0||
                !Character.isDigit(text.charAt(end+1))||!Character.isDigit(text.charAt(end+2)))return -1;
            return end;
        }
        boolean continues(String text){
            Snapshot next=new Snapshot(text);
            if(order!=0&&order!=next.order||time!=0&&time!=next.time||
                    clock!=0&&clock!=next.clock||seconds!=0&&seconds!=next.seconds||
                    price!=0&&price!=next.price)return false;
            if(order!=0)return true;
            if(price!=0)return heading==0||next.heading==0||heading==next.heading;
            // A newly appearing price alone cannot bind a previously empty page.
            return time!=0||next.order==0&&next.time==0&&next.price==0;
        }
    }
    static int identity(String text){
        Matcher id=VALID_ID.matcher(text),time=VALID_TIME.matcher(text),price=PRIMARY.matcher(text);
        int key=id.find()?id.group().hashCode():0;
        if(time.find())key=key*31+time.group().hashCode();
        if(price.find())key=key*31+price.group().hashCode();
        return key;
    }
    String scene(String text){
        if(blocked(text))return "";
        text=text.replaceAll("[\\u200b-\\u200f\\ufeff\\u202a-\\u202e\\u2066-\\u2069]","");
        if(manual||hint.equals("detail")||DETAIL.matcher(text).find()||RECEIPT_TITLE.matcher(text).find()||SIGNED.matcher(DISCOUNT.matcher(text).replaceAll(" ")).find())return "detail";
        boolean fields=FIELD.matcher(text).find();
        if(fields&&text.matches("(?s).*(交易状态|订单状态|账单服务|对订单有疑).*"))return "detail";
        if(fields&&text.matches("(?s).*(已支付|订单已完成|已付款|已退款|已收款|交易完成|实付金额|实际支付|已转账).*")&&!RESULT.matcher(text).find())return "detail";
        if(fields&&text.matches("(?s).*(?:商户单号|账单服务|商品说明).*")&&text.matches("(?s).*(?:支付时间|交易时间|付款时间).*"))return "detail";
        if(text.matches("(?s).*(交易单号|交易订单号|交易号|商户单号).*")&&text.matches("(?s).*(支付方式|付款方式|支付时间|交易时间|付款时间).*"))return "detail";
        if(RESULT.matcher(text).find()||hint.equals("result"))return "result";
        return "";
    }
}
