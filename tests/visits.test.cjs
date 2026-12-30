const {test}=require('node:test')
const A=require('node:assert/strict')
const C=require('../core/ledger.js')
const now=new Date(2026,11,28,9,55,8).getTime()
const fresh=()=>{const d=C.initial();Object.assign(d.auto,{enabled:true,access:true,watch:true});return d}
const visit=(s,text,app='wx',n=0,hint='')=>C.ingest(s,text,app,'screen',now+n,false,{hint})
const notify=(s,text,app='wx',n=0)=>C.ingest(s,text,app,'notification',now+n)
const water='微信支付\n清泉自来水有限公司\n−29.80\n当前状态\n支付成功\n商品\n自来水水费缴纳，1234567890，清泉水务\n支付时间\n2026年12月28日 09:48:01\n支付方式\n零钱\n交易单号\nTEST1234567890123'
test('no title and no currency symbol on a WeChat detail still prefill a private draft',()=>{
 for(const text of ['清泉自来水有限公司\n−29.80','微信支付\n清泉自来水有限公司\n-\n29\n.80','清泉自来水有限公司\n－　２９．８０',water]) {
   const s=fresh(),before=JSON.stringify(s)
   const p=visit(s,text)
   A.equal(p?.review,true,text)
   A.equal(p.merchant,'清泉自来水有限公司')
   A.equal(p.cents,2980)
   A.equal(p.category,'居家生活-水费')
   A.equal(p.type,'out')
   A.equal(JSON.stringify(s),before)
 }
 const p=visit(fresh(),water)
 A.equal(p.time,'09:48')
 A.match(p.note,/水费/)
 A.doesNotMatch(JSON.stringify(p),/1234567890/)
})
test('current and older bill details always require confirmation and never add inbox noise',()=>{
 for(const a of ['ali','wx','jd','union','mt']) {
   const s=fresh()
   for(const t of ['账单详情\n支付成功\n商户名称：小满餐厅\n支付金额￥55.00\n交易时间 2026-12-28 09:55','交易详情\n小满餐厅\n-55.00\n支付时间 2026-12-26 20:46\n当前状态 交易成功','当前状态\n支付成功\n小满餐厅\n-55.00\n支付时间\n12月26日\n支付方式\n余额']){
    for(let i=0;i<8;i++){const p=visit(s,t+'\n优惠倒计时 '+i,a,i*70000);A.equal(p?.review,true,t);A.equal(p.cents,5500)}
   }
   A.equal(s.records.length,0);A.equal(s.inbox.length,0)
   s.auto.details=false
   A.equal(visit(s,water,a),null)
 }
})
test('processJSON returns no replacement state when preparing a detail',()=>{
 const s=fresh()
 const p=JSON.parse(C.processJSON(JSON.stringify(s),JSON.stringify({app:'wx',channel:'screen',text:water,now})))
 A.deepEqual(Object.keys(p),['review'])
 A.equal(p.review.cents,2980)
})
test('lists, ordinary chats, ads and checkout buttons never produce an automatic receipt',()=>{
 for(const text of ['账单列表\n清泉商店\n-29.80','全部账单\n账单详情\n清泉商店\n-29.80','小满小吃店\n-55.00\n花店\n-29.80','按住 说话\n小满商店\n-29.80\n支付成功','支付成功后即可领取 99 元','确认付款\n￥29.80','请支付 33 元','红包\n-1.00','订单已完成\n¥20.00','输入支付密码\n支付成功\n￥2.50'])A.equal(visit(fresh(),text),null,text)
})
test('all WeChat service wrappers parse but a contact quoting a payment does not',()=>{
 for(const base of ['微信支付','微信\n[1条] 微信支付:','微信\n微信支付凭证','微信(3)\n微信支付','[2条]微信支付:','微信支付商家助手','微信支付通知','微信\n微信支付:']){
   const p=notify(fresh(),base+'\n你向清泉餐厅付款 29.80元')
   A.equal(p?.status,'booked',base)
   A.equal(p.type,'out');A.equal(p.cents,2980);A.equal(p.merchant,'清泉餐厅')
 }
 for(const t of ['微信\n你收到了一条消息','同事\n微信支付: 支付成功 9元','微信群聊\n你向清泉餐厅付款 29.80元','微信\n朋友: 支付成功 ￥29.80','微信支付\n支付凭证','微信支付\n待付款 29.80元','微信\n微信支付: 已为你关闭免密支付'])A.equal(notify(fresh(),t),null,t)
 A.equal(notify(fresh(),'微信收款助手\n微信支付收款 7.20元')?.type,'in')
 A.equal(notify(fresh(),'微信支付\n扣费成功 8.20元')?.type,'out')
})
test('one transaction, two channels and 50 ad refreshes only book once even after restarting and clearing logs',()=>{
 let s=fresh()
 const a=notify(s,'微信支付\n你向清泉自来水有限公司付款29.80元\n交易单号 TEST1234567890123')
 A.equal(a.status,'booked')
 for(let i=0;i<50;i++) {
   const t='支付成功\n¥29.80\n交易单号 TEST1234567890123\n领取优惠券 '+i+' 元'
   A.equal(visit(s,t,'wx',i*61000),null)
   A.equal(visit(s,water,'wx',i*61000),null)
   if(i===15)s=JSON.parse(JSON.stringify(s))
   if(i===30){A.equal(s.inbox.length,1);s.inbox=[]}
 }
 A.equal(s.records.length,1);A.equal(s.inbox.length,0)
})
test('two real orders with the same value and merchant are independent, pending reuse has no extra row',()=>{
 const s=fresh()
 s.auto.direct=false
 const txt='付款成功\n收款方 青禾小铺\n实付金额 18.50元\n订单号 ORDER20261228'
 const first=visit(s,txt+'01')
 A.equal(first.status,'pending')
 const p=visit(s,'账单详情\n'+txt+'01')
 A.equal(p.pendingId,first.id);A.equal(s.inbox.length,1)
 A.equal(visit(s,txt+'02').status,'pending');A.equal(s.inbox.length,2)
})
test('coupon words cannot replace a transaction merchant or classify it as membership or red packet',()=>{
 const p=visit(fresh(),'账单详情\nid**店\n-1,585.69\n交易成功\n商品说明 服装外套\n订单金额 1,609.85元\n红包抵扣 24.16元\n会员权益\n领取红包','ali')
 A.equal(p?.merchant,'id**店');A.equal(p.category,'购物消费-服饰鞋包')
 A.equal(p.cents,158569);A.equal(p.discount,2416)
})
test('updating a version-one ledger only adds missing options and never removes bookings',()=>{
 const s=fresh()
 delete s.receiptVersion;delete s.auto.details;delete s.auto.wxOcr
 s.categories=s.categories.filter(c=>c.name!=='居家生活-水费')
 s.records.push({id:'r',note:'用户原有账单'});s.inbox.push({id:'d',status:'duplicate'})
 A.equal(C.upgrade(s),true)
 A.equal(s.categories.filter(c=>c.name==='居家生活-水费').length,1)
 A.equal(C.upgrade(s),false);A.equal(s.records.length,1);A.equal(s.inbox.length,1)
 A.equal(s.auto.details,true);A.equal(s.auto.wxOcr,false)
})
