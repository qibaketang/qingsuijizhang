const {test}=require('node:test')
const A=require('node:assert/strict')
const C=require('../core/ledger.js')
const when=new Date(2026,11,25,12,30).getTime()
const at=(s,h=12)=>{const d=C.noon(s);d.setHours(h,0,0,0);return d.getTime()}
const fresh=()=>{const s=C.initial();Object.assign(s.auto,{enabled:true,access:true,watch:true});return s}
const parse=(text,app='ali',channel='notification')=>C.parse(text,app,channel,when)
const capture=(s,t,app='ali',ch='notification',n=0)=>C.ingest(s,t,app,ch,when+n)
test('amounts use exact integer fen and signed balances',()=>{
  A.equal(C.cents('0.1')+C.cents('0.2'),30)
  A.equal(C.cents('¥9,999,999.01'),999999901)
  A.equal(C.cents('12.123'),null)
  A.equal(C.cents('-20'),null)
  A.equal(C.cents('-20',true),-2000)
  A.equal(C.cents('1e3'),null)
  A.equal(C.cents(''),null)
})
test('calendar anchoring survives leap years and shorter months',()=>{
  A.equal(C.nextDate('2024-01-31','month',1,'2024-01-31'),'2024-02-29')
  A.equal(C.nextDate('2024-02-29','month',1,'2024-01-31'),'2024-03-31')
  A.equal(C.nextDate('2024-02-29','year',1,'2024-02-29'),'2025-02-28')
  A.equal(C.plusDays('2026-12-31',1),'2027-01-01')
  A.equal(C.validDate('2026-02-29'),false)
})
test('manual, spoken and relative-day amounts',()=>{
  const d=C.draft(fresh(),'昨天晚饭花了二十五块八','', 'voice',when)
  A.equal(d.date,'2026-12-24');A.equal(d.cents,2580);A.equal(d.category,'食品餐饮-晚餐')
  A.equal(parse('本月发工资八千五百元','','text').cents,850000)
  A.equal(parse('收入 5.02','','voice').type,'in')
  A.equal(parse('买牛奶 12.5','','text').cents,1250)
})
test('disabled master, disabled sources and individual channels block collection',()=>{
  const s=C.initial(),msg='支付成功 1.00元'
  A.equal(capture(s,msg),null);s.auto.enabled=true;s.auto.apps=['wx']
  A.equal(capture(s,msg),null)
  A.equal(capture(s,msg,'com.unknown.app'),null)
  A.equal(capture(s,'微信支付\n'+msg,'wx','screen'),null)
  s.auto.notifications=false;A.equal(capture(s,'微信支付\n'+msg,'wx'),null)
  A.equal(s.records.length,0)
})
test('all 12 configured source packages honor toggles',()=>{
  const s=fresh()
  A.equal(C.apps.length,12)
  C.apps.forEach(([id,label,pkg],index)=>{
    const msg=(id==='wx'?'微信支付\n':'')+'付款成功 '+(18+index)+'.70元'
    A.equal(capture(s,msg,pkg).source,label)
    s.auto.apps=s.auto.apps.filter(k=>k!==id);A.equal(capture(s,msg,pkg),null)
  })
  A.equal(s.records.length,12)
})
test('rejects ordinary chat, pending, failed, password and marketing messages',()=>{
  const invalid=['请支付 58.00元','待付款 ￥25.00','支付失败 元80','支付成功 13.00 元 验证码 624521','支付密码 2.33元','本月消费 280元','退款中 7元','订单已取消 5.55元','交易关闭 8元','支付成功，领取优惠券 36元','交易提醒，剩余余额 82.61元','交易成功 交易单号 1234567890987654321','账单详情\n交易时间 2026-12-25 14:20\n交易单号 1234567890987654321','微信支付凭证\n优惠券 8.00元','支付通知 您将于明天扣款10元','已支付 0.00元','银行卡余额10.03元']
  for(const line of invalid)A.equal(parse(line),null,line)
  A.equal(parse('同学群\n支付成功 20.00元','wx'),null)
})
test('payment vouchers extract the actual amount and discard unrelated balances and order IDs',()=>{
  const s=fresh()
  const r=capture(s,'微信支付\n微信支付凭证\n支付金额：￥42.00\n收款方：幸福餐厅\n零钱余额 666.00元\n交易单号 786438123455550','com.tencent.mm')
  A.equal(r.cents,4200);A.equal(r.merchant,'幸福餐厅');A.equal(r.category,'食品餐饮-午餐')
  A.equal(r.status,'booked');A.equal(s.records.length,1);A.equal(JSON.stringify(s).includes('786438123455550'),false)
  A.equal(JSON.stringify(s).includes('666.00'),false)
  A.equal(parse('支付宝\n你向小满餐厅付款 12.00元').merchant,'小满餐厅')
})
test('shop discount is recorded once, not subtracted twice',()=>{
  const data='支付成功\n商品名称：家用棉签\n订单金额 5.99元\n优惠 2.00元\n实付金额 ￥3.99\n订单号：988776665544'
  const s=fresh(),r=capture(s,data,'pdd','screen')
  A.equal(r.cents,399);A.equal(r.discount,200);A.equal(r.category,'购物消费-日常家居')
  A.deepEqual(C.total(s.records),{income:0,expense:399,balance:-399,discount:200})
})
test('matching orders stay silent, a different provider without a merchant needs confirmation',()=>{
  const s=fresh()
  const m='支付成功 ￥16.80\n商户名称：小满食堂\n交易单号 TEST202612250001'
  A.equal(capture(s,m).status,'booked')
  A.equal(capture(s,m,'ali','notification',2000),null)
  A.equal(capture(s,m,'ali','screen',3000),null)
  A.equal(s.inbox.length,1)
  const next=capture(s,'支付成功 实付16.80元','mt','screen',6000)
  A.equal(next.status,'pending')
  A.match(next.reason,/疑似重复/)
  A.deepEqual(s.inbox.map(p=>p.status),['booked','pending'])
  A.equal(s.records.length,1)
})
test('distinct order IDs with equal amounts remain independent',()=>{
  const s=fresh()
  const ticket=n=>'支付成功 12.90元\n交易单号 ABC01234567'+n
  A.equal(capture(s,ticket(1)).status,'booked')
  A.equal(capture(s,ticket(2),'ali','notification',35000).status,'booked')
  A.equal(capture(s,ticket(1),'ali','notification',800000),null)
  A.equal(s.records.length,2)
})
test('income, withdrawals, refunds, ambiguous and historical receipts',()=>{
  A.equal(parse('收款成功，收款金额：￥39.00').type,'in')
  const s=fresh()
  A.equal(capture(s,'提现成功，提现金额：￥100.00').status,'pending')
  A.equal(capture(s,'退款成功，退款金额 16.20 元').type,'in')
  A.equal(capture(s,'支付成功，支付金额 30.00元，支付金额 50.00元').status,'pending')
  const historic=capture(s,'支付成功 ￥19.90\n支付时间：2025年10月8日 09:21','ali','screen')
  A.equal(historic.date,'2025-10-08');A.equal(historic.time,'09:21');A.equal(historic.status,'pending');A.equal(historic.review,true);A.equal(s.inbox.length,3)
  A.equal(s.records.length,1)
})
test('rules, minimum amount, ignore list, and review-only preference',()=>{
  const s=fresh()
  s.accounts=[{id:'a1',name:'生活卡',initial:0,book:'daily'}]
  s.rules.push({type:'out',keyword:'咖啡,奶茶',category:'购物消费',account:'',app:'',book:''})
  s.fixes.push({type:'out',keyword:'清泉咖啡',category:'食品餐饮-饮料',account:'a1',app:'ali',book:'daily'})
  const r=capture(s,'支付成功 10.50元\n商家：清泉咖啡')
  A.equal(r.category,'食品餐饮-饮料');A.equal(r.account,'a1')
  s.auto.ignored=['便利店'];A.equal(capture(s,'支付成功 3.80元 商户：某便利店'),null)
  s.auto.minCents=100;A.equal(capture(s,'支付成功 0.99元'),null)
  s.auto.direct=false;A.equal(capture(s,'支付成功 11.88元').status,'pending')
  s.auto.allowIncome=false;A.equal(capture(s,'收款成功 22.66元'),null)
})
test('recurring plans catch up and preserve dates without duplicates',()=>{
  const s=fresh()
  s.plans.push({id:'p1',book:'daily',active:true,type:'out',cents:12000,category:'居家生活-房租',time:'12:30',start:'2026-01-31',next:'2026-01-31',unit:'month',step:1,end:'2026-05-31'})
  A.equal(C.runPlans(s,at('2026-02-28',12)),1)
  A.equal(C.runPlans(s,at('2026-02-28',13)),1)
  A.equal(C.runPlans(s,at('2026-06-01')),3)
  A.equal(C.runPlans(s,at('2026-06-01')),0)
  A.equal(s.plans[0].active,false)
  A.deepEqual(s.records.map(r=>r.date),['2026-01-31','2026-02-28','2026-03-31','2026-04-30','2026-05-31'])
})
test('assets, debt repayments, claims, transfers, exclusions and separate books',()=>{
  const s=fresh(),date='2026-12-25',book='daily'
  s.accounts=[{id:'a',book,initial:50000},{id:'b',book,initial:-2000},{id:'c',book:'work',initial:15000}]
  s.records.push({id:'r1',book,type:'move',date,cents:10000,account:'a',to:'b'})
  s.records.push({id:'r2',book,type:'out',date,cents:1000,account:'a',claim:{received:800,account:'b',date}})
  s.records.push({id:'r3',book,type:'in',date,cents:2300,account:'b',excluded:true})
  s.debts.push({book,date,kind:'lend',cents:2000,account:'a',payments:[{date,account:'b',cents:700}]})
  s.debts.push({book,date,kind:'borrow',cents:1200,account:'a',payments:[]})
  s.holdings.push({book,date,kind:'invest',cost:1200,value:1350})
  const p=C.positions(s,book)
  A.deepEqual(C.total(s.records),{income:0,expense:1000,balance:-1000,discount:0})
  A.equal(p.balances.a,38200);A.equal(p.balances.b,11800)
  A.equal(p.borrow,1200);A.equal(p.lend,1300)
  A.equal(p.net,51450);A.equal(p.claimable,200);A.equal(p.received,800);A.equal(p.profit,150)
  A.equal(C.positions(s,book,'2026-12-24').net,48000)
  A.equal(C.positions(s,'work').net,15000)
})
test('common merchant labels do not confuse payment methods with stores',()=>{
  A.equal(parse('付款成功\n￥ 17.90\n支付方式 零钱\n收款方商户全称 星光餐厅').merchant,'星光餐厅')
  A.equal(parse('交易详情\n小满饭店\n-42.00\n交易时间 2026-12-25 19:10\n付款方式 余额','ali','screen').merchant,'小满饭店')
  A.equal(parse('付款成功\n金额 29.50元\n商户各称风铃咖啡').merchant,'风铃咖啡')
  A.equal(parse('支付成功\n 2 8 . 5 0 元\n商戸名称：明天商店').cents,2850)
})
test('payments are distinct from rebates, transfers and promotional offers',()=>{
  A.equal(parse('支付成功，即可领取8.88元红包'),null)
  A.equal(parse('支付宝\n你有一笔交易已完成，立即查看支付账单并领取5.00元优惠券'),null)
  A.equal(parse('你已成功向张先生转账20元').type,'out')
  A.equal(parse('付款通知\n同事转账给你 28.00元').type,'in')
  A.equal(parse('信用卡还款\n还款成功\n金额 999.00元').type,'move')
  A.equal(parse('微信支付\n微信支付凭证\n¥28.60\n向美味面馆付款','wx').reason,'')
  A.equal(parse('微信红包\n你领取了张三的红包 8.88元\n已存入零钱','wx').type,'in')
})

