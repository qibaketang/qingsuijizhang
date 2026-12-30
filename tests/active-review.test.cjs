const {test}=require('node:test')
const assert=require('node:assert/strict')
const C=require('../core/ledger.js')
const now=new Date(2026,11,28,10,0,0).getTime()
const make=()=>{const d=C.initial();Object.assign(d.auto,{enabled:true,access:true,allowIncome:false,minCents:900000,ignored:['水费']});return d}
const run=(d,text,app='wx',hint='picked')=>JSON.parse(C.processJSON(JSON.stringify(d),JSON.stringify({text,app,hint,channel:'screen',now}))||'null')
test('selected details never write automatically, even with automatic booking enabled',()=>{
 const cases=[
 ['wx','微信支付\n清泉水费\n−29.80\n当前状态 支付成功\n商品 水费\n查看全部账单',2980,'out'],
 ['wx','转账详情\n+36.80\n当前状态 已收款\n转账时间 12月27日 10:10',3680,'in'],
 ['wx','微信红包\n红包详情\n+6.66\n已存入零钱',666,'in'],
 ['wx','微信支付凭证\n支付金额：￥9.90\n支付方式：零钱',990,'out'],
 ['wx','账单详情\n-28.00\n付款码支付\n当前状态 支付成功',2800,'out'],
 ['ali','退款详情\n退款成功\n退款金额 26.58元\n原支付金额 65.00元',2658,'in'],
 ['ali','交易详情\n商铺甲\n-1,585.69\n交易成功\n查看全部交易',158569,'out'],
 ['ali','支付成功\n订单金额 ￥68.80\n实付金额 ￥39.90',3990,'out'],
 ['ali','支付成功\n￥88.50\n交易单号 abc1234567',8850,'out']]
 for(const [app,text,cents,type] of cases){
   const d=make(),r=run(d,text,app)
   assert.ok(r.review?.picked&&r.review?.review,text);assert.equal(r.review.cents,cents,text)
   assert.equal(r.review.type,type,text);assert.equal(r.state,undefined)
   assert.equal(d.records.length+d.inbox.length,0)
 }
})
test('failed capture and multiple transactions yield only an empty editable draft',()=>{
 for(const text of ['-','没有可用文字','全部账单\n-20.10\n-30.10','请输入支付密码\n￥10.55','支付失败\n￥22.90','等待支付\n￥11.30']){
  const d=make(),r=run(d,text)
  assert.equal(r.review.cents,0,text);assert.equal(r.review.note,'')
  assert.equal(r.review.merchant,'');assert.ok(!r.state)
 }
 const d=make()
 assert.equal(run(d,'￥11.90','wx','empty').review.cents,0)
 d.auto.details=false
 assert.equal(run(d,'支付成功 ￥28.00'),null)
 d.auto.details=true;d.auto.apps=['ali']
 assert.equal(run(d,'支付成功 ￥28.00'),null)
})
test('passive filtering and warning outcomes stay independent of user confirmation',()=>{
 const d=make()
 for(const [text,expected] of [['付款成功 ￥23.90','minimum'],['收款成功 ￥8000','income'],['支付成功 ￥9999\n商户名称 水费','ignored'],['待支付 ￥52','unreadable']]){
   const e={text,channel:'screen',app:'wx',hint:'result',now,diagnostics:true}
   const r=JSON.parse(C.processJSON(JSON.stringify(d),JSON.stringify(e)))
   assert.deepEqual(r,{skip:expected})
 }
})

test('OCR spacing and punctuation keep cents, merchant and actual time in the draft',()=>{
 const d=make()
 for(const price of ['−29.80','一29.80','- 29,80','－ 29 . 8 O','¥29 · 80','-\n29\n.80','− 2 9 . 8 0','-29.8O']){
  const input='微信支付\n账单详情\n清泉自来水有限公司\n'+price+'\n当前状态 支付成功\n商品说明 水费缴纳\n支付时间 2026年11月12日 09:36:18\n查看全部账单'
  const p=C.manualReceipt(d,input,'image',now)
  assert.equal(p?.cents,2980,price);assert.equal(p.merchant,'清泉自来水有限公司',price)
  assert.equal(p.note,'水费缴纳',price);assert.equal(p.date,'2026-11-12',price);assert.equal(p.time,'09:36',price)
  assert.equal(p.category,'居家生活-水费')
  assert.equal(p.book,d.current)
 }
 assert.equal(d.records.length+d.inbox.length,0)
})
test('a split thousands separator is not interpreted as one yuan',()=>{
 const d=make()
 for(const price of ['-1,585.69','- 1, 585. 69','−1，585．69','- 1 585.69']){
   const p=C.manualReceipt(d,'支付宝\n交易成功\n青禾服装店\n'+price+'\n优惠金额 24.16元\n订单金额 1609.85元','image',now)
   assert.equal(p?.cents,158569,price)
   assert.equal(p.discount,2416,price)
 }
})
test('missing total keeps independently readable receipt fields and never picks balance or order digits',()=>{
 const text='支付宝\n交易详情\n交易对方 街角超市\n商品说明 日用品\n交易时间 2026年11月18日 19:25\n交易单号 12345678901\n余额 520.67元'
 const p=C.manualReceipt(make(),text,'image',now)
 assert.equal(p.cents,0);assert.equal(p.merchant,'街角超市');assert.equal(p.note,'日用品')
 assert.equal(p.date,'2026-11-18');assert.equal(p.time,'19:25');assert.equal(p.source,'支付宝')
 assert.equal(p.choices,undefined);assert(!JSON.stringify(p).includes('12345678901'))
})
test('a multi-transaction screenshot offers selection without a guessed total',()=>{
 const d=make()
 const p=C.manualReceipt(d,'全部账单\n小满食堂 -12.50\n月光超市 -32.60\n转账收入 +20.60','image',now)
 assert.equal(p.cents,0)
 assert.deepEqual(p.choices.map(i=>[i.cents,i.type,i.merchant]),[[1250,'out','小满食堂'],[3260,'out','月光超市'],[2060,'in','']])
 assert.equal(C.ingest(d,'全部账单\n小满食堂 -12.50\n月光超市 -32.60','wx','screen',now),null)
})
