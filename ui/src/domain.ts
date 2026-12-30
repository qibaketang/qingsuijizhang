export type Kind='out'|'in'|'move'
export type Book={id:string,name:string,budget:number,budgets:Record<string,number>}
export type Account={id:string,book:string,kind:string,name:string,initial:number,note:string}
export type Bill={id:string,book:string,type:Kind,cents:number,discount:number,category:string,account:string,to:string,
  date:string,time:string,merchant:string,note:string,tags:string[],photos:string[],excluded:boolean,noBudget?:boolean,source:string,capturedAt?:number,eventRef?:string,orderType?:string,shopOrder?:string,clocked?:boolean,
  claim?:{received:number,date:string,account:string},app?:string,order?:string,autoId?:string,planId?:string,importKey?:string}
export type Plan=Bill & {start:string,next:string,unit:'day'|'week'|'month'|'year',step:number,end:string,active:boolean}
export type ReceiptChoice={cents:number,type:''|'in'|'out',label:string,merchant:string}
export type Candidate=Bill & {choices?:ReceiptChoice[],dated?:boolean,at:number,reason:string,record:string,channel:string,picked?:boolean,diagnostic?:boolean,review?:boolean,detail?:boolean,pendingId?:string,debtId?:string,status:'pending'|'booked'|'ignored'|'duplicate'|'removed'}
export type Payment={id:string,cents:number,date:string,account:string}
export type Debt={id:string,book:string,name:string,kind:'lend'|'borrow',cents:number,date:string,account:string,payments:Payment[],note:string}
export type Holding={id:string,book:string,name:string,kind:'invest'|'item',cost:number,value:number,date:string,values:{date:string,cents:number}[],note:string}
export type Wish={id:string,book:string,name:string,target:number,saved:number,date:string,done:boolean,note:string}
export type Rule={id:string,type:Kind,book:string,keyword:string,category:string,account:string,app:string}
export type Category={id:string,name:string,type:Kind,icon:string}
export type Auto={enabled:boolean,notifications:boolean,access:boolean,details:boolean,showQuick?:boolean,wxOcr:boolean,wxBlankOcr?:boolean,aliOcr?:boolean,ocr:boolean,watch:boolean,removeShot:boolean,alert:boolean,direct:boolean,
  apps:string[],book:string,account:string,dedup:number,allowIncome:boolean,minCents:number,learn:boolean,ignored:string[]}
export type Settings={name:string,avatar:string,hidden:boolean,weekMonday:boolean,lunar:boolean,theme:string,dismissed:string[],plus:boolean,reminder:boolean,remindAt:string,secure?:boolean,large?:boolean}
export type DB={version:1,lineage:string,updated:number,current:string,books:Book[],records:Bill[],accounts:Account[],debts:Debt[],holdings:Holding[],wishes:Wish[],
  plans:Plan[],rules:Rule[],fixes:Rule[],inbox:Candidate[],categories:Category[],tags:string[],settings:Settings,auto:Auto}