// A2 uses the same virtual payments and routes as the historical B1 replay.
const now=new Date(2026,11,30,12,3,12).getTime()
const pay='支付成功\n交易对方 青禾茶店\n实付金额 21.50元'
const other=pay.replace('青禾茶店','松溪书屋')
function payment(db,{app='ali',channel='screen',text=pay,seconds=0,ref=''}={}){
  const screen=channel==='screen'
  const event={hint:screen?'result':'',interactive:screen,feedback:screen,diagnostics:true,trace:true,ref}
  const p=C.ingest(db,text,app,channel,now+seconds*1000,false,event)
  return {p,event}
}
const wx={app:'wx'},notification={channel:'notification'}
for(const [label,from,to,mode] of [
  ['ali S>S',{},{}],['wx S>S',wx,wx],['ali N>N',notification,notification],
  ['ali S>wx S',{},wx],['ali S>N',{},notification],['ali N>S',notification,{}],
  ['legacy only',{},{},'legacy'],['channel restored',{},{},'restore'],
  ['restored cross-app',{},wx,'restore'],['restored cross-channel',{},notification,'restore']
]){
  test('R02 different merchants both book: '+label,()=>{
    for(const seconds of [20,149,150,151]){
      const db=fresh()
      const first=payment(db,from).p
      A.deepEqual([first.status,first.merchant,first.order,first.cents],['booked','青禾茶店','',2150])
      A.deepEqual([db.records.length,db.inbox.length,db.auto.dedup],[1,1,150])
      if(mode==='legacy'){db.inbox=[];delete db.records[0].channel}
      if(mode==='restore')db.records[0].channel=first.channel
      const second={...to,seconds,text:other}
      const probe=payment(fresh(),second).p
      A.equal(C.similar(db,probe,probe.at),null)
      const {p,event}=payment(db,second)
      A.equal(p?.status,'booked',seconds+'s '+event.skip)
      A.deepEqual([p.type,p.merchant,p.order,p.cents,p.discount],['out','松溪书屋','',2150,0])
      A.equal(event.match,undefined)
      A.deepEqual([db.records.length,db.inbox.filter(i=>i.status==='pending').length,db.inbox.length],
        [2,0,mode==='legacy'?1:2])
      A.deepEqual([db.records[1].channel,db.records[1].app],[p.channel,p.app])
    }
  })
}
test('A2 definite matches survive inbox cleanup and report only the selected evidence',()=>{
  const id='\n交易单号 B1DEMO0001',shop='\n商户单号 SHOP012223344'
  for(const [first,next,code] of [
    [{text:pay+id},{text:other+id,...notification,seconds:900},'id'],
    [{text:pay+id+shop},{text:other+shop,seconds:900},'id'],
    [{text:pay+shop},{text:other+id+shop,seconds:900},'id'],
    [{ref:'demo-ref'},{ref:'demo-ref',text:other,...wx,seconds:900},'event'],
    [{},{seconds:150},'similar']
  ]){
    const db=fresh()
    A.equal(payment(db,first).p.status,'booked')
    db.inbox=[]
    const {p,event}=payment(db,next)
    A.deepEqual([p,event.skip,event.match],[null,'duplicate',code])
    A.deepEqual([db.records.length,db.inbox.length],[1,0])
  }
})
test('A2 uncertain payments stay visible in the inbox with a reason, including same-minute matches',()=>{
  for(const [first,next,missing] of [
    [{},notification],[notification,{}],[{},wx],[{},{},'channel'],[{},{},'app'],
    [{},{},'merchant'],[{text:'支付成功 21.50元'},{}],[{},{text:'支付成功 21.50元'}],
    [{text:'支付成功 21.50元'},{text:'支付成功 21.50元'}]
  ]){
    const db=fresh()
    A.equal(payment(db,first).p.status,'booked')
    if(missing){db.inbox=[];delete db.records[0][missing]}
    const before=JSON.stringify(db.records)
    const {p,event}=payment(db,{...next,seconds:20})
    A.deepEqual([p?.status,p?.review,event.skip,event.match],['pending',undefined,undefined,'similar'])
    A.match(p.reason,/疑似重复/)
    A.deepEqual(db.inbox.filter(i=>i.status==='pending'),[p])
    A.equal(JSON.stringify(db.records),before)
  }
})
test('A2 stronger evidence in records wins over a recent ambiguous inbox match',()=>{
  const db=fresh()
  const text=pay+'\n交易单号 B1DEMO0001'
  payment(db,{text})
  db.inbox=[]
  A.equal(payment(db,{...notification,seconds:5}).p.status,'pending')
  const {p,event}=payment(db,{text,seconds:20})
  A.deepEqual([p,event.match,event.skip],[null,'id','duplicate'])
  A.deepEqual([db.records.length,db.inbox.length],[1,1])
})
test('A2 different provider IDs or an elapsed window allow separate same-shop payments',()=>{
  for(const [first,next] of [
    [{text:pay+'\n交易单号 B1DEMO0001'},{text:pay+'\n交易单号 B1DEMO0002',seconds:20}],
    [{},{seconds:151}]
  ]){
    const db=fresh()
    payment(db,first)
    A.equal(payment(db,next).p.status,'booked')
    A.equal(db.records.length,2)
  }
})
test('A2 processJSON returns persistent pending state, trace is optional and replay reuses pending',()=>{
  const db=fresh()
  payment(db)
  const event={text:pay,now:now+20000,app:'ali',channel:'notification',ref:'notice-demo',diagnostics:true}
  function run(state,trace){
    return JSON.parse(C.processJSON(JSON.stringify(state),JSON.stringify({...event,trace})))
  }
  for(const trace of [false,true]){
    const {state,candidate,match}=run(db,trace)
    A.equal(match,trace?'similar':undefined)
    A.equal(candidate.status,'pending')
    A.equal(candidate.reason,'疑似重复，请核对后再入账')
    A.deepEqual(state.records,db.records)
    A.deepEqual(state.inbox,[...db.inbox,candidate])
    A.deepEqual(run(state,trace),trace?{skip:'pending',match:'event'}:{skip:'pending'})
  }
})
test('A2 a legacy detail remains a draft, a proven repeat still returns known',()=>{
  const db=fresh()
  const first=payment(db,{ref:'receipt-demo'}).p
  db.inbox=[]
  delete db.records[0].channel
  const state=JSON.stringify(db)
  const event={app:first.app,channel:'screen',text:'账单详情\n青禾茶店\n-21.50\n支付成功\n支付时间 2026-12-30 12:03:12',
    now:now+20000,interactive:true,hint:'detail',feedback:true,trace:true}
  const packet=JSON.parse(C.processJSON(state,JSON.stringify(event)))
  A.equal(packet.match,'similar')
  A.equal(packet.state,undefined)
  A.equal(packet.review.picked,true)
  A.equal(packet.review.status,'pending')
  A.match(packet.review.reason,/疑似重复/)
  A.deepEqual(JSON.parse(C.processJSON(state,JSON.stringify({...event,ref:first.eventRef}))),{known:true,match:'event'})
})
test('A2 merchant containment requires four normalized characters and empty keys stay unknown',()=>{
  for(const [merchant,expected] of [
    ['青禾茶店有限公司','duplicate'],['青禾茶店北门分店','duplicate'],
    ['青禾茶有限公司','booked'],['***','pending']
  ]){
    const db=fresh()
    payment(db)
    db.inbox=[]
    db.records[0].merchant=merchant
    const {p,event}=payment(db,{seconds:20})
    A.equal(p?.status||event.skip,expected)
  }
})
const branch=pay.replace('青禾茶店','青禾茶店湖畔店')
test('A2 merchant containment across channels or apps requires confirmation without a second booking',()=>{
  for(const [first,next] of [
    [notification,{text:branch}],[{text:branch},notification],[{},{...wx,text:branch}]
  ]){
    const db=fresh()
    A.equal(payment(db,first).p.status,'booked')
    const {p,event}=payment(db,{...next,seconds:20})
    A.deepEqual([p?.status,event.match,event.skip],['pending','similar',undefined])
    A.match(p.reason,/疑似重复/)
    A.deepEqual(db.inbox.map(i=>i.status),['booked','pending'])
    A.equal(db.records.length,1)
  }
})
test('A2 merchant containment blocks a short same-app same-channel repeat in either order',()=>{
  for(const [first,next] of [[pay,branch],[branch,pay]]){
    const db=fresh()
    A.equal(payment(db,{text:first}).p.status,'booked')
    const {p,event}=payment(db,{text:next,seconds:20})
    A.deepEqual([p,event.skip,event.match],[null,'duplicate','similar'])
    A.deepEqual([db.records.length,db.inbox.length],[1,1])
  }
})
