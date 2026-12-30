const {test}=require('node:test')
const assert=require('node:assert/strict')
const C=require('../core/ledger.js')
const now=new Date(2026,11,29,10,20,10).getTime()
function fresh(auto={}){
  const db=C.initial()
  Object.assign(db.auto,{enabled:true,access:true},auto)
  return db
}
function screen(db,text,hint='detail',key='ali'){
  return C.ingest(db,text,key,'screen',now,false,{interactive:true,hint,feedback:true})
}
test('empty WeChat browser windows need separate consent and never silently book a receipt',()=>{
  const raw='青禾水果店\n-21.35\n当前状态 支付成功\n支付金额 21.35元\n付款方式 零钱'
  const opts={wxOcr:true,wxBlankOcr:true,direct:true}
  const s=fresh(opts)
  const candidate=screen(s,raw,'wxWindow','wx')
  assert.deepEqual([candidate.review,candidate.cents,candidate.merchant],[true,2135,'青禾水果店'])
  for(const wrong of [{wxOcr:false},{wxBlankOcr:false},{wxBlankOcr:undefined},{wxBlankOcr:'false'},{details:false},{access:false},{apps:['ali']},{minCents:2300},{ignored:['水果']}])
    assert.equal(screen(fresh({...opts,...wrong}),raw,'wxWindow','wx'),null)
  assert.equal(screen(s,raw,'wxWindow','ali'),null)
  for(const bad of ['支付成功\n¥123.00','消息中心\n'+raw,'待付款\n'+raw,'输入支付密码\n'+raw,raw+'\n-14.90'])
    assert.equal(screen(s,bad,'wxWindow','wx'),null)
  assert.deepEqual([s.inbox,s.records],[[],[]])
})
const linkedShop=[
  '账单详情','全部账单','清溪超市湖畔店','-40.47','交易成功','支付时间','2026-12-29 18:07:59',
  '付款方式','花呗','商品说明','12345678901234567890123456','支付奖励','立即领取8积分',
  '收单机构','示例支付公司','清算机构','示例清算','收款方全称','清溪超市公司','推荐服务',
  '利息7.2折，立减25.12元','去分期','账单管理','账单分类','日用百货'
].join('\n')
test('detail header and list navigation can share one row, installment promotions are not discounts',()=>{
  const s=fresh()
  for(const title of ['账单详情\n全部账单','账单详情 全部账单','账单详情，全部账单，按钮','全部账单\n账单详情']){
    const base=linkedShop.replace('账单详情\n全部账单',title)
    for(const t of [base,base.replace('，立减','\n立减'),base.replace('推荐服务','已优惠 2.50元\n推荐服务')]){
      for(const p of [screen(s,t),C.manualReceipt(s,t,'image',now,'ali')]){
        assert.deepEqual([p.merchant,p.cents,p.note,p.type,p.date,p.time,p.discount],
           ['清溪超市湖畔店',4047,'','out','2026-12-29','18:07',t.includes('已优惠')?250:0])
      }
    }
  }
  assert.deepEqual([s.inbox,s.records],[[],[]])
})
test('an approximate historical match opens duplicate review without writes, verified IDs stay blocked',()=>{
  const s=fresh()
  const first=screen(s,linkedShop)
  s.records.push({...first,id:'confirmed',status:undefined})
  const before=JSON.stringify(s)
  const next=screen(s,linkedShop)
  assert.deepEqual([next.review,next.picked,next.cents],[true,true,4047])
  assert.equal(C.similar(s,next,now).id,'confirmed')
  assert.equal(JSON.stringify(s),before)
  const fixed=linkedShop+'\n交易单号 REALTEST1114444'
  const withId=screen(fresh(),fixed)
  assert.ok(withId.order)
  s.records[0].order=withId.order
  assert.equal(screen(s,fixed),null)
  const second=screen(s,fixed.replace('REALTEST1114444','REALTEST1114555'))
  assert.ok(second.review&&!second.picked)
  assert.deepEqual([s.inbox.length,s.records.length],[0,1])
})
test('upgrading a working ledger leaves the optional floating action hidden and OCR choices intact',()=>{
  const s=fresh({wxOcr:true,aliOcr:true})
  assert.equal(s.auto.showQuick,false)
  delete s.auto.showQuick
  const before=JSON.stringify(s)
  C.upgrade(s)
  assert.equal(!!s.auto.showQuick,false)
  assert.equal(JSON.stringify(s),before)
})
test('a lone feed item, tutorial or message is never a foreground review or direct booking',()=>{
  const s=fresh()
  for(const text of ['首页\n最近交易\n车站面馆\n-12.80','消息中心\n支付成功\n¥26.80\n查看账单详情',
    '支付教程\n支付成功\n￥26.80','账单示例\n支付成功\n实付金额 35元','支付成功后即可领取\n￥9.90',
    '交易记录\n桃花店\n-15.00\n支付成功','订单详情\n已支付\n付款金额 ¥11.00\n交易单号 AAABBB112\n交易单号 DDDEEE556',
    '账单详情\n支付成功\n支付金额¥18.90\n账单详情\n已付款\n支付金额¥18.90']){
    for(const hint of ['result','detail'])assert.equal(screen(s,text,hint),null,text)
  }
  assert.deepEqual([s.inbox,s.records],[[],[]])
})
test('the same field roles work across all selected sources and on picked screenshots',()=>{
  const text='订单详情\n创建时间 2026年11月1日 09:10\n商品金额 ¥199.00\n运费 ¥9.00\n已减免 ¥5.00\n本单实付（元） 203.00\n店铺名称 柳溪手作\n支付完成时间 2026-12-19 13:24:10\n商品标题 拼图'
  for(const row of C.apps){
    const s=fresh()
    for(const p of [screen(s,text,'detail',row[0]),C.manualReceipt(s,text,'image',now)]){
      assert.deepEqual([p.merchant,p.note,p.cents,p.discount,p.time,p.date],['柳溪手作','拼图',20300,500,'13:24','2026-12-19'])
    }
    assert.deepEqual([s.inbox,s.records],[[],[]])
  }
})
test('receipt roles survive field order, line breaks and joined Chinese OCR text',()=>{
  function* permutations(values){
    if(!values.length){yield [];return}
    for(const [i,value] of values.entries()){
      for(const tail of permutations(values.filter((_,index)=>index!==i)))yield [value,...tail]
    }
  }
  const labels=[
    ['门店名称','本单实付（元）','商品标题','付款完成时间'],
    ['收款单位名称','实际支付','商品说明','支付时间'],
    ['交易对方','实付金额','服务名称','交易时间'],
    ['卖家名称','优惠后实付','商品信息','付款时间'],
    ['商家名称','实付款','项目名称','扣款时间']
  ]
  const s=fresh()
  let checked=0
  for(const [m,a,p,d] of labels)for(const sep of ['：','\n',' ']){
    const rows=[m+sep+'白鹭小馆',a+sep+'¥29.80',p+sep+'早饭',d+sep+'2026-12-18 08:20:45']
    for(const order of permutations(rows)){
      const text='交易详情\n交易成功\n'+order.join('\n')+'\n订单金额 35.00元\n优惠金额 5.20元\n账户余额 ¥997.20\n领券立减 20元'
      for(const item of [screen(s,text,'detail','wx'),C.manualReceipt(s,text,'image',now)]){
        assert.deepEqual([item.cents,item.discount,item.merchant,item.note,item.date,item.time],
          [2980,520,'白鹭小馆','早饭','2026-12-18','08:20'],text)
        checked++
      }
    }
  }
  assert.equal(checked,720)
  assert.deepEqual([s.inbox,s.records],[[],[]])
})
test('row labels, paid amounts, credited refunds and promotional offers stay separate',()=>{
  const cases=[
    ['交易明细\n收款单位名称 青河餐饮\n实际付款金额(人民币元) 35.80\n账户可用余额 900.00\n交易时间 2026/10/18 18:23',3580,'青河餐饮',0,'out'],
    ['订单详情\n商品总额 ¥60.00\n已减免 ¥6.00\n优惠后实付 ¥54.00\n卖家名称：春山书店\n付款成功时间：2026-10-08 17:31',5400,'春山书店',600,'out'],
    ['账单详情\n退款成功\n退款金额 ¥12.00\n原付款金额 ¥35.00\n对方户名 北方纸品\n退款成功时间 2026-12-19 15:03',1200,'北方纸品',0,'in'],
    ['支付成功\n¥12.00\n商家服务\n领券立减 ￥10.00\n商户名称：新鲜奶站',1200,'新鲜奶站',0,'out']
  ]
  for(const [text,price,name,discount,direction] of cases){
    const p=screen(fresh(),text)
    assert.deepEqual([p.cents,p.merchant,p.discount,p.type],[price,name,discount,direction])
  }
})
test('choose the counterparty by direction, not the first name on the receipt',()=>{
  for(const [text,merchant] of [
    ['订单详情\n付款方 本人\n收款方 暖阳面馆\n实际付款金额 22.00\n交易成功','暖阳面馆'],
    ['转账详情\n收款方 本人\n付款方 小陈\n收款金额 ¥23.00\n已收款','小陈'],
    ['订单详情\n付款方 买家甲\n收款方 暖阳面馆\n实付 22.00\n交易成功','暖阳面馆']
  ]){
    assert.equal(screen(fresh(),text).merchant,merchant)
    assert.equal(C.manualReceipt(fresh(),text,'image',now).merchant,merchant)
  }
})
test('gross prices cannot override a separate main price, or post a discounted order as full price',()=>{
  const s=fresh()
  const text='支付成功\n交易对方 松林商店\n￥18.00\n订单金额 ￥20.00\n优惠2.00'
  const p=screen(s,text,'result')
  assert.deepEqual([p.cents,p.discount,p.status],[1800,200,'booked'])
  const gross='支付成功\n订单金额 120元\n已优惠 35元'
  const q=screen(s,gross,'result')
  assert.equal(q.cents,0)
  assert.ok(q.review)
  assert.equal(C.manualReceipt(s,gross,'image',now).cents,0)
  assert.deepEqual([s.records.length,s.inbox.length],[1,1])
})
test('sum itemized discounts only when the gross price reconciles to the cent',()=>{
  const text='订单详情\n商家名称 晨曦文具\n商品总额 35.00元\n实付 29.80元\n店铺优惠 3.20元\n平台优惠 2.00元\n支付时间 2026-12-22 13:40'
  for(const item of [screen(fresh(),text),C.manualReceipt(fresh(),text,'image',now)]){
    assert.equal(item.discount,520)
    assert.equal(item.cents,2980)
  }
  assert.notEqual(screen(fresh(),text.replace('35.00','32.00')).discount,520)
})
test('two competing payments on one receipt give a choice without preselecting a value',()=>{
  for(const [header,hint] of [['账单详情\n已支付','detail'],['支付成功','result']]){
    const s=fresh()
    const text=header+'\n支付金额 ¥11.00\n支付金额 ¥12.00\n商户名称 云山咖啡\n账户余额 439.00\n订单号 DEMO000001'
    const p=screen(s,text,hint)
    assert.equal(p.cents,0)
    assert.ok(p.review)
    assert.deepEqual(p.choices.map(c=>c.cents),[1100,1200])
    assert.equal(p.merchant,'云山咖啡')
    assert.deepEqual([s.inbox,s.records],[[],[]])
    assert.equal(screen(fresh({minCents:1200}),text,hint),null)
  }
})
test('a live payment preserves direct mode, confirmation mode and notification reuse',()=>{
  const text='支付成功\n¥45.20\n商户名称 云山咖啡\n交易单号 DEMOLIVE0001'
  const direct=fresh()
  assert.equal(screen(direct,text,'result').status,'booked')
  assert.equal(screen(direct,text,'result'),null)
  assert.equal(screen(direct,'交易详情\n'+text),null)
  assert.deepEqual([direct.records.length,direct.inbox.length],[1,1])
  const s=fresh({direct:false})
  assert.ok(screen(s,text,'result').review)
  assert.deepEqual([s.inbox,s.records],[[],[]])
  const notification=C.ingest(s,text,'ali','notification',now)
  const review=screen(s,text,'result')
  assert.equal(review.pendingId,notification.id)
  assert.deepEqual([s.inbox.length,s.records.length],[1,0])
  const off=fresh({direct:false,details:false})
  assert.equal(screen(off,text,'result').status,'pending')
  assert.equal(screen(off,'账单详情\n'+text),null)
})
test('only a proven incomplete receipt offers the remaining fields without guessing an amount',()=>{
  const s=fresh()
  const t='账单详情\n交易成功\n商户名称 松山文具店\n商品说明 彩笔\n交易时间 2026-12-21 17:34\n交易单号 DEMOPARTIAL1001'
  const p=screen(s,t,'partial')
  assert.deepEqual([p.review,p.merchant,p.cents,p.note,p.date,p.time],[true,'松山文具店',0,'彩笔','2026-12-21','17:34'])
  for(const bad of ['商户名称 松山文具店','交易成功','交易时间 2026-12-21 17:34','账单详情','交易单号 DEMOPARTIAL1001']){
    assert.equal(screen(s,t.replace(bad,''),'partial'),null,bad)
  }
  for(const options of [{minCents:1000},{ignored:['彩笔']},{allowIncome:false},{details:false}]){
    assert.equal(screen(fresh(options),t,'partial'),null)
  }
  assert.deepEqual([s.records,s.inbox],[[],[]])
})
test('a titleless discount needs balanced amounts before it can propose a bill',()=>{
  const s=fresh()
  const t='全部账单，按钮\n湖畔书店\n−58.75\n交易成功\n付款时间\n星期五\n2026-12-18 14:12:16\n支付方式 余额\n交易对方 湖畔书店\n商品说明 图书\n63.00\n优惠详情\n−4.25\n退款/售后\n流水号 DEMO88991122\n全部账单'
  const p=screen(s,t,'breakdown')
  assert.deepEqual([p.review,p.merchant,p.cents,p.discount],[true,'湖畔书店',5875,425])
  for(const input of [t.replace('63.00','64.00'),t.replace('交易成功','交易成戍功'),t.replace('交易成功','支付中'),t+'\n另一笔\n−19.00',t+'\n支付密码']){
    assert.equal(screen(s,input,'breakdown'),null)
  }
  assert.deepEqual([s.records,s.inbox],[[],[]])
})