export type Total={income:number,expense:number,balance:number,discount:number}
export type Positions={balances:Record<string,number>,net:number,assets:number,liabilities:number,lend:number,borrow:number,cost:number,value:number,profit:number,items:number,received:number,claimable:number}
export interface Engine {
  apps:[string,string,string,string][]
  id(prefix?:string):string
  orderRef(value:string):string
  initial():DB
  upgrade(db:DB):boolean
  similar(db:DB,p:Candidate,now:number,skip?:string):Candidate|Bill|null
  copy<T>(v:T):T
  find<T extends {id:string}>(list:T[],k:string):T|null
  date(d:Date):string
  time(d:Date):string
  noon(date:string):Date
  plusDays(date:string,n:number):string
  validDate(s:string):boolean
  nextDate(s:string,unit:string,n:number,anchor:string):string
  cents(v:string,negative?:boolean):number|null
  classify(db:DB,text:string,type:Kind,app:string,hour:number,book:string):string
  draft(db:DB,input:string,app:string,channel:string,now:number):Candidate|null
  manualReceipt(db:DB,input:string,channel:'image'|'share',now:number):Candidate|null
  toRecord(p:Partial<Bill>):Bill
  ingest(db:DB,input:string,app:string,channel:string,now:number,preview?:boolean,event?:{hint?:string,ref?:string,diagnostics?:boolean}):Candidate|null
  runPlans(db:DB,now:number):number
  total(rows:Bill[]):Total
  positions(db:DB,book:string,until?:string):Positions
}
declare global { const LedgerCore:Engine }
export const C=LedgerCore
export const today=()=>C.date(new Date())
export const nowTime=()=>C.time(new Date())
export const monthNow=()=>today().slice(0,7)
export const pad=(n:number)=>String(n).padStart(2,'0')
export const monthTitle=(m:string)=>m.slice(0,4)+'年'+Number(m.slice(5,7))+'月'
export const dayTitle=(d:string)=>Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日'
export const relative=(d:string)=>d===today()?'今天':d===C.plusDays(today(),-1)?'昨天':d===C.plusDays(today(),1)?'明天':''
export const weekday=(d:string)=>'周'+'日一二三四五六'[C.noon(d).getDay()]
export function shiftMonth(m:string,n:number) {const d=C.noon(m+'-01'); d.setMonth(d.getMonth()+n);return C.date(d).slice(0,7)}
export const lastDay=(m:string)=>C.plusDays(shiftMonth(m,1)+'-01',-1)
export const money=(n:number,compact=false)=>{
  const v=Math.abs(n),frac=v%100
  return (n<0?'-':'')+Math.floor(v/100).toLocaleString('en-US')+(compact&&!frac?'':'.'+(compact&&frac%10===0?String(frac/10):pad(frac)))
}
export const raw=(n:number)=>money(n,true).replace(/,/g,'')
export const typeName={out:'支出',in:'收入',move:'转账'}
export const book=(db:DB)=>db.books.find(b=>b.id===db.current)!
export const budgetUsed=(rows:Bill[])=>C.total(rows.filter(r=>!r.noBudget)).expense
export const budget=(b:Book,m:string)=>b.budgets[m]??b.budget
export const inBook=<T extends {book:string}>(rows:T[],current:string)=>rows.filter(r=>r.book===current)
export const accName=(db:DB,id:string)=>db.accounts.find(a=>a.id===id)?.name||'不关联账户'
export const dateSort=(a:Bill,b:Bill)=>(b.date+b.time).localeCompare(a.date+a.time)
export function rowsFor(db:DB,start='',end='9999',current=db.current) {
  return db.records.filter(r=>r.book===current&&r.date>=start&&r.date<=end).reverse().sort(dateSort)
}
export function group<T>(rows:T[],of:(v:T)=>string){
  const g:Record<string,T[]>=Object.create(null)
  for(const r of rows)(g[of(r)]??=[]).push(r)
  return g
}
export function upsert<T extends {id:string}>(list:T[],v:T) {
  const i=list.findIndex(x=>x.id===v.id)
  if(i<0)list.push(v);else list[i]=v
}
export function newBill(db:DB,date=today(),type:Kind='out'):Bill {
  return C.toRecord({book:db.current,type,cents:0,category:type==='move'?'账户转账':db.categories.find(c=>c.type===type)?.name||'其他',date,time:nowTime()})
}
export function deleteBill(s:DB,id:string) {
  s.records=s.records.filter(r=>r.id!==id)
  s.inbox.filter(r=>r.record===id).forEach(i=>{i.status='removed';i.record='';i.reason='关联账单已删除'})
}
export function saveBill(s:DB,r:Bill,candidate='') {
  if(!C.find(s.books,r.book))throw Error('账本不存在')
  if(!Number.isSafeInteger(r.cents)||r.cents<=0||!C.validDate(r.date)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time))throw Error('请检查金额和时间')
  if(r.type==='move'&&(!r.to||!r.account||r.account===r.to))throw Error('请选择两个不同的账户')
  if(r.account&&C.find(s.accounts,r.account)?.book!==r.book||r.to&&C.find(s.accounts,r.to)?.book!==r.book)throw Error('请选择当前账本的账户')
  if(r.claim&&r.claim.received>r.cents)throw Error('报销金额超过了本笔支出')
  if(candidate){
    const p=C.find(s.inbox,candidate)
    if(!p||p.status==='booked')throw Error('这条记录已经处理')
    r.autoId=candidate
    if(s.auto.learn&&p.merchant&&(p.category!==r.category||p.account!==r.account)&&r.type!=='move'){
      const existing=s.fixes.find(f=>f.book===r.book&&f.keyword===p.merchant&&f.type===r.type)
      upsert(s.fixes,{id:existing?.id||C.id(),book:r.book,keyword:p.merchant,type:r.type,category:r.category,account:r.account,app:p.app||''})
    }
    p.status='booked';p.record=r.id;p.reason=''
  }
  upsert(s.records,r)
  // Both the entry editor and the receipt sheet use this path. Keep the same
  // receipt identity when correcting a booking later, including from the inbox.
  const source=r.autoId&&C.find(s.inbox,r.autoId)
  if(source&&source.status==='booked'&&source.record===r.id){
    Object.assign(source,{book:r.book,type:r.type,cents:r.cents,discount:r.discount,category:r.category,
      account:r.account,to:r.to,merchant:r.merchant,note:r.note,date:r.date,time:r.time,
      excluded:r.excluded,noBudget:!!r.noBudget,tags:[...r.tags],photos:[]})
  }
  for(const tag of r.tags)if(!s.tags.includes(tag))s.tags.push(tag)
}
export function demo() {
  const d=C.initial()
  d.settings.name='青穗'
  d.books[0].budget=200000
  d.tags=['日常','工作日','周末']
  const day=today()
  const rows:[number,string,number,string,string,number?][]=[
    [-4,'08:14',650,'食品餐饮-早餐','街角早餐铺'],[-4,'12:20',2000,'食品餐饮-午餐','小满食堂'],[-4,'18:30',2920,'食品餐饮-晚餐','云吞小馆'],[-4,'19:35',1985,'购物消费','便民超市'],
    [-3,'08:40',1100,'食品餐饮-早餐','面包房'],[-3,'12:10',2250,'食品餐饮-午餐','小满食堂'],[-3,'16:25',3670,'居家生活-水电燃气','生活缴费'],[-3,'18:22',4570,'食品餐饮-晚餐','江南小厨'],[-3,'20:22',5500,'购物消费-服饰鞋包','棉麻小店'],
    [-2,'08:02',500,'其他-手续费','快递服务费'],[-2,'12:14',1690,'食品餐饮-午餐','食堂'],[-2,'17:40',427,'其他','快递寄件'],[-2,'19:20',2854,'食品餐饮-晚餐','一碗面'],
    [-1,'07:35',400,'食品餐饮-早餐','江南食堂'],[-1,'09:32',228,'食品餐饮-生鲜食品','小巷生鲜店',200],[-1,'12:40',990,'购物消费','美团'],[-1,'15:10',1100,'购物消费','街角便利店'],[-1,'18:25',4200,'食品餐饮-晚餐','贝壳餐饮店'],
    [0,'11:15',399,'购物消费-日常家居','双头竹棒棉签 · 205 支装']
  ]
  for(const [offset,time,cents,category,merchant,discount=0] of rows)d.records.push({...newBill(d,C.plusDays(day,Math.max(offset,1-Number(day.slice(-2))))),time,cents,category,merchant,discount,source:offset===0?'拼多多':'微信'})
  return d
}
export function allPhotos(db:DB){return Array.from(new Set([...db.records.flatMap(r=>r.photos),db.settings.avatar].filter(Boolean)))}
export function validate(input:unknown):DB {
  const s=input as DB
  function valid(cond:unknown,message='备份格式不正确或版本不兼容'):asserts cond{if(!cond)throw Error(message)}
  const txt=(v:unknown,limit=2048)=>typeof v==='string'&&v.length<=limit
  const key=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,90}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v)
  const val=(v:unknown,neg=false)=>typeof v==='number'&&Number.isSafeInteger(v)&&Math.abs(v)<1e13&&(neg||v>=0)
  const date=(v:string)=>C.validDate(v)
  const arr=(v:unknown)=>Array.isArray(v)&&v.length<200001
  valid(s&&s.version===1&&key(s.lineage)&&s.settings&&s.auto)
  for(const list of [s.books,s.accounts,s.records,s.plans,s.debts,s.holdings,s.wishes,s.categories,s.rules,s.fixes,s.inbox]){
    valid(arr(list))
    const ids=new Set()
    for(const it of list){valid(it&&key(it.id)&&!ids.has(it.id));ids.add(it.id)}
  }
  valid(arr(s.tags)&&s.tags.every(t=>txt(t,80))&&arr(s.settings.dismissed)&&arr(s.auto.apps)&&arr(s.auto.ignored)&&s.auto.ignored.every(x=>txt(x)))
  valid(txt(s.settings.name)&&txt(s.settings.avatar)&&txt(s.settings.theme)&&txt(s.settings.remindAt)&&val(s.auto.minCents)&&val(s.auto.dedup))
  valid(s.books.length>0&&s.books.some(b=>b.id===s.current))
  const books=new Set(s.books.map(b=>b.id))
  const acc=(v:string,b:string)=>v===''||s.accounts.some(a=>a.id===v&&a.book===b)
  for(const b of s.books)valid(txt(b.name)&&val(b.budget)&&b.budgets&&typeof b.budgets==='object'&&Object.values(b.budgets).every(v=>val(v)))
  for(const a of s.accounts)valid(txt(a.name)&&txt(a.kind)&&val(a.initial,true)&&books.has(a.book))
  for(const c of s.categories)valid(txt(c.name)&&txt(c.icon)&&['out','in'].includes(c.type))
  for(const rule of [...s.rules,...s.fixes])valid(txt(rule.keyword)&&txt(rule.category)&&txt(rule.app)&&txt(rule.account))
  for(const r of [...s.records,...s.plans,...s.inbox]){
    valid(books.has(r.book)&&val(r.cents)&&r.cents>0&&val(r.discount)&&['in','out','move'].includes(r.type)&&txt(r.category)&&date(r.date)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time))
    valid(txt(r.note)&&txt(r.merchant)&&txt(r.source)&&arr(r.tags)&&r.tags.every(t=>txt(t,80))&&arr(r.photos)&&r.photos.every(key))
    valid(acc(r.account,r.book)&&acc(r.to,r.book))
    if(r.claim)valid(val(r.claim.received)&&r.claim.received<=r.cents&&acc(r.claim.account,r.book)&&date(r.claim.date))
  }
  for(const i of s.inbox)valid(txt(i.reason)&&txt(i.channel)&&Number.isFinite(i.at)&&['pending','booked','duplicate','ignored','removed'].includes(i.status))
  for(const p of s.plans)valid(date(p.start)&&date(p.next)&&(!p.end||date(p.end))&&val(p.step)&&p.step>0&&p.step<=365&&['day','week','month','year'].includes(p.unit))
  for(const d of s.debts)valid(books.has(d.book)&&txt(d.name)&&txt(d.note)&&val(d.cents)&&date(d.date)&&acc(d.account,d.book)&&arr(d.payments)&&d.payments.every(p=>val(p.cents)&&date(p.date)&&acc(p.account,d.book)))
  for(const h of s.holdings)valid(books.has(h.book)&&txt(h.name)&&txt(h.note)&&val(h.value)&&val(h.cost)&&date(h.date)&&arr(h.values)&&h.values.every(v=>date(v.date)&&val(v.cents)))
  for(const w of s.wishes)valid(books.has(w.book)&&txt(w.name)&&txt(w.note)&&val(w.target)&&val(w.saved)&&(!w.date||date(w.date)))
  valid(!s.settings.avatar||key(s.settings.avatar))
  return s
}
