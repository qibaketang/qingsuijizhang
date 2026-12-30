const {test}=require('node:test')
const assert=require('node:assert/strict')
const C=require('../core/ledger.js')
const now=new Date(2026,11,28,10,0,0).getTime()
const image=text=>C.manualReceipt(C.initial(),text,'image',now)
const detail=text=>C.draft(C.initial(),text,'ali','screen',now,'detail')

test('coupon with a matching order total cannot become a second merchant or a second transaction',()=>{
  for(const coupon of ['红包 -24.16','红包\n-24.16元','红包: -¥24.16','红包 − 24.16']){
    const text='支付宝\n账单详情\n青禾服装店\n−1,585.69\n交易成功\n付款时间 2026-12-28 09:01:00\n订单金额 1,609.85元\n'+coupon+'\n支付方式 花呗'
    for(const p of [image(text),detail(text)]){
      assert.equal(p?.cents,158569,coupon)
      assert.equal(p.discount,2416)
      assert.equal(p.merchant,'青禾服装店')
      assert.equal(p.time,'09:01')
      assert.equal(p.type,'out')
      assert.equal(p.choices,undefined)
    }
  }
  const list='全部账单\n青禾服装店 -15.00\n红包 -2.00\n订单金额 17.00元'
  assert.equal(detail(list),null)
  assert.equal(image(list).cents,0)
  assert.equal(image('账单详情\n红包\n-2.00\n已发出红包').cents,200)
  const unrelated='账单详情\n小店\n-15.00\n订单金额 17.00元\n红包 -8.00'
  assert.equal(detail(unrelated),null)
  assert.equal(image(unrelated).cents,0)
})
test('damaged headings in an OCR receipt preserve the order arithmetic without implying payment success',()=>{
  const text='支付宝\n账单详惰\n蓝天商店\n-1,585.69\n交易戍功\n订单金额 1,609.85元\n红包 -24.16元\n交易时间 2026-11-10 08:22:11'
  const r=image(text)
  assert.equal(r.cents,158569)
  assert.equal(r.discount,2416)
  assert.equal(r.merchant,'蓝天商店')
  assert.equal(r.time,'08:22')
  assert.equal(r.date,'2026-11-10')
  assert.equal(image('支付宝\n退款译情\n充电服务站\n+26.58\n退款成功\n原支付金颜 30.00元\n退款时间 2026-11-10 20:55:11').cents,2658)
  assert.equal(image('支付宝\n退款译情\n退款成功\n原支付金颜 30.00元').cents,0)
  assert.equal(image('微信支付\n账单详情\n交易对方 街角超市\n商品说明 日用品\n账戶余额\n520.67\n交易时间 2026-11-18 19:25').cents,0)
  const db=C.initial()
  Object.assign(db.auto,{enabled:true,access:true})
  C.ingest(db,text,'ali','screen',now)
  assert.equal(db.records.length,0)
  assert.equal(db.inbox.length,0)
})
test('refund receipt uses the credited amount, never the original purchase amount',()=>{
  for (const original of ['原支付金额 30.00元','原付款金额\n¥30.00','原交易金额：30.00元','原订单金额 30.00元','原实付 30.00元']) {
    const text='支付宝\n退款详情\n充电服务站\n+26.58\n退款成功\n退款时间 2026-12-26 20:55\n'+original
    for (const p of [image(text),detail(text)]){
      assert.equal(p?.cents,2658,original)
      assert.equal(p.type,'in')
      assert.equal(p.merchant,'充电服务站')
      assert.equal(p.date,'2026-12-26')
    }
    const missing='退款详情\n退款成功\n'+original+'\n退款时间 2026-12-26 20:55'
    assert.equal(image(missing)?.cents,0,original)
    assert.equal(image(missing)?.choices,undefined)
    assert.equal(detail(missing),null)
  }
  assert.equal(image('退款详情\n退款成功\n退款金额 4.28元\n原支付金额 30元').cents,428)
  const header=image('账单详情\n退款-充电支付\n+26.58\n退款成功\n原支付金额 30元')
  assert.equal(header.cents,2658)
  assert.equal(header.merchant,'充电支付')
})
test('standalone signed whole yuan in a selected screenshot retain the direction',()=>{
  const out=image('账单详情\n清泉商行\n−30\n当前状态 支付成功')
  const income=image('收款凭证\n+120\n交易完成')
  assert.equal(out.cents,3000)
  assert.equal(out.type,'out')
  assert.equal(income.cents,12000)
  assert.equal(income.type,'in')
  assert.equal(image('退款详情\n退款成功\n原支付金额 30元').cents,0)
  assert.equal(image('账单详情\n优惠\n-30\n付款时间 20:30').cents,0)
})
test('a bare number following a balance or a discount label is not a manual fallback',()=>{
  for (const label of ['余额','可用额度','账户余额','优惠金额','退款前金额','原价','钱包余额','订单号','银行卡尾号','已省','积分','手续费','交易单号']) {
    const p=image('支付宝\n账单详情\n交易对方 街角超市\n交易时间 2026-11-18 19:25\n'+label+'\n520.67')
    assert.equal(p?.cents,0,label)
    assert.equal(p?.merchant,'街角超市',label)
    assert.equal(p?.time,'19:25')
    assert.equal(p?.choices,undefined)
  }
  const list=image('全部账单\n账户余额\n520.67\n小满食堂\n−12.50\n月光超市\n-32.60\n可用额度\n¥300.00')
  assert.equal(list.cents,0)
  assert.deepEqual(list.choices.map(c=>[c.merchant,c.cents]),[['小满食堂',1250],['月光超市',3260]])
})
test('named counterpart outranks a product or generic header, even when fields are on separate lines',()=>{
  const a=image('微信支付\n账单详情\n商品说明 冰水\n收款方 林记食堂\n付款金额\n25.50')
  assert.equal(a.merchant,'林记食堂')
  assert.equal(a.note,'冰水')
  const b=image('支付宝\n账单详情\n消费\n− 29,80\n商家名称 测试便民商店\n支付时间 2026-12-21 08:37:33\n付款方式 余额宝')
  assert.equal(b.merchant,'测试便民商店')
  assert.equal(b.cents,2980)
  const r=image('转账详情\n+88.00\n已收款\n转账时间 2026-11-12 11:32\n转账方 甲某')
  assert.equal(r.merchant,'甲某')
  assert.equal(r.type,'in')
})
test('even missing-amount drafts retain the opaque order identity but lists never borrow one',()=>{
  const id='DEMOWX123456789'
  const a=image('微信支付\n账单详情\n交易对方 松林店\n交易单号 '+id)
  const b=image('微信支付\n账单详情\n交易对方 松林店\n实付 12.50元\n交易单号 '+id)
  assert.equal(a.cents,0)
  assert.ok(a.order)
  assert.equal(a.order,b.order)
  assert.ok(!JSON.stringify(a).includes(id))
  const list=image('全部账单\n小吃店 -11.50\n交易单号 '+id+'\n超市 -5.00')
  assert.ok(!list.order)
})
