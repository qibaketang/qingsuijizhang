const {test}=require('node:test')
const A=require('node:assert/strict')
const C=require('../core/ledger.js')
const now=new Date(2026,11,25,14,30).getTime()
const db=()=>{const d=C.initial();Object.assign(d.auto,{enabled:true,access:true,watch:true});return d}
const receipt=(line,channel='notification',app='ali',s=db(),when=now)=>C.ingest(s,line,app,channel,when)
test('sender and recipient are not interchanged by transfer and red-packet notices',()=>{
 for(const text of ['你向小满转账 50.15元，对方已收款','转账成功\n转账给小满\n转账金额 50.15元\n对方已收款','微信红包\n小满领取了你的红包 50.15元','你发出的红包已被领取 50.15元']){
   const r=receipt(text)
   A.equal(r?.type,'out',text)
   A.equal(r.cents,5015,text)
 }
 for(const text of ['小满向你转账50.15元，已到账','你已收款 50.15元','你领取了小满的红包 50.15元\n已存入零钱']){
   const r=receipt(text)
   A.equal(r?.type,'in',text)
 }
})
test('refund text and original amount on the same page must be reviewed',()=>{
 const r=receipt('支付成功\n支付金额 120.00元\n部分退款成功\n退款金额 22.60元','screen')
 A.equal(r.cents,2260)
 A.equal(r.type,'in')
 A.equal(r.status,'pending')
 const checkout=receipt('支付成功 12.50元\n申请退款\n再来一单','screen')
 A.equal(checkout.type,'out')
 A.equal(checkout.status,'booked')
})
test('ignore ads, unsafe values and non-CNY receipts',()=>{
 for(const line of ['支付成功后可领 8.88 元','收款成功后可领取现金 10元','支付成功 0.00元，累计节省 3.18 元','支付成功 HK$49.90','支付成功 5.20美元','支付成功 49.00港元','支付成功 6.79 USD','扣款成功 1.2345元','支付成功 12.345元','交易成功 支付金额 8.90元 短信校验码 456789','你向好友转账 32元，等待对方收款','微信转账通知\n小满向你转账20元，请确认收款','付款失败，支付金额 9.00元']) A.equal(receipt(line),null,line)
})
test('per-app folder rules prefer the most specific label and unknown source needs review',()=>{
 const s=db()
 s.auto.apps=['wm']
 const q=receipt('美团外卖\n支付成功\n实付金额 30.20元','folder','',s)
 A.equal(q?.app,'wm')
 A.equal(q?.category,'食品餐饮-外卖')
 A.equal(receipt('美团\n支付成功 12.98元','folder','',s),null)
 A.equal(receipt('支付成功 8.50元','folder','',s).status,'pending')
 A.equal(s.records.length,1)
})
test('an actual date takes precedence, stale receipts and ambiguous cross-app payments need review',()=>{
 const r=receipt('支付成功 9.95元\n优惠券有效期至 2027-01-01\n支付时间 2026-12-25 14:02')
 A.equal(r.date,'2026-12-25')
 A.equal(r.time,'14:02')
 A.equal(r.status,'pending')
 const s=db()
 const a=receipt('购物成功\n实际支付 9.95元\n支付成功\n订单号 WXYZ12345','notification','pdd',s)
 const b=receipt('微信支付\n你向拼多多付款 9.95元','notification','wx',s,now+5000)
 A.equal(a.status,'booked')
 A.equal(b.status,'pending')
 A.match(b.reason,/疑似重复/)
 A.deepEqual(s.inbox,[a,b])
 A.equal(s.records.length,1)
})
test('identical order token prevents a duplicate after the timing window',()=>{
 const s=db()
 const order=C.orderRef('TEST20261212345')
 s.records.push({id:'r1',order,app:'ali',date:'2026-12-25',time:'10:28',book:'daily',type:'out',cents:1070})
 A.equal(receipt('支付成功，支付金额￥10.70\n交易单号 TEST20261212345','screen','ali',s),null)
 A.equal(s.records.length,1)
})
test('a manual voice amount takes priority over quantities, timestamps and card numbers',()=>{
 for(const [line,cents] of [['昨天买了2个鸡蛋花了五元六角',560],['早上买面包八块八',880],['今天午饭25块5',2550],['工资到账一万二千三百四十五元',1234500]]){
  A.equal(C.parse(line,'','voice',now).cents,cents,line)
 }
})
