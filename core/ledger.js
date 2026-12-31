/* The same dependency-free code runs in the UI and in the Android background worker
   (Rhino, interpreter mode). Keep it ES5 compatible. All amounts are integer fen. */
var LedgerCore = (function () {
  "use strict";
  var APPS = [
    ["ali","支付宝","com.eg.android.AlipayGphone","扫码付款、转账、红包、提现、账单详情"],
    ["wx","微信","com.tencent.mm","扫码付款、转账、红包、提现、账单详情"],
    ["union","云闪付","com.unionpay","扫码付款、转账、账单详情"],
    ["jrf","京东金融","com.jd.jrapp","扫码付款、我的账单、账单详情"],
    ["jd","京东商城","com.jingdong.app.mall","购物、我的钱包、账单详情"],
    ["pdd","拼多多","com.xunmeng.pinduoduo","购物"],
    ["mt","美团","com.sankuai.meituan","团购、点外卖"],
    ["dp","大众点评","com.dianping.v1","团购、点外卖"],
    ["wm","美团外卖","com.sankuai.meituan.takeoutnew","点外卖"],
    ["alibaba","阿里巴巴","com.alibaba.wireless","购物"],
    ["fish","闲鱼","com.taobao.idlefish","购物、收款"],
    ["hema","盒马","com.wudaokou.hippo","购物、生鲜配送"]
  ];
  var groups = [
    ["out","食品餐饮","utensils","早餐,午餐,晚餐,生鲜食品,饮料,零食,夜宵,外卖"],
    ["out","购物消费","bag","日常家居,服饰鞋包,数码电器,个护美妆,其他购物"],
    ["out","居家生活","house","话费宽带,电费,水费,燃气费,物业费,房租还贷,车位费,家政清洁,房租,水电燃气,物业,日用品,通信"],
    ["out","交通出行","car","公交地铁,打车,加油,车票,停车"],
    ["out","文化娱乐","film","电影,游戏,会员,运动,旅行"],
    ["out","医疗健康","heart","药品,看病,保险"],
    ["out","教育学习","book","书籍,课程,学费"],
    ["out","人情往来","gift","红包,礼物,转账,聚会"],
    ["out","其他","dots","手续费,其他支出"],
    ["in","职业收入","wallet","工资,奖金,兼职,补贴"],
    ["in","其他收入","coins","收款,红包,退款,报销,转账,利息,理财收益"]
  ];
  var builtIn = [
    ["退款|退回|退货款|退还|原路返还","其他收入-退款"],["报销","其他收入-报销"],
    ["工资|薪水|薪资|月薪|发薪","职业收入-工资"],["奖金|年终奖","职业收入-奖金"],
    ["兼职|稿费","职业收入-兼职"],["津贴|补贴","职业收入-补贴"],["利息|结息","其他收入-利息"],
    ["收益|分红","其他收入-理财收益"],["红包","其他收入-红包"],["转账","其他收入-转账"],
    ["公交|地铁|轨道交通|乘车码|公共交通","交通出行-公交地铁"],["打车|滴滴|出租车|网约车|出行服务|高德","交通出行-打车"],
    ["停车|车位","交通出行-停车"],["加油|中石化|中石油|充电桩","交通出行-加油"],
    ["车票|铁路|12306|高铁|机票|航空","交通出行-车票"],
    ["自来水|水费|供水|水务","居家生活-水费"],["电费|供电|电网","居家生活-电费"],["燃气|天然气|煤气费","居家生活-燃气费"],
    ["话费|宽带|中国移动|联通|电信","居家生活-话费宽带"],["物业费|物业管理","居家生活-物业费"],["房贷|按揭","居家生活-房租还贷"],
    ["家政|保洁","居家生活-家政清洁"],["房租|租金|租房","居家生活-房租"],["电费|水费|燃气|供电|供水","居家生活-水电燃气"],
    ["物业","居家生活-物业"],["话费|宽带|中国移动|联通|电信","居家生活-通信"],
    ["药房|医药|买药|药店","医疗健康-药品"],["医院|诊所|挂号|牙科|体检","医疗健康-看病"],
    ["保险","医疗健康-保险"],["电影|影院|猫眼","文化娱乐-电影"],["游戏|王者荣耀","文化娱乐-游戏"],
    ["健身|球馆|跑步|运动","文化娱乐-运动"],["酒店|民宿|旅行|景点","文化娱乐-旅行"],
    ["会员|订阅|视频","文化娱乐-会员"],["图书|书店|书籍","教育学习-书籍"],["学费|培训","教育学习-学费"],
    ["红包","人情往来-红包"],["送礼|礼物","人情往来-礼物"],["手续费","其他-手续费"],
    ["早餐|早饭|早点|包子|豆浆","食品餐饮-早餐"],["午餐|午饭|中饭|中餐","食品餐饮-午餐"],
    ["晚餐|晚饭","食品餐饮-晚餐"],["夜宵|宵夜","食品餐饮-夜宵"],
    ["奶茶|咖啡|茶饮|饮品|饮料|瑞幸|星巴克|蜜雪|喜茶|果茶|可乐","食品餐饮-饮料"],
    ["零食|面包|烘焙|蛋糕|甜品|冰淇淋","食品餐饮-零食"],
    ["生鲜|菜市场|买菜|盒马|水果|蔬菜|鲜肉|鲜果|超市买菜","食品餐饮-生鲜食品"],
    ["外卖|饿了么","食品餐饮-外卖"],["棉签|家居|纸巾|日用品|清洁|洗衣液|日用","购物消费-日常家居"],
    ["服装|衣服|鞋子|裤子|服饰|外套","购物消费-服饰鞋包"],["数码|耳机|手机|充电器|电脑|电器","购物消费-数码电器"],
    ["美妆|护肤|化妆|洗发","购物消费-个护美妆"],["转账","人情往来-转账"]
  ];
  function pad(v) { return (v<10?"0":"")+v; }
  function dateStr(d) { return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
  function timeStr(d) { return pad(d.getHours())+":"+pad(d.getMinutes()); }
  function noon(s) { var f=s.split("-"); return new Date(+f[0],+f[1]-1,+f[2],12); }
  function validDate(s) { return typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) && s>="1900-01-01" && s<="2199-12-31" && dateStr(noon(s))===s; }
  function plusDays(s,n) { var d=noon(s); d.setDate(d.getDate()+n); return dateStr(d); }
  function nextDate(s,unit,step,anchor) {
    step=+step||1;
    if(unit==="day"||unit==="week") return plusDays(s,(unit==="day"?1:7)*step);
    var d=noon(s),a=noon(anchor||s), goal=new Date(d.getFullYear(),d.getMonth()+(unit==="year"?12:1)*step,1,12);
    goal.setDate(Math.min(a.getDate(),new Date(goal.getFullYear(),goal.getMonth()+1,0).getDate()));
    return dateStr(goal);
  }
  function id(prefix) { return (prefix||"i")+new Date().getTime().toString(36)+Math.random().toString(36).slice(2,11); }
  function own(o,k) { return Object.prototype.hasOwnProperty.call(o,k); }
  function copy(a) { return JSON.parse(JSON.stringify(a)); }
  function find(list,k) { for(var i=0;i<list.length;i++) if(list[i].id===k)return list[i]; return null; }
  function has(arr,v) { return arr.indexOf(v)!==-1; }
  function cents(v,negative) {
    var s=String(v).trim().replace(/[,，\s￥¥元]/g,"");
    var m=/^([+-]?)(\d{1,10})(?:\.(\d{0,2}))?$/.exec(s);
    if(!m||(m[1]==="-"&&!negative)) return null;
    return (m[1]==="-"?-1:1)*(+m[2]*100+Number(((m[3]||"")+"00").substr(0,2)));
  }
  function initial() {
    var cats=[];
    groups.forEach(function(g) {
      cats.push({id:id("c"),type:g[0],name:g[1],icon:g[2]});
      g[3].split(",").forEach(function(sub) { cats.push({id:id("c"),type:g[0],name:g[1]+"-"+sub,icon:g[2]}); });
    });
    return {
      version:1, receiptVersion:2, lineage:id("s"), updated:0, current:"daily",
      books:[{id:"daily",name:"日常账本",budget:0,budgets:{}}],
      records:[], accounts:[], debts:[], holdings:[], wishes:[], plans:[], rules:[], fixes:[], inbox:[],
      categories:cats, tags:[],
      settings:{name:"记账人",avatar:"",hidden:false,weekMonday:false,lunar:true,theme:"mint",dismissed:[],plus:false,reminder:false,remindAt:"20:00"},
      auto:{enabled:false,notifications:true,access:false,details:true,showQuick:false,wxOcr:false,wxBlankOcr:false,aliOcr:false,ocr:true,watch:false,removeShot:false,alert:true,direct:true,
        apps:APPS.map(function(a){return a[0];}),book:"",account:"",dedup:150,allowIncome:true,minCents:1,learn:false,ignored:[]}
    };
  }
  // Idempotent and additive. Old records, user categories and automation preferences stay intact.
  function upgrade(db) {
    if((db.receiptVersion||0)>=2)return false;
    var parent=db.categories.filter(function(c){return c.type==="out"&&c.name==="居家生活";})[0];
    if(parent)groups[2][3].split(",").slice(0,8).forEach(function(name){
      var path="居家生活-"+name;
      if(!db.categories.some(function(c){return c.type==="out"&&c.name===path;}))
        db.categories.push({id:id("c"),type:"out",name:path,icon:parent.icon});
    });
    if(typeof db.auto.details!=="boolean")db.auto.details=true;
    if(typeof db.auto.wxOcr!=="boolean")db.auto.wxOcr=false;
    db.receiptVersion=2;
    return true;
  }
  function byApp(key) { for(var i=0;i<APPS.length;i++)if(key===APPS[i][0]||key===APPS[i][2])return APPS[i]; return null; }
  function enabled(db,key,channel) {
    var a=db.auto, app=byApp(key);
    if(!a.enabled)return false;
    if(channel==="folder")return a.watch&&a.ocr;
    if(channel!=="notification"&&channel!=="screen") return false;
    return !!(app && has(a.apps,app[0]) && (channel==="screen"?a.access:a.notifications));
  }
  function classify(db,text,type,app,hour,book) {
    if(type==="move")return "账户转账";
    var lower=text.toLowerCase();
    var hit="",acc="",i,k,entry;
    var rules=db.fixes.concat(db.rules);
    for(i=0;i<rules.length;i++) {
      entry=rules[i];
      if(entry.type!==type||(entry.book&&entry.book!==book)||(entry.app&&entry.app!==app))continue;
      var keys=entry.keyword.toLowerCase().split(/[,，|、]/);
      for(k=0;k<keys.length;k++) if(keys[k].trim()&&has(lower,keys[k].trim())) return entry.category;
    }
    var names={};
    db.categories.forEach(function(c){if(c.type===type)names["$"+c.name]=true;});
    for(i=0;i<builtIn.length;i++) {
      var pair=builtIn[i];
      if(own(names,"$"+pair[1])&&new RegExp(pair[0],"i").test(text)) { hit=pair[1]; break; }
    }
    if(!hit&&type==="in")hit="其他收入-收款";
    if(!hit&&(/餐|饭|食堂|面馆|米粉|小吃|火锅|烧烤|炸鸡|拉面|沙县|肯德基|麦当劳|汉堡|寿司|麻辣烫|吃了|吃的/.test(text)||app==="wm"||app==="dp")) {
      hit=app==="wm"?"食品餐饮-外卖":"食品餐饮-"+(hour<5?"夜宵":hour<10?"早餐":hour<16?"午餐":hour<22?"晚餐":"夜宵");
    }
    if(!hit&&app==="hema")hit="食品餐饮-生鲜食品";
    if(!hit&&(/购物|商店|商城|超市|便利店|商行|百货|商品|买了/.test(text)||has(["jd","pdd","mt","alibaba","fish"],app)))hit="购物消费";
    if(hit&&own(names,"$"+hit))return hit;
    if(own(names,"$其他"))return "其他";
    for(i=0;i<db.categories.length;i++)if(db.categories[i].type===type)return db.categories[i].name;
    return type==="out"?"其他":"其他收入";
  }
  function normalized(input) {
    return String(input||"").slice(0,8000).replace(/商[戸戶]/g,"商户").replace(/名[稱称祢]/g,"名称").replace(/(商户|商家|店铺|商品)[各名][称祢稱]/g,"$1名称").replace(/[！-～]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-65248);})
      .replace(/[﹣−–—]/g,"-").replace(/[\u202a-\u202e\u2066-\u2069]/g,"").replace(/[\u200b-\u200f\ufeff]/g,"").replace(/[\t\u00A0　 ]+/g," ")
      .replace(/\r/g,"\n").replace(/\n+/g,"\n")
      .replace(/(^|\n)([+-])\s*(?:[￥¥]\s*)?(?=\d)/g,"$1$2").replace(/([¥￥])\s*\n\s*(\d)/g,"$1$2")
      .replace(/(\d)[ \t]*\n?[ \t]*[.。][ \t]*\n?[ \t]*(\d\d)(?=\D|$)/g,"$1.$2").replace(/(\d)[,，](?=\d{3}(?:\D|$))/g,"$1")
      .replace(/(?:\d[ \t]+){1,8}\d[ \t]*[.。][ \t]*\d[ \t]*\d(?=\D|$)/g,function(n){return n.replace(/[ \t]/g,"");})
      .replace(/(\d)[ \t]*[.。][ \t]*(\d{1,2})(?=\D|$)/g,"$1.$2").trim();
  }
  // WebViews may expose the whole receipt in a single description. Split only
  // recognized labels and standalone signed money, never phone or order digits.
  // A receipt often ends in a link back to a list. A real list heading still
  // blocks recognition. Never remove a warning or a checkout/password prompt.
  // "红包" can mean a second transfer. Treat it as a coupon only when there is
  // one receipt, one reduction and an original total that balances to the cent.
  function reconcileCoupon(s) {
    if(!/红包/.test(s)||multiPage.test(s))return s;
    // OCR may lose the title. An explicit timestamp is also a receipt marker;
    // it is never proof of payment and cannot itself trigger automatic booking.
    if(!/(?:交易成功|支付成功|付款成功|账单详情|交易详情|当前状态|(?:支付|交易|付款)时间\s*:?\s*20\d\d[年./-])/.test(s))return s;
    var gross=/(?:订单金额|商品总额|订单总额|原价|商品金额|消费金额)\s*:?\s*[¥￥]?\s*(\d{1,10}(?:\.\d{1,2})?)\s*元?(?=\s|$)/.exec(s);
    var off=/(?:^|\n)[ \t]*红包\s*:?[\s¥￥]*-[\s¥￥]*(\d{1,10}\.\d\d)\s*元?(?=\s|$)/.exec(s);
    if(!gross||!off)return s;
    var remaining=s.slice(0,off.index)+"\n"+s.slice(off.index+off[0].length);
    var prices=remaining.match(/(?:^|\n)[ \t]*[¥￥]?[ \t]*[+-][ \t]*[¥￥]?[ \t]*\d{1,10}\.\d\d\s*元?(?=\s|$)/g)||[];
    if(prices.length!==1||prices[0].indexOf("-")<0)return s;
    var paid=cents(prices[0].match(/\d+\.\d\d/)[0]),discount=cents(off[1]);
    if(!paid||!discount||paid+discount!==cents(gross[1]))return s;
    return s.slice(0,off.index)+"\n红包抵扣 -"+off[1]+s.slice(off.index+off[0].length);
  }
  function pageChrome(s) {
    s=reconcileCoupon(s);
    s=s.replace(/(?:返回|查看|进入|前往)(?:全部账单|全部交易|账单列表|交易列表|我的订单|全部订单)(?:[ >›〉»]*)/g,"");
    if(/(?:当前状态|账单详情|交易详情|交易单号|支付时间|付款时间|交易时间|支付成功|付款成功|交易成功)/.test(s)){
      s=s.replace(/(?:付款码支付|付款码付款|通过付款码(?:完成)?支付|条码支付|被扫支付)/g,"扫码支付");
      // Some Android WebViews expose the same complete receipt first as a
      // container description, then as individual nodes. Verify both copies.
      var lines=s.split("\n"),first=lines[0].replace(/[\s,，:：]/g,"");
      if(lines.length>=3&&first.length>=12&&lines.slice(1).join("").replace(/[\s,，:：]/g,"")===first)s=lines.slice(1).join("\n");
      s=s.replace(/(^|\n)([+\-]\s*[¥￥]?\d{1,10}\.\d\d\s*元?)[ \t]*\n[ \t]*\2(?=\n|$)/g,"$1$2");
    }
    return s;
  }
  function pageLines(s) {
    return s.replace(/(^|\n)\s*(?:(?:关闭|返回|更多|微信支付|微信|支付宝|交易详情|账单详情|订单详情)[,，\s]+){1,6}(?=[^\n]{2,60}?\s[+\-]\s*[¥￥]?\s*\d+\.\d\d)/g,"$1")
      .replace(/[\s,，]+(?=(?:当前状态|支付时间|收款时间|交易时间|交易号|付款时间|支付方式|收款方|付款方式|商家名称|商户名称|退款时间|交易单号|商户单号|商品说明|商品名称|交易对方|商品|订单编号|收款金额|实际支付|实付金额|交易金额|支付金额|付款金额|优惠金额|商家优惠|到账金额|订单金额|支付成功|付款成功|交易成功|交易详情|账单详情|订单详情)(?:[,，\s:]|$))/g,"\n")
      .replace(/(?:^|\n)(关闭|返回|更多|微信支付|微信|支付宝|交易详情|账单详情|订单详情|当前状态|支付时间|交易时间|付款时间|支付方式|收款方|付款方式|交易单号|商户单号|商品|商品说明|商户名称|商家名称)[,， \t]+/g,"\n$1\n")
      .replace(/([^\s,，])[,， \t]+([+\-])\s*[¥￥]?\s*(\d{1,10}\.\d\d)\s*元?(?=\s|[,，]|$)/g,"$1\n$2$3")
      .replace(/[,， \t]+(?=\n|$)/g,"").trim();
  }
  // Shared roles, independent of the wallet or the ordering of its fields.
  // Only apply to visible receipts and explicitly selected pictures. Never
  // invent a payment state or rewrite a notification, manual note or ID.
  function receiptFields(s) {
    return s
      // OCR can join a Chinese label and its value. Normalize each role once
      // so a missing separator cannot change which alias the picker understands.
      .replace(/(^|[\s,|])(收款|付款)(?:单位|商家|商户|方|人)(?:全称|名称|姓名)(?=[\s:\u4e00-\u9fffA-Za-z])/g,"$1$2方")
      .replace(/(^|[\s,|])(?:对方(?:户名|(?:商户|商家)(?:全称|名称)?)|(?:卖家|店铺|门店|商店|商家|商户)(?:名字|名称|简称))(?=[\s:\u4e00-\u9fffA-Za-z])(?!编号|单号|号|代码|ID)/g,"$1交易对方")
      .replace(/(^|[\s,|])(?:项目名称|服务名称|订单内容|交易摘要|交易用途|商品标题|消费项目|付款事由|支付说明)(?=[\s:\u4e00-\u9fffA-Za-z])/g,"$1商品说明")
      .replace(/(^|[\s,|])(?:(?:支付|付款|交易)(?:成功|完成|发生)(?:时间|时刻)|(?:扣款|入账)时间|交易日期时间)(?=[\s:]*20\d\d[年./-])/g,"$1支付时间")
      .replace(/(^|[\s,|])(?:退款|退回)(?:成功|完成|到账)(?:时间|日期)(?=[\s:])/g,"$1退款时间")
      .replace(/(^|[\s,|])(?:本次|本单|合计|优惠后|折后|用户|买家)?(?:实付(?:金额|总额|合计|款项|款)?|实际(?:支付|付款|扣款|扣除|缴费)(?:金额|总额|款项)?|实扣(?:金额)?|实缴(?:金额)?)(?:\s*\((?:人民币元?|元|CNY)\))?(?=[\s:¥￥+\-]*\d)/gi,"$1实付金额")
      .replace(/(^|[\s,|])(?:本单已省|已减免|共减免|优惠总额|本次节省|累计优惠金额|共节省|总优惠金额)(?=[\s:¥￥+\-]*\d)/g,"$1优惠金额")
      .replace(/(^|[\s,|])(实付金额|付款金额|支付金额|交易金额|收款金额|到账金额|退款金额|消费金额|还款金额|转账金额)\s*\((?:人民币元?|元|CNY)\)/gi,"$1$2")
      .replace(/(^|[\s,|])(?:银行卡可用余额|账户可用余额|剩余可用额度|本月累计消费|累计消费金额|累计节约|剩余积分|可用积分)(?=[\s:¥￥+\-]*\d)/g,"$1余额");
  }
  function receiptAmounts(s) {
    // Ignore offers, not discounts actually applied to this transaction.
    // Keep non-price lines intact for the safety, list and duplicate checks.
    return s.replace(/(?:^|\n)[ \t]*(?:推荐服务|分期服务|分期优惠)[ \t:：]*\n?(?:[^\n]{0,28}\n)?[^\n]{0,30}(?:利息|手续费|费率|分期|去分期)[^\n]{0,60}(?:\n[ \t]*(?:立减|可省|优惠|折扣)[^\n]{0,30})?(?=\n|$)/g,"\n")
      .replace(/(?:^|\n)[ \t]*(?:利息|分期手续费|分期利率)[^\n]{0,40}(?:折|优惠|立减|分期)[^\n]{0,40}(?=\n|$)/g,"\n")
      .replace(/(^|\n)[ \t]*(?:去?领(?:取)?(?:优惠)?券|下次(?:支付|付款|消费|可省)|最高(?:立减|可省|减免)|可领(?:取)?红包|可享(?:立减|优惠)|再买一单|领取奖励)[^\n]{0,80}(?=\n|$)/g,"$1")
      .replace(/(?:运费|服务费|配送费|包装费|手续费|找零|可用积分|已获积分|奖励金|应还余额|剩余应还)[\s:¥￥元+\-]*\d{1,10}(?:\.\d\d?)?(?:\s*元)?(?=$|[^\d.])/g,"\n");
  }
  function receiptParty(s,kind) {
    var label=/(?:^|[\s|,])(交易对方|商户名称|商家名称|收款商户|收款单位|收款方(?!式)|付款方(?!式)|对方名称|商户全称|商家全称|转账方(?!式)|收款人|付款人|卖家昵称)\s*:?\s*([^\n,|;]{1,64})/g,match;
    var best="",score=-1;
    while((match=label.exec(s))){
      var name=match[2].split(/(?:交易时间|支付时间|订单号|付款时间|支付方式|付款方式|交易单号|商户单号|交易状态|当前状态|商家服务|商品说明|商品名称|交易金额|实付金额|付款金额|支付金额|到账金额|[¥￥]|\s[+\-]\d)/)[0].trim();
      if(!name||/^(?:我|本人|自己|我的账户|本人账户|名称|详情|暂无|未填写|查看|收款人|商家|订单|商户|付款方|收款方|微信支付|支付宝|更多|服务|[+\-]?\d+([.]\d+)?元?)$/.test(name))continue;
      var role=match[1],side=/^(?:收款|付款)[方人]$/.test(role);
      var priority=!side?3:(kind==="in"?/^付款/:/^收款/).test(role)?2:1;
      if(priority>score){best=name;score=priority;}
    }
    return best.replace(/\d{7,}/g,"***").slice(0,48);
  }
  function combinedDiscount(s,paid,fallback) {
    var gross=/(?:订单金额|订单总额|商品金额|商品总额|消费金额|原价)\s*:?\s*[¥￥]?\s*(\d{1,10}(?:\.\d{1,2})?)\s*元?(?=\s|$)/.exec(s);
    if(!gross||cents(gross[1])<=paid)return fallback;
    var delta=cents(gross[1])-paid;
    var parts=/(?:^|\n)[ \t]*(?:店铺|商家|平台|商户|支付|配送|会员|银行卡|商品|红包|积分)?(?:优惠金额|优惠|立减|抵扣|减免|满减)\s*:?\s*[¥￥]?-?\s*[¥￥]?\s*(\d{1,10}(?:\.\d{1,2})?)\s*元?(?=\s|$)/g;
    var m,total=0,count=0;
    while((m=parts.exec(s))){
      total+=cents(m[1]);count++;
    }
    return count>1&&total===delta?total:fallback;
  }
  function zhNum(s) {
    var sum=0,section=0,n=0,i;
    for(i=0;i<s.length;i++) {
      var ch=s.charAt(i),num="零一二三四五六七八九".indexOf(ch);
      if(ch==="两")num=2;
      if(num>=0) n=n*10+num;
      else if(ch==="万"){sum+=(section+n||1)*10000;section=0;n=0;}
      else {section+=(n||1)*({"十":10,"百":100,"千":1000}[ch]||0); n=0;}
    }
    return sum+section+n;
  }
  function spoken(s) {
    s=s.replace(/([零一二两三四五六七八九十百千万]+)(?:点([零一二三四五六七八九]{1,2}))?(?=[元块角毛分]|[，。,.! ]|$)/g,
      function(all,x,y){return String(zhNum(x))+(y?"."+y.split("").map(function(c){return zhNum(c);}).join(""):"");});
    return s.replace(/(\d+)[块元](\d)(?:毛|角)?(?:(\d)分?)?(?!\d)/g,function(all,x,y,z){return x+"."+y+(z||"0")+"元";})
      .replace(/(\d+)块/g,"$1元");
  }
  var bad=/验证码|校验码|动态密码|登录密码|交易密码|支付密码|安全码|短信口令|授权码|验证码已发送|银行卡密码|输入密码|免密签约/;
  var fail=/支付失败|付款失败|扣款失败|转账失败|交易失败|支付未成功|支付已取消|已取消支付|订单取消|订单已取消|订单关闭|订单已关闭|交易关闭|交易取消|交易已关闭|支付已关闭|未支付|尚未付款|未付款|未完成支付|待确认支付|待扣款|待支付|等待支付|待付款|等待付款|立即支付|立即付款|确认付款|确认支付|请付款|请支付|去支付|去付款|支付中|支付处理中|转账中|等待收款|等待对方收款|待对方收款|请确认收款|请及时收款|请收款|待收款|待领取|待到账|退款中|退款申请|申请退款中|退款处理中|退款失败|预计到账|处理中，请|请尽快支付|付款码|收款码名片|支付超时|扣款提醒.{0,12}将|即将扣款|将于.{0,18}扣款|代付请求|下单成功.{0,16}请/;
  var success=/成功扣费|已扣费|扣费成功|支付成功|付款成功|已付款|已支付|成功支付|成功付款|完成支付|支付完成|付款完成|付款已完成|支付已完成|成功扣款|扣款成功|已扣款|成功消费|消费成功|交易成功|交易已完成|交易完成|还款成功|成功还款|订单已完成|已完成付款|到账通知|收款成功|收款到账|到账成功|成功到账|已到账|已收款|收到.{0,18}(?:元|红包|转账|收款)|收钱到账|微信支付收款|微信收款|二维码收款|转账成功|转账已收款|已转账|转账到账|成功转账|提现成功|提现到账|提现已到账|退款成功|退款到账|已退款|退款完成|已退回|成功退款|已存入|红包已领取|发出的红包|发出红包|已发出红包|领取了.{0,18}红包|已发红包|已成功向.{1,28}(?:付款|支付|转账)|向你(?:转账|付款)|给你转账|转账给你|向您(?:转账|付款)|给您转账|转账给您|已存入零钱|红包已存入|已领完|收款通知|支付凭证|付款凭证|交易提醒|支出通知|动账通知|支付通知|付款通知|消费通知|支出提醒|扣款通知|支付支出|刷卡消费|快捷支付消费|入账通知|收款凭证|转入通知|你向.{1,26}(?:付款|支付|转账)了?|您向.{1,26}(?:付款|支付|转账)了?|你已向|您已向|已向.{1,30}付款|成功向.{1,25}(?:支付|付款)|你(?:已)?(?:支付|付款|消费)了?|您(?:已)?(?:支付|付款|消费)了?/;
  function paymentTitle(text) {
    // Notifications from WeChat frequently have the app name as their outer title and
    // the official service as a sender or a prefix in the first message.
    var s=text.trim().replace(/^(?:微信(?:\(\d+\))?|WeChat)(?:\s*[:·]\s*|\s*\n\s*)/i,"")
      .replace(/^\s*(?:\[\d+条(?:新消息|消息)?\]|\(\d+条(?:新消息|消息)?\)|\d+条新消息)\s*/,"");
    return /^(?:微信支付(?:凭证|通知|助手|商家助手|商户助手|收款|商户服务)?|微信收款助手|微信收款商业版|微信转账助手|微信红包|支付凭证|付款凭证|收款到账通知|收款通知|腾讯服务|零钱通|微信支付分|微信支付服务|微信记账本)(?:$|[\s·:（(,，\[\]【】])/.test(s);
  }
  var resultWords=/成功向.{1,28}(?:付款|支付|转账)|你已向.{1,28}付款|支付成功|付款成功|已成功付款|成功支付|支付完成|付款完成|付款已完成|支付已完成|成功付款|扣款成功|成功扣款|成功扣费|扣费成功|消费成功|收款成功|收款到账|到账成功|成功到账|转账成功|转账到账|退款成功|退款到账|退款完成|提现成功|还款成功|红包已存入|已存入零钱|二维码收款|交易成功/;
  var detailWords=/(?:^|\n|\s)(?:账单详情|交易详情|交易记录详情|订单详情|转账详情|收支详情|支付详情|退款详情|付款详情|收款详情|红包详情|账单明细|交易明细|订单明细|支付明细|转账明细|付款明细|收款明细|退款明细|电子回单|交易凭证|转账凭证|收款凭证)(?:\s|$|[:丨|])/;
  var detailFields=/支付时间|交易时间|付款时间|创建时间|交易号|收款时间|转账时间|交易单号|支付方式|付款方式|收款方式|交易订单号|商户单号|交易对方|商户全称|收款方|商品说明|商品名称|交易类型|收支类型|订单号/;
  var multiPage=/全部账单|全部交易|账单列表|交易列表|本月支出|本月收入|筛选条件|搜索账单|账单统计|交易记录列表|收支明细列表|月度账单|导出账单|全部订单|我的订单/;
  function stripDiscounts(s) {
    return s.replace(/(?:优惠券?|优惠金额|立减|红包抵扣|折扣|抵扣|减免|积分|商户优惠|平台优惠|已省|返现|已优惠|手续费|运费)\s*[:：]?\s*[¥￥]?\s*[+\-]\s*[¥￥]?\s*\d+(?:\.\d{1,2})?\s*元?/g,"\n");
  }
  // Also handles OCR splitting an unrelated label and its figure across lines.
  // The unmodified receipt is retained for notes, discounts and order matching.
  function payableFigures(s) {
    return s.replace(/(?:原(?:支付|交易|订单|付款|消费|实付|扣款)(?:金额|总额)?|退款前金额|原价|账户余额|可用余额|钱包余额|余额|可用额度|银行卡尾号|尾号|积分|已省|手续费|优惠券?|优惠金额|红包抵扣|交易单号|订单号|商户单号|卡号)[\s:¥￥()元+\-]*\d{1,10}(?:\.\d{1,2})?(?:\s*元)?(?=$|[^\d.])/g,"\n");
  }
  function signedAmount(s) {
    return /(?:^|\n)\s*(?:[￥¥]\s*)?([+-])\s*(?:[￥¥]\s*)?(\d{1,10}\.\d{1,2})\s*(?:元)?(?=\s|$)/.exec(stripDiscounts(s));
  }
  function headerMerchant(s) {
    var lines=s.split("\n"),i,j;
    for(i=0;i<lines.length;i++){
      var line=lines[i].trim();
      if(!/^(?:[¥￥]\s*)?[+-]?\s*[¥￥]?\s*\d{1,10}\.\d\d\s*元?$/.test(line))continue;
      for(j=i-1;j>=0&&i-j<=3;j--){
        var t=lines[j].trim();
        if(!t||/^(?:图标|头像|图片|logo|¥|￥|人民币|[+ -])$/i.test(t))continue;
        if(t.length<2||t.length>48||!/[a-zA-Z\u4e00-\u9fff]/.test(t)||/^[\d.,+¥￥-]|[=:：]|成功|订单|支付|金额|实付|已付款|付款完成|交易|当前状态|收款|详情|账单|优惠|红包|立减|减免|折扣|抵扣|返现|已省|手续费|运费|余额|查看|微信|支付宝|返回|更多|关闭|完成|已到账|已退款|已收钱|扣款|凭证|到账|累计/.test(t))break;
        return t.replace(/\d{7,}/g,"***");
      }
    }
    return "";
  }
  function singlePage(s) {
    var rows=stripDiscounts(s).match(/(?:^|\n)[ \t]*[+-][ \t]*[￥¥]?[ \t]*\d+\.\d\d(?=\s|$)/g)||[];
    var sales=s.match(/(?:支付|交易|付款|收款)时间\s*:?\s*20\d\d/g)||[];
    return !multiPage.test(s)&&rows.length<2&&sales.length<2&&
      !/聊天记录|发送消息|按住\s*说话|更多功能按钮|切换到语音|表情按钮|群聊信息|公众号会话|搜索聊天|切换到键盘/.test(s);
  }
  function scene(s,app,hint) {
    if(!singlePage(s))return "other";
    var head=signedAmount(s), fields=detailFields.test(s);
    if(hint==="detail"||huabeiPaid(s)||detailWords.test(s)||/(当前状态|交易状态|订单状态|账单分类|对订单有疑惑|对订单有疑问|联系商家|申请电子凭证|查看往来转账)/.test(s)&&!!(fields||head)||
      /(?:商品说明|商户单号|账单服务|账单管理)/.test(s)&&/(交易时间|付款时间|支付时间)/.test(s)||
      (head&&(fields||headerMerchant(s)))||/(微信支付凭证|付款凭证|支付凭证)/.test(s)&&fields)return "detail";
    if(resultWords.test(s))return "result";
    if(hint==="result"&&/(?:[¥￥]\s*\d|\d+\.\d\d\s*元)/.test(s))return "detail";
    if(fields&&/(已支付|已付款|已收款|已转账|已退款|实付款|实际支付|实付金额|已到账|交易完成|订单已完成)/.test(s))return "detail";
    return "other";
  }
  function productNote(s) {
    var m=/(?:^|[\s|,，])(?:商品说明|商品描述|商品名称|商品信息|商品(?!金额|总额|原价|价格|优惠)|付款说明|转账说明|交易说明|订单说明|备注)\s*:?\s*([^\n|]{1,140})/.exec(s);
    if(!m)return "";
    var value=m[1].split(/(?:支付时间|交易时间|付款时间|交易单号|订单号|付款方式|支付方式|商户单号|商家全称|商户全称|查看详情|当前状态|收款方|订单金额|优惠金额)/)[0].trim();
    return value.replace(/\d{7,}/g,"***").slice(0,110);
  }
  function hash(s) { var h=0; for(var j=0;j<s.length;j++)h=(h*31+s.charCodeAt(j))|0;return (h>>>0).toString(36); }
  function merchantName(s) {
    var m=/(?:收款方商户全称|收款商家名称|商户名称|商家名称|收款方全称|付款方全称|交易对方|对方名称|商家全称|收款商户|收款单位|商户全称|收款方(?!式)|付款方(?!式)|转账方(?!式)|转账人|收款人|付款人|交易对象|商户(?!单号|订单|编号|号)|商家(?!优惠|券|订单|助手|服务)|店铺(?!优惠))\s*[:：]?\s*([^\n|，,;]{1,64})/.exec(s);
    if(!m)m=/(?:已?向|在|给)(?!你|您|我)\s*([^:\n,，;¥￥]{1,40}?)\s*(?:成功)?(?:支付|消费|付款|转账|付了|转了|转出|支出|扫码)/.exec(s);
    if(!m)m=/(?:来自|收到)\s*([^:\n,，;¥￥\d]{1,30}?)(?:的|转账|付款|支付|红包)/.exec(s);
    if(!m)m=/(?:付款给|转账给|转给|支付给|收款来自|付给)(?!你|您|我)\s*([^:\n,，;¥￥\d]{1,35})/.exec(s);
    if(!m)m=/^([^\s|:¥￥]{2,25}(?:店|饭馆|餐厅|超市|咖啡|食堂|有限公司|便利店|商行|茶饮|旗舰店|市场|药房|面馆|小吃))\s*$/m.exec(s);
    if(!m)m=/(?:商品说明|商品名称)\s*[:：]?\s*([^\n|，,;]{1,64})/.exec(s);
    var v=m?m[1].split(/(?:支付金额|付款金额|账单详情|支付方式|交易单号|付款方式|交易时间|支付时间|订单号|实付|付款时间|商品说明|支付成功|收款时间|微信支付|[¥￥]|\s[-+]\d)/)[0].replace(/[。:：\s]+$/,"").trim():"";
    return v.replace(/\d{7,}/g,"***").slice(0,48);
  }
  function timeOf(s,now,manual) {
    var d=new Date(now), date=dateStr(d),time=timeStr(d);
    s=s.replace(/((?:付款|支付|交易|收款)时间)\s*:?\s*(?:星期|周)[一二三四五六日天]\s*(?=20\d\d)/g,"$1 ");
    var preferred=/(?:还款时间|还款日期|交易成功时间|支付成功时间|退款时间|支付时间|付款时间|转账时间|收款时间|到账时间|交易时间|交易日期)\s*[:：]?\s*20\d\d[年./-]/.exec(s);
    if(preferred)s=s.slice(preferred.index);
    var m=/(?:交易时间|支付时间|付款时间|转账时间|交易日期|收款时间|到账时间|创建时间)?\s*[:：]?\s*(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})日?(?:[\sT]*(\d{1,2}):(\d\d))?/.exec(s);
    if(m){
      var tmp=m[1]+"-"+pad(+m[2])+"-"+pad(+m[3]);
      if(validDate(tmp))date=tmp;
      if(m[4]&&+m[4]<24&&+m[5]<60)time=pad(+m[4])+":"+m[5];
    } else if(manual) {
      if(/前天/.test(s))date=plusDays(date,-2); else if(/昨[天晚日]/.test(s))date=plusDays(date,-1);
      if(/早上|上午|早饭|早餐/.test(s))time="08:00";
      if(/中午|午餐|午饭/.test(s))time="12:00";
      if(/晚上|晚餐|晚饭|昨晚/.test(s))time="19:00";
    }
    var clocked=!!(m&&m[4]&&+m[4]<24&&+m[5]<60),partial=false;
    if(!m&&!manual){
      var md=/(?:支付时间|付款时间|交易时间|收款时间|到账时间|转账时间|退款时间|交易日期)\s*:?\s*(\d{1,2})[月/-](\d{1,2})日?(?:\s+(\d{1,2}):(\d\d))?/.exec(s);
      if(md){
        var prefix=d.getFullYear(),suffix="-"+pad(+md[1])+"-"+pad(+md[2]);
        if(prefix+suffix>date)prefix--;
        if(validDate(prefix+suffix)){date=prefix+suffix;partial=true;}
        if(md[3]&&+md[3]<24&&+md[4]<60){time=pad(+md[3])+":"+md[4];clocked=true;}
      }
    }
    if(!m&&!manual){
      var hm=/(?:支付时间|付款时间|交易时间|收款时间|转账时间|到账时间)\s*:?\s*(今天|昨天|前天)?\s*(\d{1,2}):(\d\d)/.exec(s);
      if(hm&&+hm[2]<24&&+hm[3]<60){
        if(hm[1]&&hm[1]!=="今天")date=plusDays(date,hm[1]==="昨天"?-1:-2);
        time=pad(+hm[2])+":"+hm[3];clocked=true;
      }
    }
    return {date:date,time:time,dated:!!m||clocked||partial,clocked:clocked};
  }
  function amountOf(s,manual,receipt) {
    var choices=[],seen={},re,match,i;
    function put(value,weight) {
      var n=cents(value);
      if(!n||n<1||n>999999999999) return;
      if(!own(seen,String(n))) { seen[String(n)]=weight; choices.push(n); }
      else if(weight>seen[String(n)])seen[String(n)]=weight;
    }
    // A labelled amount outranks a currency symbol, an order total or a wallet balance.
    re=/(\d{1,10}(?:\.\d{1,2})?)/g;
    while((match=re.exec(s))!==null) {
      var i0=match.index, end=re.lastIndex, before=s.slice(Math.max(0,i0-36),i0),after=s.slice(end,end+16);
      if(/[\d.]$/.test(before)||/^(?:\d|\.\d)/.test(after)||/^\s*[%年月日:时分秒折件人次个号积分]/.test(after))continue;
      if(/(?:剩余(?:余额)?|总余额|余额|优惠券?|减免|红包抵扣|立减|折扣|原价|累计节省|节省|已省|共省|满减|手续费|运费|配送费|服务费|积分|优惠金额|返现|可用额度|尾号|找零|待还|笔数|订单号|合计优惠|卡号|抵扣|剩余应还|红包优惠|最高|还剩|累计收款|今日收款|本月消费|已售|券后|商品原价|总优惠|商家优惠|折后省|赠送|赠券|可领|即可领|领取|去领|可得|最高省|最多省|可省|可享|额外获得|返还积分|奖励金|赢取|抽取|奖励|免单额度|再减|立享|满减券)[\s¥￥:：()元+\-]*$/.test(before))continue;
      var lead=before.replace(/[\s¥￥:：()元+人民币￥\-]*$/,"");
      var sign=/[+\-]\s*[¥￥]?\s*$/.test(before);
      var currency=/[¥￥]\s*[+-]?\s*$/.test(before)||/^\s*(元|块|人民币|CNY)/i.test(after);
      var labelled=/(?:还款金额|实际还款金额|实还金额|本次还款|实付(?:金额|款|总额)?|实际(?:支付|付款|扣款)(?:金额)?|本次支付|实收(?:金额)?|支付金额|付款金额|收款金额|到账金额|退款金额|扣款金额|转账金额|消费金额|提现金额|入账金额|实际到账|支付款项|实际扣除|已支付金额)$/.test(lead);
      var phrase=/(?:付款|支付|收款|消费|到账|扣款|扣费|退款|转账|支出|收入|花费?|买了|花了|收了|赚了|付了|转了|收到|提现|红包|转入|转出|交易金额|入账|金额|打款|付出|存入|工资)(?:成功|已到账|完成|通知|了|共|为|人民币|共计)?$/.test(lead);
      if(!currency&&!sign&&!labelled&&!phrase&&!manual&&!(match[1].indexOf(".")>=0&&/(^|\n)\s*$/.test(before)&&/^(?:\s*\n|$)/.test(after)))continue;
      if(!currency&&!sign&&!labelled&&!phrase&&manual&&(/[-:/]$/.test(before)||/^[-:/]/.test(after)))continue;
      var rank=/退款金额$/.test(lead)?140:/(?:实付(?:金额|款|总额)?|实际(?:支付|付款|扣款)(?:金额)?|实际扣除|实际到账|实收(?:金额)?)$/.test(lead)?135:labelled?120:phrase?102:currency&&sign?96:/(?:订单金额|总价|商品金额|商品总额|订单总额|合计|小计)$/.test(lead)?48:currency?82:sign&&match[1].indexOf(".")>=0?76:manual?45:30;
      // The suffix "金额" alone previously promoted the gross price above
      // the actual amount printed beside a currency mark.
      if(receipt&&/(?:订单金额|商品金额|商品总额|订单总额|原总价|商品总价|商品小计)$/.test(lead))rank=48;
      if(!currency&&!labelled&&!phrase&&sign&&match[1].indexOf(".")<0)continue;
      if(manual&&!currency&&!phrase&&!labelled&&match[1].length>7)continue;
      put(match[1],rank);
    }
    choices.sort(function(a,b){return seen[b]-seen[a];});
    var first=choices[0];
    return !first?null:{value:first,rank:seen[first],ambiguous:choices.length>1&&seen[choices[1]]===seen[first],
      tied:choices.filter(function(value){return seen[value]===seen[first];}).slice(0,8)};
  }
  function receiptOrder(s) {
    var provider=/(?:微信支付单号|交易单号|交易号|交易订单号|交易流水号)\s*:?\s*([0-9A-Za-z_-]{7,80})/.exec(s);
    var shop=/(?:商家订单号|商户订单号|商户单号|订单编号|订单号|流水号|订单号码)\s*:?\s*([0-9A-Za-z_-]{7,80})/.exec(s);
    var order=provider||shop;
    return {order:order?hash(order[1]):"",orderType:provider?"provider":shop?"shop":"",shopOrder:shop?hash(shop[1]):""};
  }
  function huabeiPaid(s){
    return /花呗/.test(s)&&/还款成功|成功还款|已还款|还款已成功|还款已完成/.test(s)&&
      !/还款失败|还款中|还款处理中|待还款|确认还款|立即还款|未还款|还款已撤销/.test(s);
  }
  function unfinishedRepayment(s){
    return /花呗/.test(s)&&/还款|应还|待还/.test(s)&&!huabeiPaid(s)&&
      /本期应还|本月应还|待还款|还款失败|还款中|还款处理中|确认还款|立即还款|未还款|还款已撤销|剩余应还|最低还款/.test(s);
  }
  function parse(input,app,channel,now,hint) {
    var manual=channel==="voice"||channel==="text";
    var s=normalized(input);
    var readable=channel==="screen"||hint==="manualReceipt";
    if(readable)s=receiptFields(s);
    // Only a classified detail is eligible. A raw result, statement or
    // notification cannot become a payment by having its navigation removed.
    if(channel==="screen"&&hint==="detail")s=focusedReceipt(s);
    if(!manual&&channel!=="notification")s=pageChrome(s);
    if(!s || bad.test(s) || fail.test(s)||!manual&&unfinishedRepayment(s))return null;
    if(channel==="notification"&&/(待确认支付|退款审核|等待退款|正在退款|尚未到账|未到账|未成功|未完成支付|未付款|撤销成功|请尽快处理|收款请求|收款申请|转账待确认|待接收|到账中|交易提醒.{0,8}将于|预计扣费|即将扣费|即将续费|自动续费提醒|扣费预告|将于.{0,22}扣费)/.test(s))return null;
    if(/港元|港币|美元|美金|日元|日币|英镑|欧元|澳门元|新台币|韩元|泰铢|新加坡元|澳元|加元|HK\$|US\$|[€£₩]|(?:^|[^a-z])(?:USD|EUR|GBP|JPY|HKD|TWD|AUD|CAD|SGD|KRW)(?:[^a-z]|$)/i.test(s))return null;
    if(!manual&&/(支付|付款|消费|交易|收款|转账|下单)成功[，,。 ]*(?:后)?(?:即[可有]|有机会|可领取|领取|可抽|可得|享受|就送|可享|有礼)/.test(s)&&!/(?:支付金额|实付金额|付款金额|本次支付)/.test(s))return null;
    if(manual)s=spoken(s);
    if(!manual&&channel!=="notification")s=pageLines(s);
    var page=scene(s,app,hint), screen=channel==="screen";
    if(screen&&page==="other")return null;
    if((channel==="folder"||channel==="image"||channel==="share")&&!singlePage(s))return null;
    var compact=s.replace(/[ \t]/g,"");
    var confirmed=success.test(compact);
    var detail=page==="detail";
    if(channel==="notification"&&app==="wx"&&(!paymentTitle(s)||!confirmed))return null;
    if(channel==="notification"&&!confirmed&&!/实付款|实付金额|实际支付/.test(compact))return null;
    var explicit=hint==="manualReceipt"&&(channel==="image"||channel==="share");
    if(!manual&&!confirmed&&!detail&&!explicit&&!huabeiPaid(s)&&!/(?:实付金额|实际支付|已实付|实付款|已完成.{0,12}实付|实付.{0,12}已完成)/.test(compact))return null;
    var prices=readable?receiptAmounts(s):s;
    var figures=manual?s:payableFigures(prices);
    var amt=amountOf(figures.replace(/红包已被领取/g,"红包已领完"),manual,readable);
    var signed=detail?signedAmount(figures):null;
    if(signed&&cents(signed[2])&&(!amt||amt.rank<=120))amt={value:cents(signed[2]),rank:110,ambiguous:false};
    if(!amt)return null;
    if(explicit&&!confirmed&&!detail&&amt.rank<65&&!/(?:^|\n)\s*\d{1,10}\.\d\d\s*(?:元)?\s*(?:\n|$)/.test(s))return null;
    var repayment=!manual&&huabeiPaid(s);
    if(repayment)detail=true;
    var isTransfer=repayment||/提现|还款成功|成功还款|转入余额宝|转出余额宝|信用卡还款|账户互转|转入零钱通|零钱通转出|还信用卡|余额转出到卡/.test(compact);
    var refund=/(?:退款成功|已退款|退款到账|退款完成|已退回|成功退款|收到退款|退款金额|退回到|退还至)/.test(compact);
    var plus=/(?:^|\n)\s*\+\s*[¥￥]?\s*\d/.test(s);
    var income=refund||plus||/(收款成功|收款到账|到账成功|成功到账|已到账|二维码收款|微信收款|收钱到账|微信支付收款|收到|入账|已存入零钱|已收款|你已收钱|你已收款|转账到账|转账已收款|收款通知|收款金额|转入金额|到账通知|到账金额|收款来自|对方向你|向你转账|转账给你|向你付款|给你转账|转账给您|向您付款|给您转账|向您转账|已转入|转入通知|领取了.{0,18}红包|红包已领取|收款凭证|收入金额)/.test(compact);
    if(manual&&/收入|收到|收了|赚了|发工资|发了工资|工资到账|报销到账|给我转|退了|退款|奖金/.test(compact))income=true;
    var expense=/(付款已完成|支付已完成|支付成功|付款成功|已付款|已支付|成功支付|成功付款|扣款|扣费|消费|交易支出|转出|实付|支出|提现|付款金额|支付金额|付款给|转账给|转给|发出红包|已发红包|你向|您向|你已向|您已向|你支付|您支付|支付完成|已向|已成功向|已转账|付款完成|微信支付凭证|付款凭证|向[^你您]{1,24}付款)/.test(compact)||/(^|\n)\s*-\s*[¥￥]?\d/.test(s);
    var outgoing=/对方已收款|(?:领取|收取)了?(?:你|您|我)的红包|(?:你|您|我)?发出的红包|(?:你|您|我)(?:已)?向.{1,25}转账|转账给(?!你|您|我)/.test(compact);
    var pickup=/(?:领取|收取)了?(?:你|您|我)的红包|红包已被领取/.test(compact);
    if(outgoing&&!refund){income=false;expense=true;}
    if(signed&&!refund){income=signed[1]==="+";expense=!income;}
    var kind=isTransfer?"move":income?"in":"out";
    if(!income&&!isTransfer&&!manual&&/转账成功/.test(compact)&&/(?:收款人|对方已收款|转账给)/.test(compact))expense=true;
    var weak=!income&&!expense&&!manual;
    var title=!manual&&headerMerchant(stripDiscounts(figures));
    var mer=(title&&!/^(?:消费|转账|收支|支出|收入|会员卡?|服务|其他|商品|金额|账户|零钱|商家服务|收款单位|交易对方|商家名称|商户名称|购买商品|商户信息|退款|退款成功)$/.test(title)?title:"")||
        readable&&receiptParty(s,kind)||merchantName(s), when=timeOf(s,now,manual);
    if(readable&&/^(我|本人|自己|我的账户|本人账户)$/.test(mer))mer=receiptParty(s,kind);
    if(!mer&&refund){
      var refundTitle=/(?:^|\n)退款[-:][ \t]*([^\n:¥￥]{2,48})\s*\n\s*\+[¥￥]?\d/.exec(s);
      if(refundTitle)mer=refundTitle[1].trim().replace(/\d{7,}/g,"***");
    }
    if(/^(?:红包|优惠|优惠券|立减|减免|抵扣|折扣|手续费|商户|商家|支付|完成|会员|会员卡|服务|订单|订单详情|微信支付|收款方|已到账|账户|零钱|实付|其他|商品|交易成功|支付成功|付款成功|退款成功|名称|详情|消费|已付款|已支付|当前状态|转账|商品金额)$/.test(mer))mer="";
    if(mer.indexOf("助手")===0||mer.indexOf("通知")===0)mer="";
    var identity=receiptOrder(s);
    var discount=/(?:优惠金额|商家优惠|平台优惠|已优惠|共优惠|优惠合计|合计优惠|优惠|立减|节省|已省|红包抵扣|抵扣)\s*[:：]?\s*-?\s*[￥¥]?\s*(\d+(?:\.\d{1,2})?)/.exec(prices);
    var reason=isTransfer?"请选择转出和转入账户":amt.ambiguous?"存在多个金额":weak?"请核对收支方向":amt.rank<65?"金额缺少明确标识":!confirmed&&!manual?"请核对交易状态":"";
    if(income&&expense&&!refund&&!isTransfer&&/支付成功|已付款|付款成功/.test(compact))reason="同时出现收款和付款";
    if(pickup&&!manual)reason="领取提醒可能已在发出时记账";
    if(refund&&/支付成功|已付款|付款成功|原支付金额|原付款金额/.test(compact))reason="同时出现原支付和退款，请核对金额";
    if(when.dated&&when.date!==dateStr(new Date(now))&&!manual)reason="非当日账单";
    if(!manual&&when.clocked){
      var tx=noon(when.date);tx.setHours(+when.time.substr(0,2),+when.time.substr(3,2),0,0);
      if(Math.abs(now-tx.getTime())>5*60000){if(!reason)reason="交易时间较早，请核对";if(screen)detail=true;}
    }
    if(!manual&&screen&&when.dated&&when.date!==dateStr(new Date(now)))detail=true;
    var note=manual?s.slice(0,180):refund?"退款":isTransfer?"账户划转":productNote(s)||
      (/已发红包|发出.{0,4}红包|红包已|领取.{0,15}红包|微信红包/.test(s)?"红包":/转账成功|转账给|向.{1,18}转账|转账到账|转账已收款/.test(s)?"转账":"");
    if(mer===note||readable&&/^(?:\*{3}[\s-]*)+$/.test(note))note="";
    var saved=kind==="out"&&discount&&amt.rank>=75?cents(discount[1])||0:0;
    if(readable&&kind==="out"&&amt.rank>=75&&discount)saved=combinedDiscount(prices,amt.value,saved);
    var result={type:kind,cents:amt.value,discount:saved,
      merchant:mer,note:note,date:when.date,time:when.time,reason:reason,order:identity.order,orderType:identity.orderType,shopOrder:identity.shopOrder,dated:when.dated,clocked:when.clocked,detail:detail};
    if(screen&&amt.ambiguous){
      result.reason="存在多个金额";
      result.choices=amt.tied.map(function(value){return {cents:value,type:kind,label:"",merchant:""};});
    }
    if(readable&&amt.rank===48&&discount){
      result.reason="订单原价 "+(amt.value/100).toFixed(2)+" 元，请核对优惠后填写实付金额";
      result.detail=true;result.grossOnly=true;
    }
    return result;
  }
  function getBook(db) {return find(db.books,db.auto.book)?db.auto.book:db.current;}
  function draft(db,input,app,channel,now,hint) {
    var p=parse(input,app,channel,now,hint);
    if(!p)return null;
    var manual=channel==="text"||channel==="voice";
    p.book=manual||hint==="manualReceipt"?db.current:getBook(db);
    var context=manual?input:(p.merchant+" "+p.note).trim();
    if(!context)context=normalized(input).split("\n").filter(function(line){
      return !/领券|领取优惠|会员|已省|抵扣|优惠|攒积分|抽奖|有礼|去使用|去领取|奖励|再来一单|立减|广告|红包|余额|已开通|推广|查看|推荐/.test(line);
    }).join(" ").slice(0,180);
    p.category=classify(db,context,p.type,app,+p.time.slice(0,2),p.book);
    if(p.type==="move"&&huabeiPaid(normalized(input))){
      p.merchant="花呗";p.note="花呗还款";
      p.reason=(p.dated?"":"请核对还款日期，")+"请选择转出和转入账户";
      if(db.accounts.filter(function(a){return a.book===p.book;}).length<2){
        p.type="out";p.category="其他";p.excluded=true;p.noBudget=true;
        p.reason=(p.dated?"":"请核对还款日期，")+"还款默认不计收支和预算，可改为账户转账";
      }
    }
    p.account="";p.to="";p.tags=[];p.photos=[];p.excluded=!!p.excluded;p.app=app;p.channel=channel;
    var acc=find(db.accounts,db.auto.account);
    if(acc&&acc.book===p.book)p.account=acc.id;
    var all=db.fixes.concat(db.rules);
    for(var j=0;j<all.length;j++) {
      var r=all[j];
      if(r.type!==p.type||(r.book&&r.book!==p.book)||(r.app&&r.app!==app))continue;
      if(r.category===p.category&&r.account&&r.keyword.toLowerCase().split(/[,，|、]/).some(function(k){return k.trim()&&has(context.toLowerCase(),k.trim());})){
        var target=find(db.accounts,r.account);
        if(target&&target.book===p.book){p.account=target.id;break;}
      }
    }
    var info=byApp(app);
    p.source=info?info[1]:channel==="voice"?"语音":manual?"文字":"截图";
    if(!p.merchant&&!p.note)p.note=p.source+(p.type==="in"?"收款":"付款");
    return p;
  }
  // Corrections for user-selected OCR only. They cannot change a background payment.
  function receiptText(input){
    return normalized(input)
      .replace(/([\u4e00-\u9fff])[ \t]+(?=[\u4e00-\u9fff])/g,"$1")
      .replace(/(^|\n)((?:原)?(?:实付|支付|订单|交易|付款|消费|收款|退款|优惠|到账|扣款))金[额額颜颔](?=[ \t\n:¥￥+\-\d])/g,"$1$2金额")
      .replace(/(^|\n)(?:账户|账戶|帳戶)(?:余额|餘額)(?=[ \t\n:¥￥+\-\d])/g,"$1账户余额")
      .replace(/(20\d\d)\s*([年\/.\-])\s*(\d{1,2})\s*([月\/.\-])\s*(\d{1,2})\s*日?/g,"$1$2$3$4$5 ")
      .replace(/(\d{1,2})[ \t]*:[ \t]*(\d\d)(?:[ \t]*:[ \t]*(\d\d))?/g,function(_,h,m,t){return h+":"+m+(t?":"+t:"");})
      .replace(/(^|\n|[¥￥:])\s*[一﹘‒―]\s*(?=[¥￥]?\s*\d+[.,。]\s*\d)/g,"$1-")
      .replace(/([+\-¥￥])\s*(?=[¥￥]?\s*\d)/g,"$1")
      .replace(/(^|\n)([+\-][¥￥]?)(\d{1,6})[ \t]*元?(?=$|\n(?![ \t]*[.。·,\d]))/g,"$1$2$3.00")
      .replace(/(\d)[ \t]*,[ \t]*(?=\d{3}(?:\D|$))/g,"$1")
      .replace(/(^|\n|[+\-¥￥:]|金额|实付)\s*(\d{1,3}(?:[ \t]+\d{3}){1,3}\.\d\d)(?=\D|$)/g,function(_,prefix,n){return prefix+n.replace(/[ \t]/g,"");})
      .replace(/(\d)[ \t]*[,·。][ \t]*(\d\d)(?=[ \t]*(?:元|$|\n))/g,"$1.$2")
      .replace(/(\d)[ \t]*\.[ \t]*([0-9Oo〇])\s?([0-9Oo〇])(?=\D|$)/g,function(_,a,b,c){return a+"."+(b+c).replace(/[Oo〇]/g,"0");})
      .replace(/(实付金额|交易金额|支付金额|收款金额|付款金额|到账金额|实付|金额)[ \t]*\((?:元|人民币|CNY|人民币元)\)[ \t]*:?/ig,"$1:")
      .replace(/(^|\s)(人民币|RMB|CNY)\s*(?=[+\-]?\d)/gi,"$1¥")
      .replace(/(\d\.\d\d)(?:[ \t]*元)?[ \t]*(?=当前状态|交易状态|交易时间|支付时间|交易单号|订单号|付款方式|支付方式|支付成功|交易成功|付款成功)/g,"$1\n")
      .replace(/(支付宝|微信支付|支付成功|交易成功|付款成功|账单详情|交易详情)(?=[+\-¥￥])/g,"$1\n")
      .replace(/(商家名称|收款商户|商户名称|收款方|交易对方|交易对象|商家全称|商户全称)\s*[:]?\s*([^\n:]{2,40}?)(?=交易时间|支付时间|付款时间|付款方式|支付方式|交易单号|订单号|商品说明|商品名称|商品信息|当前状态|交易状态|实付金额|付款金额|支付金额|交易金额)/g,"$1:$2\n").trim();
  }
  // In a list or a receipt with several competing totals, let the user choose.
  // Never persist this array or infer an amount from dates, IDs, balances or coupons.
  function priceChoices(s){
    var rows=payableFigures(s).split("\n"),result=[],i;
    for(i=0;i<rows.length&&result.length<12;i++){
      var row=rows[i].trim();
      if(!row||/余额|积分|优惠券|立减|红包抵扣|手续费|待支付|验证码|订单号|交易单号|尾号|已省|可用额度|合计支出|本月收入|本月支出/.test(row))continue;
      var m=/(?:^|[^\d.:/])([+\-¥￥]{0,2})\s*(\d{1,10}\.\d\d)\s*(元?)(?=$|[^0-9.:/年月日折%])/g,a;
      while((a=m.exec(row))&&result.length<12){
        var n=cents(a[2]),sign=a[1],label=row.slice(0,m.lastIndex-a[0].length+a[0].indexOf(a[2])).replace(/[\s:¥￥+\-]+$/g,"").trim();
        if(!label&&sign&&i>0){
          var above=rows[i-1].trim();
          if(/^[\u4e00-\u9fffA-Za-z][\u4e00-\u9fffA-Za-z0-9· *()]{1,31}$/.test(above)&&
            !/交易|账单|详情|支付|付款|收款|日期|时间|优惠|积分|状态|余额|微信|金额|订单|成功|单号|尾号|原价|今天|昨天|转账|明细|更多|返回|\d{5,}/.test(above))label=above;
        }
        if(sign&&i>0&&/^(?:商家|商户|平台|店铺|已享|总|本次|支付宝)?(?:优惠|立减|抵扣|减免|折扣|已省)(?:金额|明细|详情|合计)?[:：]?$/.test(rows[i-1].trim()))continue;
        if(!n||(!sign&&!a[3]&&!/实付|付款|支付|转账|收款|入账|退款|金额|消费/.test(label)&&row!==a[2]))continue;
        if(/\d{5,}|\d[\/.-]\d+$/.test(label))continue;
        var merchant=label&&!/金额|付款|交易|成功|收款|支出|实付|收入|消费|转账|退款|支付|订单|红包|合计|商品|单号|余额|原价|优惠|手续费|立减|卡号/.test(label)&&/[\u4e00-\u9fffA-Za-z]/.test(label)?label.slice(0,32):"";
        result.push({cents:n,type:/\+/.test(sign)||/退款|收入|收款/.test(label)?"in":/-/.test(sign)||/支出|付款|实付/.test(label)?"out":"",
          label:label.slice(0,22),merchant:merchant});
      }
    }
    return result;
  }
  // Reviewable single receipts can also expose shortcuts to statistics,
  // orders or merchant support. Never trim password, chat or failed states.
  function orderHeader(s){
    return /账单详情|交易详情|订单详情|付款详情|支付详情|收支详情/.test(s)&&
      /(?:支付|付款|扣款)方式|付款账户|支付渠道/.test(s)&&
      /(?:支付|交易|付款|收款)时间[\s:，,]*(?:20\d\d[年./-]\d{1,2}[月./-]\d{1,2}|(?:今天|昨天)?\s*\d{1,2}:\d{2})/.test(s)&&
      !!signedAmount(pageLines(s));
  }
  // A payment breakdown can include a second signed amount. A label and
  // its value need not be adjacent accessibility nodes. Keep the page intact
  // unless one header, one completed transaction and one time are present.
  // A user-selected receipt may contain a damaged status line. Keep the
  // source text intact. Never use this evidence in background recognition.
  var unclearCompletion=/^(?:交易|支付|付款)(?:成[成戍戌戊]功|[戍戌戊]功)$/m;
  function discountBreakdown(s,selected){
    if(!/优惠|折扣|抵扣|立减|已省|减免/.test(s)||bad.test(s)||fail.test(pageChrome(s))||
       /聊天信息|聊天记录|按住\s*说话|更多功能按钮|切换到语音|群聊信息|表情按钮|切换到键盘|请输入短信|请输入银行卡|忘记密码|重置密码/.test(s))return null;
    var titles=(s.match(/^[ \t]*(?:账单详情|交易详情|交易明细|账单明细|订单详情|付款详情|支付详情|收款详情|收支详情|转账详情|退款详情)[ \t]*$/gm)||[]).length;
    var states=(s.match(/交易成功|已支付|已付款|付款完成|支付成功|付款成功|收款成功|已收款|转账成功|退款成功/g)||[]).length;
    var uncertain=selected&&unclearCompletion.test(s);
    if((titles!==1&&!(selected&&titles===0))||
       (s.match(/(?:支付|交易|付款|收款)时间/g)||[]).length!==1||
       (states!==1&&!(uncertain&&states===0))||
       !/(?:支付|付款|扣款)方式|付款账户|支付渠道/.test(s)||!/20\d\d[年./-]\d{1,2}[月./-]\d{1,2}/.test(s))return null;
    if((!titles||!/交易号|交易单号|订单号|商户单号|订单编号|流水号|转账单号/.test(s))&&
       !(/交易对方|收款方(?!式)|付款方(?!式)|商户名称|商家名称|商户全称|商户信息|收款商户|店铺名称/.test(s)&&
         /商品说明|商品名称|商品信息|商品描述|商品详情|交易说明|服务名称|付款说明/.test(s)))return null;
    var rows=s.split("\n"),signed=[],gross=[],i;
    for(i=0;i<rows.length;i++){
      var price=/^[¥￥]?\s*([+-]?)\s*[¥￥]?\s*(\d{1,10}\.\d{1,2})\s*元?$/.exec(rows[i].trim());
      if(!price)continue;
      var entry={index:i,sign:price[1],value:cents(price[2]),raw:price[2]};
      if(price[1])signed.push(entry);
      else if(!/余额|积分|手续费|运费|可用额度|优惠|立减|减免|抵扣|折扣|已省|退款|退回/.test(rows[i-1]||"")||
              /^(?:支付|付款)方式/.test(rows[i-1]||"")||rows[i-1]==="余额"&&/^(?:支付|付款)方式/.test(rows[i-2]||""))gross.push(entry);
    }
    if(signed.length!==2)return null;
    var main=signed[0],off=signed[1];
    // Do not infer a discount from two prices alone, or from a link to
    // unrelated promotions. Explicit discount labels are handled separately.
    if(main.sign==="-"&&main.value&&off.value&&gross.length===1&&
       main.value+off.value===gross[0].value&&gross[0].index<off.index&&
       /优惠|折扣|抵扣|立减|已省|减免/.test(rows.slice(Math.max(main.index+1,off.index-2),off.index).join("\n"))&&
       !/退款成功|退款金额|已退款|退款到账|退款完成/.test(s)){
      rows[off.index]="优惠金额 -"+off.raw;
      return {text:rows.join("\n"),balanced:true};
    }
    return uncertain?null:{text:s,balanced:false};
  }
  function focusedReceipt(s,selected){
    if(!multiPage.test(s)&&!/(?:发送消息|账单服务|账单管理|对订单有疑|查看往来交易)/.test(s)){
      var standalone=discountBreakdown(s,selected);
      return standalone?standalone.text:s;
    }
    if(bad.test(s)||fail.test(pageChrome(s))||/聊天信息|聊天记录|按住\s*说话|更多功能按钮|切换到语音|群聊信息|表情按钮|切换到键盘|请输入短信|请输入银行卡|忘记密码|重置密码/.test(s))return s;
    if(huabeiPaid(s)&&/账单详情|交易详情|还款详情|还款凭证/.test(s)&&/付款方式|支付方式|还款方式|还款时间/.test(s)){
      s=s.replace(/^[^\n\d]*(?:全部账单|全部交易|我的订单|全部订单|账单列表|交易列表|搜索账单)[^\n\d]*$/gm,"");
    }
    var breakdown=discountBreakdown(s,selected);
    if(!breakdown&&(!detailFields.test(s)||!/(?:当前状态|交易状态|账单详情|交易详情|付款详情|支付成功|付款成功|交易成功|已支付|已付款|已收款|退款成功)/.test(s)&&!orderHeader(s)))return s;
    if(breakdown)s=breakdown.text;
    var rows=pageLines(pageChrome(s));
    if((stripDiscounts(rows).match(/(?:^|\n)[ \t]*[¥￥]?[+-]\s*[¥￥]?\s*\d{1,10}\.\d{1,2}(?=\s|$)/g)||[]).length>1||
       (rows.match(/(?:支付|交易|付款|收款)时间\s*:?\s*20\d\d/g)||[]).length>1)return s;
    // A footer must follow the transaction, not precede it. Some WebViews
    // expose several buttons on one line and some split them across lines.
    var footer=/(?:账单服务|账单管理|对(?:此)?订单有疑[问惑]|查看往来交易|查看往来转账|申请电子凭证|联系商家)/.exec(s);
    var body=s;
    if(footer){
      var before=s.slice(0,footer.index).trim(),after=s.slice(footer.index);
      if(detailFields.test(before)&&(/(?:当前状态|交易状态|支付成功|付款成功|交易成功|已支付|已付款|已收款|退款成功)/.test(before)||orderHeader(before))&&
         !/(?:付款时间|支付时间|收款时间|交易时间|交易单号|商户单号|当前状态|退款金额|退款时间|实付金额|支付金额|付款金额)/.test(after)&&
         !/(?:^|\n)[ \t]*[¥￥]?[+-]\s*[¥￥]?\s*\d+\.\d{1,2}/.test(after))body=before;
    }
    var nav=/(?:全部账单|全部交易|账单列表|交易列表|筛选条件|搜索账单|账单统计|交易记录列表|收支明细列表|月度账单|导出账单|全部订单|我的订单|发送消息)/g;
    var lines=body.split("\n"),kept=[];
    for(var j=0;j<lines.length;j++){
      var row=lines[j].trim();
      if(!row)continue;
      if(!/[0-9¥￥]/.test(row)){
        var withoutNav=row.replace(nav,"");
        if(withoutNav!==row){
          var heading=withoutNav.replace(/[，,、|·\s]|按钮|返回|更多|标题|导航|链接/g,"");
          if(/^(?:账单|交易|订单|付款|支付|转账|退款|收款|收支)(?:详情|明细)$/.test(heading)){
            kept.push(heading);continue;
          }
          var rest=withoutNav.replace(/(?:返回|查看|点击|进入|前往|打开|更多|联系商家|商家服务|支付宝|账单服务|账单管理|导航|首页|按钮|链接|选项|记录|跳转|去|我的|[›»>→·|.,，:、<（）() \t])/g,"");
          if(!rest||!detailFields.test(row)&&!/当前状态|交易状态|支付成功|付款成功|交易成功|账单详情|交易详情/.test(row))continue;
        }
      }
      if(/^(?:本月支出|本月收入)\s*[:¥￥]?\s*\d+(?:\.\d{1,2})?\s*元?$/.test(row)&&kept.length&&detailFields.test(kept.join("\n")))continue;
      kept.push(row);
    }
    var clean=kept.join("\n");
    // An actual statement with multiple rows must never preselect a transaction.
    if(!singlePage(pageLines(pageChrome(clean))))return s;
    return clean;
  }
  function manualReceipt(db,input,channel,now,source){
    if(channel!=="image"&&channel!=="share"||!String(input||"").trim())return null;
    var app=source||receiptApp(input,""),original=receiptFields(receiptText(input)),s=focusedReceipt(original,true);
    // A link to a different payment function is not the current transaction.
    // Remove only standalone navigation links from deliberately selected images.
    if(/支付成功|交易成功|付款成功|支付凭证|当前状态|交易时间|支付时间|付款时间|交易单号/.test(s))
      s=s.replace(/(^|\n)(?:点击)?(?:查看|打开|进入|返回)(?:我的)?(?:付款码|收款码|全部账单|全部交易|账单列表|交易列表|我的订单|全部订单)[ >›〉»]*(?=\n|$)/g,"$1");
    var clean=pageLines(pageChrome(s));
    if(unfinishedRepayment(clean)||bad.test(clean)||fail.test(clean)||/聊天记录|按住\s*说话|群聊信息|表情按钮|切换到键盘|港元|港币|美元|美金|日元|英镑|欧元|新台币|外币|HK\$|US\$|[€£₩]|\b(?:USD|EUR|GBP|JPY|HKD|TWD|AUD|CAD|SGD|KRW)\b/i.test(clean))return null;
    var single=singlePage(clean),p=single?draft(db,s,app,channel,now,"manualReceipt"):null;
    var choices=priceChoices(receiptAmounts(pageChrome(s))),ranked=single?amountOf(payableFigures(receiptAmounts(clean)),false,true):null;
    var multiple=!single||p&&(p.reason==="存在多个金额"||ranked&&ranked.ambiguous&&!signedAmount(clean));
    if(!p||multiple){
      var info=byApp(app),when=timeOf(single?clean:"",now,false),merchant=single?receiptParty(clean)||merchantName(clean):"",note=single?productNote(clean):"";
      var guess=single&&!multiple&&choices.length===1?choices[0]:null;
      var kind=guess&&guess.type||((single&&/已收款|退款成功|退款到账|收款成功|转账到账|已存入零钱|收入金额/.test(clean))?"in":"out");
      if(!merchant&&guess)merchant=guess.merchant;
      if(merchant===note)note="";
      var context=merchant+" "+note;
      p={type:kind,cents:guess?guess.cents:0,discount:0,category:classify(db,context,kind,app,+when.time.slice(0,2),db.current),
        merchant:merchant,note:note,date:when.date,time:when.time,clocked:when.clocked,dated:when.dated,
        account:"",to:"",tags:[],photos:[],excluded:false,book:db.current,app:app,channel:channel,
        source:info?info[1]:channel==="image"?"截图":"分享",
        reason:guess?"请核对金额及收支方向":choices.length?"请从识别结果中选择本笔金额":"未读到明确金额，请补填本笔金额"};
      if(!guess&&choices.length)p.choices=choices;
      if(single){
        var identity=receiptOrder(clean);
        p.order=identity.order;p.orderType=identity.orderType;p.shopOrder=identity.shopOrder;
      }
    }
    if(p.grossOnly){p.cents=0;delete p.grossOnly;}
    // Keep date, merchant and product even when the amount was unreadable.
    if(!p.merchant&&choices.length===1&&choices[0].merchant&&!multiple){
      p.merchant=choices[0].merchant;
      if(p.note===p.source+"付款"||p.note===p.source+"收款")p.note="";
    }
    if(p.cents&&/(?:^|\n)\s*\+/.test(clean)&&p.type==="out")p.reason="金额符号与交易状态不一致，请核对收支方向";
    if(p.cents&&unclearCompletion.test(original))p.reason="截图中的交易状态不清晰，请核对是否已付款";
    p.id=id("i");p.status="pending";p.at=now;p.record="";
    return p;
  }
  function receiptApp(input,fallback){
    var labelAt=Infinity,labelSize=0,app=fallback;
    for(var ix=0;ix<APPS.length;ix++){
      var label=APPS[ix][1], at=input.indexOf(label);
      if(at>=0&&(at<labelAt||at===labelAt&&label.length>labelSize)){
        app=APPS[ix][0];labelAt=at;labelSize=label.length;
      }
    }
    return app;
  }
  function toRecord(p) {
    return {id:id("r"),book:p.book,type:p.type,cents:p.cents,discount:p.discount||0,category:p.category,account:p.account||"",to:p.to||"",
      date:p.date,time:p.time,merchant:p.merchant||"",note:p.note||"",tags:p.tags||[],photos:p.photos||[],excluded:!!p.excluded,noBudget:!!p.noBudget,source:p.source||"手动",order:p.order||"",app:p.app||"",channel:p.channel||"",
      capturedAt:p.at||p.capturedAt||0,eventRef:p.eventRef||"",clocked:!!p.clocked,orderType:p.orderType||"",shopOrder:p.shopOrder||""};
  }
  function merchantKey(s) {
    return (s||"").toLowerCase().replace(/[\s,，.。*()（）-]|有限责任公司|有限公司|股份公司|扫码付款|付款给|转账给/g,"");
  }
  // An empty result leaves this pair independent. Only "possible" needs
  // confirmation; the other matches retain the existing diagnostic codes.
  function receiptEvidence(p,q,now,ms) {
    if(q.book!==p.book||q.type!==p.type)return "";
    if(p.order&&(p.order===q.order||p.order===q.shopOrder)||
       p.shopOrder&&(p.shopOrder===q.order||p.shopOrder===q.shopOrder))return "id";
    if(p.eventRef&&p.eventRef===q.eventRef)return "event";
    var sameApp=p.app&&p.app===q.app;
    if(sameApp&&p.order&&q.order){
      if(!p.orderType||!q.orderType||p.orderType===q.orderType)return "";
      if(p.shopOrder&&q.shopOrder&&p.shopOrder!==q.shopOrder)return "";
    }
    if(!p.cents||p.cents!==q.cents||p.date&&q.date&&p.date!==q.date)return "";
    var merchant=merchantKey(p.merchant),other=merchantKey(q.merchant);
    var sameMerchant=merchant&&other&&(merchant===other||
      Math.min(merchant.length,other.length)>=4&&(has(merchant,other)||has(other,merchant)));
    if(merchant&&other&&!sameMerchant)return "";

    var exact=p.time&&p.time===q.time;
    if(p.clocked&&q.clocked&&p.time&&q.time&&!exact)return "";
    if(p.clocked&&p.detail&&!q.clocked&&p.time&&q.time&&!exact){
      var pmin=+p.time.substr(0,2)*60+ +p.time.substr(3,2), qmin=+q.time.substr(0,2)*60+ +q.time.substr(3,2);
      if(Math.abs(pmin-qmin)>1)return "";
    }
    var at=q.at||q.capturedAt;
    if(sameApp&&p.channel!==q.channel)ms=Math.max(ms,15000);
    if(ms&&at&&Math.abs(now-at)<=ms){
      var sameSource=sameApp&&p.channel&&p.channel===q.channel;
      return sameSource&&sameMerchant&&p.date&&q.date?"similar":"possible";
    }
    // A shared minute alone (including a legacy bill without a capture
    // timestamp) can prompt review, but cannot prove a repeat on its own.
    return exact&&p.date&&p.date===q.date&&(p.clocked||q.clocked||!at)?"possible":"";
  }
  // A recent weak match must not hide a stronger one in either collection.
  var evidenceRank={possible:1,similar:2,event:3,id:4};
  function findReceipt(db,p,now,skip) {
    var ms=Math.max(0,db.auto.dedup*1000), best=null,i,q;
    function consider(row){
      var code=receiptEvidence(p,row,now,ms);
      if(!code)return;
      var priority=!row.status||row.status==="booked"?2:row.status==="pending"?1:0;
      if(!best||evidenceRank[code]>evidenceRank[best.code]||code===best.code&&priority>best.priority)
        best={row:row,code:code,priority:priority};
    }
    for(i=db.inbox.length-1;i>=0;i--){
      q=db.inbox[i];
      if(skip!==q.id&&q.status!=="duplicate")consider(q);
    }
    for(i=db.records.length-1;i>=0;i--)consider(db.records[i]);
    return best;
  }
  function similar(db,p,now,skip) {
    var match=findReceipt(db,p,now,skip);
    return match&&match.row;
  }
  // A detail navigated to from a list may still contain a link back to it.
  // Conversely a one-row feed may contain a merchant and a signed price.
  // Never remove the heading of a feed to make that lone row look payable.
  function otherScreen(text){
    if(/^(?:消息中心|通知中心|服务通知|最近(?:交易|消费|账单|订单)|交易记录|收支记录|收支统计|账单概览|账单分析|消费记录|钱包首页|交易列表|订单列表|我的优惠券|优惠券中心|积分明细|领券中心|搜索结果|全部记录|账单汇总|历史订单|交易查询)(?:[ \t:>›]|$)/m.test(text))return true;
    if(/支付示例|账单示例|交易示例|示例账单|模拟支付|支付教程|(?:支付|付款|消费|交易)成功(?:后即可|有礼|可领|可得|享受)|交易未成功|付款未成功|扣款失败|未到账/.test(text))return true;
    var providers=text.match(/(?:交易单号|交易流水号|支付单号|交易号)\s*:?\s*[a-zA-Z\d_-]{7,80}/g)||[];
    var receipts=text.match(/^(?:账单|交易|订单|付款|收款|支付|转账|还款)详情[ \t]*$/gm)||[];
    return receipts.length>1||providers.length>1&&providers.some(function(id){return id!==providers[0];});
  }
  // Only after the bounded screen read and optional image attempt failed.
  // Preserve independently verified fields of a single, dated transaction.
  // No guessing a price, no folder/notification changes, no empty popup.
  function partialDetail(db,input,app,now){
    var s=receiptFields(normalized(input));
    if(!detailWords.test(s)||!singlePage(s)||bad.test(s)||fail.test(s)||!success.test(s)||
       !receiptOrder(s).order||!timeOf(s,now,false).dated||!receiptParty(s)||
       !/(?:支付|交易|收款|付款|到账|退款)时间/.test(s)||!db.auto.allowIncome||db.auto.minCents>1)return null;
    var p=manualReceipt(db,s,"image",now,app);
    if(!p||p.cents||p.choices||!p.merchant)return null;
    p.channel="screen";p.detail=true;p.book=getBook(db);
    p.reason="未读到实付金额，请补填并核对收支方向";
    return p;
  }
  function ingest(db,input,key,channel,now,preview,event) {
    var info=byApp(key), app=info?info[0]:key;
    if(!preview&&!enabled(db,key,channel))return null;
    function skip(code){if(event&&event.diagnostics)event.skip=code;return null;}
    var active=channel==="screen"&&event&&event.interactive===true&&db.auto.details!==false&&!preview;
    if(channel==="screen"&&event&&event.hint!=="picked"&&event.hint!=="empty"&&otherScreen(normalized(input)))return skip("context");
    if(channel==="folder"||channel==="image"){
      if(!db.auto.ocr||(channel==="folder"&&!db.auto.apps.length))return null;
      app=receiptApp(input,app);
      if(byApp(app)&&!has(db.auto.apps,app))return null;
    }
    // A user-initiated window capture is a draft, never a background entry.
    // Use the same parser and opt-out rules as a hand-selected receipt.
    var detailText=channel==="screen"&&event&&event.hint==="detail"&&app==="ali"?normalized(input):"";
    var breakdown=detailText&&discountBreakdown(detailText);
    var split=breakdown&&!breakdown.balanced&&!singlePage(pageLines(pageChrome(focusedReceipt(detailText))));
    var picked=split||channel==="screen"&&event&&(event.hint==="picked"||event.hint==="empty");
    if(picked){
      if(db.auto.details===false)return null;
      var suggestion=split||event.hint==="picked"?manualReceipt(db,input,"image",now,app):null;
      if(split||suggestion&&suggestion.choices&&discountBreakdown(normalized(input),true)){
        if(!detailText)detailText=normalized(input);
        if(!suggestion||!suggestion.choices||!suggestion.choices.length)return null;
        var tx=timeOf(detailText,now,false),identity=receiptOrder(detailText);
        suggestion.date=tx.date;suggestion.time=tx.time;suggestion.dated=tx.dated;suggestion.clocked=tx.clocked;
        suggestion.order=identity.order;suggestion.orderType=identity.orderType;suggestion.shopOrder=identity.shopOrder;
        suggestion.merchant=headerMerchant(detailText)||merchantName(detailText);
        suggestion.note=productNote(detailText);
        if(suggestion.note===suggestion.merchant)suggestion.note="";
        suggestion.category=classify(db,suggestion.merchant+" "+suggestion.note,suggestion.type,app,+tx.time.slice(0,2),getBook(db));
        suggestion.reason="有多个金额，请点选实际支付金额";
        if(split)suggestion.book=getBook(db);
        if(split&&db.auto.ignored.some(function(x){return x&&has(input,x);}))return null;
        if(split&&suggestion.order){
          var existing=findReceipt(db,suggestion,now);
          if(existing&&existing.code!=="possible"&&(!existing.row.status||existing.row.status==="booked")){
            if(event.feedback)event.known=true;
            return null;
          }
        }
      }
      if(!suggestion){
        var when=new Date(now);
        suggestion={type:"out",cents:0,book:db.current,category:"其他",app:app,source:info?info[1]:"截图",
          merchant:"",note:"",discount:0,tags:[],photos:[],excluded:false,date:dateStr(when),time:timeStr(when),account:"",to:"",
          reason:(event.hint==="empty"&&/^(?:系统未能提供当前窗口图片|图片没有可辨认的账单文字|页面包含多笔交易或不适合自动填写|页面含验证或密码提示，已停止识别|页面含聊天或输入区域，请打开单笔详情|未确认交易已完成，请核对支付状态|检测到列表，请打开单笔账单详情)$/.test(input)?input:"未读到可靠金额")+"，请填写金额并核对日期和收支方向"};
      }
      suggestion.id=id("i");suggestion.at=now;suggestion.review=true;suggestion.detail=true;
      suggestion.channel="screen";suggestion.picked=true;suggestion.record="";suggestion.status="pending";
      return suggestion;
    }
    var partial=channel==="screen"&&event&&event.hint==="partial",hint=event&&event.hint,body=input;
    if(partial&&!active)return skip("context");
    // An image of a WeChat page with no accessible text can only produce an
    // editable proposal. Consent can be revoked while the OCR job is running.
    var windowReview=hint==="wxWindow";
    if(windowReview){
      if(!active||app!=="wx"||db.auto.wxOcr!==true||db.auto.wxBlankOcr!==true)return skip("context");
      body=receiptText(input);
      if(!/(?:当前状态|交易状态|付款方式|支付方式|支付时间|交易时间|账单详情|转账详情|交易单号|微信支付凭证|商品说明|收款时间|转账时间)/.test(body))return skip("context");
      hint="detail";
    }
    if(channel==="screen"&&hint==="breakdown"){
      var sourceText=normalized(input),verified=discountBreakdown(sourceText,true);
      if(!active||!verified||!verified.balanced||unclearCompletion.test(sourceText))return skip("context");
      body=verified.text;hint="detail";
    }
    var p=partial?partialDetail(db,input,app,now):draft(db,body,app,channel,now,hint);
    if(partial&&!p)return skip("context");
    if(!p)return skip("unreadable");
    if(windowReview&&(!p.detail||!(p.cents>0)||p.grossOnly))return skip("context");
    var grossOnly=p.grossOnly;
    if(grossOnly){
      if(!active||db.auto.minCents>1)return skip("context");
      p.cents=0;delete p.grossOnly;
    }
    if(!db.auto.allowIncome&&p.type==="in")return skip("income");
    if(!partial&&!grossOnly&&p.cents<db.auto.minCents)return skip("minimum");
    if(db.auto.ignored.some(function(x){return x&&has(input,x);}))return skip("ignored");
    if(channel==="folder"&&!byApp(app)&&db.auto.apps.length<APPS.length)p.reason="请核对截图的来源应用";
    if(channel==="folder"&&p.detail)p.reason="截图中的账单详情，请核对后再入账";
    p.eventRef=event&&event.ref||"";
    if(active&&p.choices&&p.choices.length>1){
      if(p.choices.some(function(c){return c.cents<db.auto.minCents;}))return skip("minimum");
      p.cents=0;p.discount=0;p.reason="有多个金额，请点选本笔实际金额";
    }else if(p.choices)delete p.choices;
    var match=findReceipt(db,p,now);
    var possible=match&&match.code==="possible";
    var dup=match&&!possible&&match.row;
    if(match&&event&&event.trace===true)event.match=possible?"similar":match.code;
    p.id=id("i"); p.at=now; p.record=""; p.status="pending";
    // A detail is an in-memory, editable proposal. Neither opening nor closing it writes anything.
    var checkPayment=active&&event.hint==="result"&&(!db.auto.direct||p.reason||p.type==="move");
    // Do not turn an otherwise direct payment into a transient review:
    // ambiguous live payments must remain visible in the inbox.
    if(possible)p.reason="疑似重复，请核对后再入账"+(p.reason?"。"+p.reason:"");
    if(channel==="screen"&&(p.detail||checkPayment)) {
      if(db.auto.details===false&&!preview)return null;
      if(possible)p.picked=true;
      else if(dup){
        if(dup.status==="pending")p.pendingId=dup.id;
        else if(dup.status==="ignored"||dup.status==="removed")p.reason="这笔已忽略或删除，请确认是否重新添加";
        else if(active&&hint==="detail"&&p.detail&&p.cents>0&&p.merchant&&p.dated&&p.clocked&&
           match.code==="similar"){
          // A minute and amount match cannot prove these are the same order.
          // Reuse the existing manual double-confirmation path. No new row
          // is written unless the user explicitly chooses a separate bill.
          p.picked=true;
          p.reason="有相近账单，请核实是否为另一笔交易";
        }
        else {if(event&&event.feedback)event.known=true;return null;}
      }
      p.review=true;
      return p;
    }
    if(dup) {
      if(!preview)return skip(dup.status==="pending"?"pending":"duplicate");
      p.status="duplicate";p.reason="疑似重复，请核对后再入账";p.duplicateOf=dup.id;
    } else if(db.auto.direct&&!p.reason&&p.type!=="move"&&channel!=="image"&&channel!=="share"){
      var record=toRecord(p);record.autoId=p.id;db.records.push(record);p.status="booked";p.record=record.id;
    }
    db.inbox.push(p);
    db.updated=now;
    return p;
  }
  function runPlans(db,now) {
    var today=dateStr(new Date(now)), time=timeStr(new Date(now)),count=0, made={};
    if(!db.plans.length)return 0;
    db.records.forEach(function(r){if(r.planId)made[r.planId+"/"+r.date]=true;});
    db.plans.forEach(function(plan) {
      if(!plan.active||!find(db.books,plan.book)||!validDate(plan.next)||!validDate(plan.start))return;
      while(plan.next<=today&&(!plan.end||plan.next<=plan.end)&&count<2000){
        if(plan.next===today&&plan.time>time)break;
        var key=plan.id+"/"+plan.next;
        if(!own(made,key)){
          var r=toRecord(plan);
          r.planId=plan.id;r.date=plan.next;r.source="周期";
          db.records.push(r);made[key]=true;count++;
        }
        var next=nextDate(plan.next,plan.unit,plan.step,plan.start);
        if(next<=plan.next||!validDate(next)){plan.active=false;break;}
        plan.next=next;
      }
      if(plan.end&&plan.next>plan.end)plan.active=false;
    });
    if(count)db.updated=now;
    return count;
  }
  function total(rows) {
    var inc=0,out=0,discount=0;
    rows.forEach(function(r){
      if(r.excluded)return;
      if(r.type==="in")inc+=r.cents;
      if(r.type==="out"){out+=r.cents;discount+=r.discount||0;}
    });
    return {income:inc,expense:out,balance:inc-out,discount:discount};
  }
  function accountBalances(db,book,until) {
    var b={};
    db.accounts.forEach(function(a){if(a.book===book)b[a.id]=a.initial;});
    function add(k,n){ if(k&&own(b,k))b[k]+=n; }
    db.records.forEach(function(r){
      if(r.book!==book)return;
      if(!until||r.date<=until){
        add(r.account,(r.type==="in"?1:-1)*r.cents);
        if(r.type==="move")add(r.to,r.cents);
      }
      if(r.claim&&r.claim.received&&(!until||r.claim.date<=until))add(r.claim.account,r.claim.received);
    });
    db.debts.forEach(function(d) {
      if(d.book!==book||until&&d.date>until)return;
      var sign=d.kind==="lend"?-1:1;
      add(d.account,d.cents*sign);
      d.payments.forEach(function(pm){if(!until||pm.date<=until)add(pm.account,-sign*pm.cents);});
    });
    return b;
  }
  function positions(db,book,until) {
    var b=accountBalances(db,book,until),assets=0,liabilities=0,lend=0,borrow=0,cost=0,value=0,items=0,received=0,claimable=0;
    function add(n){if(n>0)assets+=n;else liabilities-=n;}
    Object.keys(b).forEach(function(k){add(b[k]);});
    db.debts.forEach(function(d){
      if(d.book!==book||until&&d.date>until)return;
      var rest=d.cents;
      d.payments.forEach(function(pm){if(!until||pm.date<=until)rest-=pm.cents;});
      if(d.kind==="lend"){lend+=rest;add(rest);}else{borrow+=rest;add(-rest);}
    });
    db.holdings.forEach(function(h){
      if(h.book!==book||until&&h.date>until)return;
      var n=h.value;
      if(until&&h.values&&h.values.length){n=h.cost;h.values.forEach(function(v){if(v.date<=until)n=v.cents;});}
      if(h.kind==="invest"){cost+=h.cost;value+=n;}else items+=n;
      add(n);
    });
    db.records.forEach(function(r){
      if(r.book!==book||!r.claim||until&&r.date>until)return;
      var paid=(!until||r.claim.date<=until)?r.claim.received:0;
      claimable+=r.cents-paid; received+=paid;
    });
    return {balances:b,assets:assets,liabilities:liabilities,net:assets-liabilities,lend:lend,borrow:borrow,cost:cost,value:value,profit:value-cost,items:items,received:received,claimable:claimable};
  }
  function processJSON(state,event) {
    var db=JSON.parse(state), e=JSON.parse(event), p=null,n=0;
    delete e.match;
    upgrade(db);
    if(e.channel==="plan") n=runPlans(db,e.now);
    else p=ingest(db,e.text,e.app,e.channel,e.now,false,e);
    var packet=e.known?{known:true}:e.skip?{skip:e.skip}:p&&p.review?{review:p}:
      p||n?{state:db,candidate:p,count:n}:null;
    if(packet&&e.trace===true&&e.match)packet.match=e.match;
    return packet?JSON.stringify(packet):"";
  }
  return {apps:APPS,upgrade:upgrade,similar:similar,scene:scene,orderRef:hash,id:id,initial:initial,copy:copy,find:find,byApp:byApp,date:dateStr,time:timeStr,validDate:validDate,noon:noon,plusDays:plusDays,nextDate:nextDate,
    cents:cents,parse:parse,classify:classify,draft:draft,manualReceipt:manualReceipt,toRecord:toRecord,ingest:ingest,runPlans:runPlans,total:total,positions:positions,accountBalances:accountBalances,processJSON:processJSON};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=LedgerCore;
