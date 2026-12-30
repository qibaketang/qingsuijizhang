const {test}=require('node:test')
const assert=require('node:assert/strict')
const C=require('../core/ledger.js')
const when=new Date(2026,11,29,10,12).getTime()
const receipt='小河便利店\n−36.70\n当前状态 支付成功\n商品说明 日用品\n支付时间 2026年12月20日 14:39:50\n付款方式 零钱\n交易单号 100888777666'
const order='全部账单，按钮\n交易详情\n林间文具店\n−1,263.78\n已完成\n付款时间\n2026-12-16 19:45:26\n支付方式\n余额\n已优惠 8.12元\n查看物流\n退款/售后\n全部账单'
test('fulfilment headers keep the signed amount and never treat after-sales as a refund',()=>{
  for(const title of ['交易详情','账单详情','订单详情','支付详情','收支详情']){
    for (const status of ['已完成','交易完成','待收货','已签收','已发货','订单完成','已送达']){
      const text=order.replace('交易详情',title).replace('已完成',status)
      for (const r of [read(text,'ali','detail'),read(text,'ali','picked'),C.manualReceipt(C.initial(),text,'image',when)]){
        assert.equal(r?.cents,126378,title+status)
        assert.equal(r.merchant,'林间文具店')
        assert.equal(r.type,'out')
        assert.equal(r.date,'2026-12-16')
        assert.equal(r.time,'19:45')
        assert.equal(r.discount,812)
      }
    }
  }
})
test('unsettled, password and multi-order views cannot trigger a review',()=>{
  for(const state of ['待付款','待确认支付','去付款','确认支付','订单已取消','未完成支付','退款中','退款处理中','订单已关闭','输入支付密码','聊天记录','支付失败','订单完成\n第二家商店\n-22.81','已发货\n交易时间\n2026-12-16 19:46']){
    assert.equal(read(order.replace('已完成',state),'ali','detail'),undefined,state)
  }
})
function read(text,app='wx',hint='picked'){
  const db=C.initial()
  Object.assign(db.auto,{enabled:true,access:true,direct:true})
  const result=JSON.parse(C.processJSON(JSON.stringify(db),JSON.stringify({channel:'screen',app,text,hint,now:when}))||'null')
  assert.equal(result?.state,undefined,'No automatic write from a historical page')
  return result?.review
}
test('a deliberately selected single transaction keeps its fields when shortcuts contain list labels',()=>{
  for(const extra of ['全部账单','查看 全部交易','我的订单 >','账单统计','账单服务\n全部账单\n本月支出 200.36','账单管理 搜索账单','联系商家 发送消息','账单列表','交易记录列表','账单服务\n发送消息\n交易列表','查看往来交易\n本月收入 ￥5,201.18','查看\n全部订单']){
    for(const app of ['wx','ali']){
      const text='账单详情\n'+receipt+'\n'+extra
      const r=read(text,app)
      assert.equal(r?.cents,3670,extra)
      assert.equal(r?.merchant,'小河便利店',extra)
      assert.equal(r.note,'日用品')
      assert.equal(r.date,'2026-12-20')
      assert.equal(r.time,'14:39')
      assert.equal(r.type,'out')
      assert.ok(r.order&&!JSON.stringify(r).includes('100888777666'))
      assert.equal(C.manualReceipt(C.initial(),text,'image',when).cents,3670)
    }
  }
})
test('list text never changes a manual preview to a direct booking',()=>{
  for(const text of ['全部账单\n理发店 -10.00\n小吃店 -13.00',receipt+'\n账单服务\n我的订单\n另一家\n-99.10',receipt+'\n全部账单\n'+receipt.replace('36.70','11.78')]){
    const result=read(text)
    assert.equal(result.cents,0)
    assert.equal(result.merchant,'')
    assert.equal(read(text,'wx','detail'),undefined)
  }
})
test('a footer never permits a password, chat, unpaid status or failed payment',()=>{
  for (const word of ['输入支付密码','验证码','按住 说话','群聊信息','聊天记录','付款失败','交易关闭','待支付','待付款']){
    const r=read('全部账单\n'+receipt+'\n账单服务\n'+word)
    assert.equal(r.cents,0,word)
    assert.equal(r.merchant,'',word)
  }
})
test('a summary figure is not used in place of an unreadable total',()=>{
  const r=read(receipt.replace('−36.70','')+'\n账单服务\n本月支出 782.03\n全部账单')
  assert.equal(r.cents,0)
  assert.equal(r.date,'2026-12-20')
  assert.equal(r.note,'日用品')
})
test('Alipay accessible transaction survives links at either end and never books silently',()=>{
  const body='山间超市\n-33.70\n交易成功\n付款方式\n支付宝余额\n交易时间\n2026-12-20 14:39\n交易对方\n山间超市\n商家订单号\nSTORE12123456'
  for(const nav of ['全部账单','打开我的订单,按钮','账单统计','我的订单','搜索账单','查看全部交易','订单服务 我的订单 >']){
    for(const text of [nav+'\n'+body,body+'\n'+nav]){
      const review=read(text,'ali','detail')
      assert.equal(review?.cents,3370,nav)
      assert.equal(review?.merchant,'山间超市')
      assert.equal(review?.date,'2026-12-20')
      assert.equal(review?.time,'14:39')
      assert.equal(review?.detail,true)
      assert.equal(review?.review,true)
      assert.ok(!review.picked)
    }
    assert.equal(read(body+'\n'+nav+'\n'+body,'ali','detail'),undefined)
    assert.equal(read(body+'\n'+nav+'\n请输入支付密码','ali','detail'),undefined)
  }
})

