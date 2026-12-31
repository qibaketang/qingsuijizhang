const {test}=require('node:test')
const assert=require('node:assert/strict')
const C=require('../core/ledger.js')
const now=new Date(2026,11,28,10,0,15).getTime()
function fresh(){const s=C.initial();s.auto.enabled=s.auto.access=true;return s}
const pay=(s,text,ch='screen',delay=0,app='wx')=>C.ingest(s,text,app,ch,now+delay)
test('single-line accessibility descriptions, punctuation and split decimal amounts',()=>{
 const lines=['微信支付 清泉自来水有限公司 −29.80 当前状态 支付成功 商品 水费缴纳 支付时间 2026年12月27日 08:26:12 付款方式 零钱 交易单号 WXPAY0000255','关闭, 更多, 清泉自来水有限公司, −29.80, 当前状态, 支付成功, 交易单号, WXPAY0000255','清泉自来水有限公司 -29.80','清泉自来水有限公司\n−\n¥\n29\n.\n80']
 for(const text of lines) {
  const p=pay(fresh(),text)
  assert.equal(p?.merchant,'清泉自来水有限公司',text)
  assert.equal(p?.review,true)
  assert.equal(p.cents,2980)
  assert.equal(p.category,'居家生活-水费')
 }
})
test('a discount is neither a signed receipt nor a better amount than money actually paid',()=>{
 const s=fresh()
 const a=pay(s,'支付成功\n消费金额：1,609.85\n实付金额 1,585.69\n优惠 24.16')
 assert.equal(a.cents,158569);assert.equal(a.discount,2416);assert.equal(a.status,'booked')
 const b=pay(s,'支付成功\n¥31.00\n立减\n-1.00')
 assert.equal(b.status,'booked');assert.equal(b.merchant,'')
 assert.equal(b.cents,3100);assert.equal(b.discount,100)
 const c=pay(s,'账单详情\n服饰店\n-1585.69\n红包抵扣\n-24.16\n消费金额 1609.85\n当前状态 交易成功\n交易时间 12月26日 09:12')
 assert.equal(c.review,true);assert.equal(c.cents,158569);assert.equal(c.date,'2026-12-26')
})
test('a merchant order matched with its transaction number is not double counted',()=>{
 const s=fresh()
 const first=pay(s,'支付成功\n¥26.80\n交易单号 WXPAY000000221\n商户单号 SHOP012223344')
 assert.equal(first.status,'booked')
 assert.equal(pay(s,'微信支付\n支付金额 26.80元\n商家订单号 SHOP012223344\n支付成功','notification',900000),null)
 assert.equal(s.inbox.length,1)
 assert.equal(JSON.stringify(s).includes('SHOP012223344'),false)
 assert.equal(pay(s,'支付成功\n¥26.80\n交易单号 WXPAY000000222\n商户单号 SHOP012223345').status,'booked')
 assert.equal(s.records.length,2)
})
test('cross-channel safety guard does not depend on a configurable time preference',()=>{
 const s=fresh();s.auto.dedup=0
 const first=pay(s,'微信支付\n你向小满书店付款20.00元','notification')
 assert.equal(first.status,'booked')
 const next=pay(s,'支付成功\n20.00元','screen',4000)
 assert.equal(next.status,'pending')
 assert.match(next.reason,/疑似重复/)
 assert.equal(s.records.length,1);assert.deepEqual(s.inbox,[first,next])
})
test('a known-detail acknowledgement is transient and optional',()=>{
 const s=fresh()
 pay(s,'付款成功\n¥16.10\n交易单号 DOC2011223399')
 const event={app:'wx',channel:'screen',text:'账单详情\n新星书店\n-16.10\n支付成功\n交易单号 DOC2011223399',now:now+500000}
 const state=JSON.stringify(s)
 assert.equal(C.processJSON(state,JSON.stringify(event)),'')
 assert.deepEqual(JSON.parse(C.processJSON(state,JSON.stringify({...event,feedback:true}))),{known:true})
 assert.equal(state,JSON.stringify(s))
})
test('payment requests, advance notifications and held funds never post',()=>{
 for(const line of ['微信支付\n扣费通知：将于明天扣费会员服务 55 元','微信支付\n自动续费提醒 交易提醒 ￥35.20','微信支付\n微信收款 5.29 元，尚未到账','微信支付\n支付成功 29.00元，请尽快处理','微信支付\n收款申请 已支付 22.90元'])assert.equal(pay(fresh(),line,'notification'),null,line)
})
test('fresh payment detected even if another detail has no title',()=>{
 const p=pay(fresh(),'微信支付\n成功向小星面馆付款28.88元\n付款方式 零钱')
 assert.equal(p.status,'booked');assert.equal(p.merchant,'小星面馆')
})