const huabei='全部账单\n账单详情\n花呗还款\n321.65\n还款成功\n付款方式\n余额\n我的订单'
test('completed Huabei repayment opens review without double-counting spending',()=>{
  const r=read(huabei,'ali','detail')
  assert.equal(r?.cents,32165)
  assert.equal(r.merchant,'花呗')
  assert.ok(r.excluded&&r.noBudget)
  const db=C.initial()
  db.accounts=[{id:'a',book:'daily'},{id:'b',book:'daily'}]
  assert.equal(C.manualReceipt(db,huabei,'image',when).type,'move')
  for(const status of ['本期应还','还款失败','待还款','还款处理中','立即还款'])
    assert.equal(read(huabei.replace('还款成功',status),'ali','detail'),undefined)
})
const multi='账单详情\n山间超市\n-36.70\n交易成功\n付款时间\n2026-12-16 19:45\n付款方式\n余额\n40.00\n平台优惠明细\n-3.30\n交易单号 TEST12345678\n全部账单'
test('a second price in a detailed discount breakdown requires reconciliation or choice',()=>{
  const r=read(multi,'ali','detail')
  assert.equal(r?.cents,3670)
  assert.equal(r.discount,330)
  assert.equal(r.merchant,'山间超市')
  const ambiguous=read(multi.replace('40.00','41.00'),'ali','detail')
  assert.equal(ambiguous.cents,0)
  assert.ok(ambiguous.choices.some(x=>x.cents===3670))
  assert.equal(read(multi+'\n交易时间 2026-12-17 13:15','ali','detail'),undefined)
})

const separated='全部账单，按钮\n湖畔书店\n−58.75\n交易成功\n付款时间\n星期五\n2026-12-18 14:12:16\n支付方式 余额\n交易对方 湖畔书店\n商品说明 图书\n63.00\n优惠详情\n−4.25\n退款/售后\n流水号 DEMO88991122\n交易明细\n全部账单'
test('payment breakdown with deferred title, detached date and a list link',()=>{
  for (const input of [separated,separated.replace('流水号 DEMO88991122',''),separated.replace('−4.25','+4.25'),separated.replace('交易明细','账单详情').replace('星期五','支付日期')]) {
    for(const r of [read(input,'ali','detail'),read(input,'ali','picked'),C.manualReceipt(C.initial(),input,'image',when)]){
      assert.equal(r?.cents,5875)
      assert.equal(r.discount,425)
      assert.equal(r.merchant,'湖畔书店')
      assert.equal(r.type,'out')
      assert.equal(r.date,'2026-12-18')
      assert.equal(r.time,'14:12')
    }
  }
  const ambiguous=read(separated.replace('63.00','70.00'),'ali','detail')
  assert.equal(ambiguous.cents,0)
  assert.equal(ambiguous.merchant,'湖畔书店')
  assert.equal(ambiguous.note,'图书')
  assert.ok(!ambiguous.choices.some(x=>x.cents===425))
  const selected=read(separated.replace('交易明细',''),'ali','picked')
  assert.equal(selected.cents,5875)
  assert.equal(selected.discount,425)
  assert.equal(selected.merchant,'湖畔书店')
  assert.equal(selected.date,'2026-12-18')
  assert.equal(selected.note,'图书')
  assert.ok(ambiguous.choices.some(x=>x.cents===5875))
  for(const extra of ['请输入支付密码','聊天记录','待付款','付款失败','交易时间 2026-12-19 15:00','另一家\n-45.10','交易详情']){
    assert.equal(read(separated+'\n'+extra,'ali','detail'),undefined,extra)
  }
})

const phoneSample='湖畔书店\n-58.75\n交易成戍功\n付款时间\n星期五\n2026-12-18 14:12:16\n支付方式余額\n交易对方湖畔书店\n商品说明图书\n63.00\n优惠详情\n-4.25\n退款/售后\n流水号DEMO88991122\n交易明细\n全部账单'
test('one inserted OCR glyph in completed status only permits a balanced explicit review',()=>{
  for(const t of [phoneSample,phoneSample.replace('交易成戍功','付款成成功'),phoneSample.replace('交易成戍功','支付戍功')]){
    for(const r of [C.manualReceipt(C.initial(),t,'image',when),C.manualReceipt(C.initial(),t,'share',when),read(t,'ali','picked')]){
      assert.equal(r.cents,5875)
      assert.equal(r.discount,425)
      assert.equal(r.merchant,'湖畔书店')
      assert.equal(r.note,'图书')
      assert.equal(r.date,'2026-12-18')
      assert.equal(r.time,'14:12')
      assert.equal(r.type,'out')
      assert.match(r.reason,/状态/)
    }
    assert.equal(read(t,'ali','detail'),undefined)
    const db=C.initial()
    Object.assign(db.auto,{enabled:true,access:true,direct:true,watch:true})
    for(const channel of ['notification','folder','screen'])C.ingest(db,t,'ali',channel,when,false,{hint:'result'})
    assert.deepEqual([db.records.length,db.inbox.length],[0,0])
  }
  for(const status of ['交易未成功','交易失败','交易取消','待付款','确认支付','未付款','支付处理中','输入支付密码','交易成败功','']){
    const r=C.manualReceipt(C.initial(),phoneSample.replace('交易成戍功',status),'image',when)
    assert.ok(!r||!r.cents,status)
  }
  assert.equal(C.manualReceipt(C.initial(),phoneSample.replace('63.00','64.00'),'image',when).cents,0)
})
