import React,{useRef,useState} from 'react'
import {ArrowRightLeft,ArrowUpRight,Banknote,Blocks,BookMarked,Box,ChevronRight,CircleDollarSign,CirclePlus,CreditCard,EllipsisVertical,Eye,EyeOff,HandCoins,Landmark,Package,Plus,ReceiptText,Settings2,TrendingUp,Wallet,WalletCards} from 'lucide-react'
import {C,accName,Account,Bill,book,DB,Debt,Holding,inBook,money,newBill,raw,rowsFor,today,upsert} from './domain'
import {change,current,toast,useDB} from './platform'
import {useBooks} from './Dashboard'
import {Garden} from './art'
import {AccountSelect,BillList,Card,DeleteButton,Empty,Fab,Field,Hint,IconButton,MoneyInput,More,Page,Primary,Progress,Row,Save,Seg,SummaryLine,SwitchRow,useNav} from './ui'
const accountTypes=['现金','微信','支付宝','储蓄卡','信用卡','电子钱包','其他']
function AccountIcon({kind}:{kind:string}){
  const Icon=kind==='现金'?Banknote:kind==='信用卡'?CreditCard:kind==='储蓄卡'?Landmark:Wallet
  return <span className="badge-icon"><Icon size={22}/></span>
}
export function Assets(){
  const db=useDB(),nav=useNav(),books=useBooks()
  const pos=C.positions(db,db.current),accounts=inBook(db.accounts,db.current),hidden=db.settings.hidden
  const fmt=(n:number)=>hidden?'••••':money(n)
  const start=useRef<number|null>(null)
  const mask=()=>change(s=>{s.settings.hidden=!s.settings.hidden})
  const add=()=>nav.go('accountEdit',{})
  const more=()=>nav.menu('资产选项',[
    {label:'新增账户',icon:CirclePlus,act:add},
    {label:'账户间转账',icon:ArrowRightLeft,act:()=>nav.go('edit',{type:'move'})},
    {label:'物品资产',icon:Box,act:()=>nav.go('holding',{kind:'item'})},
    {label:'切换账本',sub:'当前 · '+book(db).name,icon:BookMarked,act:books},
    {label:'查看资产走势',icon:TrendingUp,act:()=>nav.setTab('stats')}
  ])
  return <>
    <main className="tab-main scroll assets" onTouchStart={e=>{start.current=e.currentTarget.scrollTop===0?e.touches[0].clientY:null}}
      onTouchEnd={e=>{if(start.current!==null&&e.changedTouches[0].clientY-start.current>72&&!hidden)mask();start.current=null}}>
      <Hint id="privacy">下拉可隐藏资产，右上角可按账本切换账户</Hint>
      <Hint id="items" click={()=>nav.go('holding',{kind:'item'})}>试试记录你的物品资产，跟踪它们的现值</Hint>
      <section className={'cover asset-cover'+([pos.net,pos.assets,pos.liabilities].some(n=>fmt(n).length>9)?' long-amounts':'')}><Garden variant="asset"/>
        <div className="asset-net"><button aria-label={hidden?'显示资产':'隐藏资产'} onClick={mask}>净资产(元){hidden?<EyeOff size={17}/>:<Eye size={17}/>}</button><strong>{fmt(pos.net)}</strong></div>
        <div className="asset-split"><span>总资产 <b>{fmt(pos.assets)}</b></span><span>负资产 <b>{fmt(pos.liabilities)}</b></span></div>
        <More onClick={more}/>
      </section>
      <div className="asset-tiles">
        <button onClick={()=>nav.go('claims')}><strong>报销</strong><small>可报 <b>{fmt(pos.claimable)}</b></small><small>已报 <b>{fmt(pos.received)}</b></small></button>
        <button onClick={()=>nav.go('debts')}><strong>债务</strong><small>应付 <b className="expense">{fmt(pos.borrow)}</b></small><small>应收 <b className="income">{fmt(pos.lend)}</b></small></button>
        <button onClick={()=>nav.go('holding',{kind:'invest'})}><strong>理财</strong><small>总额 <b>{fmt(pos.value)}</b></small><small>盈亏 <b className={pos.profit<0?'expense':'income'}>{fmt(pos.profit)}</b></small></button>
      </div>
      {inBook(db.holdings,db.current).some(h=>h.kind==='item')&&<Card><Row label="物品资产" icon={Box} aside={fmt(pos.items)} onClick={()=>nav.go('holding',{kind:'item'})}/></Card>}
      {accounts.length?<><div className="split section-title"><h2>我的账户</h2><button className="text-action" onClick={()=>nav.go('edit',{type:'move'})}><ArrowRightLeft size={16}/> 转账</button></div>
        <Card>{accounts.map(a=><Row key={a.id} label={<span className="inline-control"><AccountIcon kind={a.kind}/>{a.name}</span>} aside={<b className={pos.balances[a.id]<0?'expense':''}>{fmt(pos.balances[a.id])}</b>} onClick={()=>nav.go('account',{id:a.id})}/>)}</Card></>:
        <Empty small={false} title="你还没有任何账户" sub={<>点击右下角新增按钮添加你的<br/>第一个账户</>}/>}
    </main><Fab action={add} label="新增账户" icon={Plus}/>
  </>
}
export function AccountDetail({id}:{id:string}){
  const db=useDB(),nav=useNav(),a=C.find(db.accounts,id)
  if(!a)return <Page title="账户"><Empty title="此账户已删除"/></Page>
  const pos=C.positions(db,a.book)
  const rows=rowsFor(db,'','9999',a.book).filter(r=>r.account===id||r.to===id)
  const hidden=db.settings.hidden
  const related=db.debts.filter(d=>d.account===id||d.payments.some(p=>p.account===id))
  const claims=db.records.filter(r=>r.claim?.account===id&&r.claim.received)
  return <Page title={a.name} action={<Save label="编辑" onClick={()=>nav.go('accountEdit',{id})}/>}
    footer={<div className="footer-actions"><button className="soft-btn" onClick={()=>nav.go('edit',{draft:{type:'move',account:id,category:'账户转账'}})}>转账</button>
      <Primary onClick={()=>nav.go('edit',{draft:{account:id}})}>记一笔</Primary></div>}>
    <Card cls="padded budget-box"><small>{a.kind} · 当前余额</small><h2>{hidden?'••••':money(pos.balances[id])}</h2><p>初始余额 {hidden?'••••':money(a.initial)}</p>{a.note&&<p>{a.note}</p>}</Card>
    {(!!related.length||!!claims.length)&&<Card title="其他余额变动">{related.map(d=><Row key={d.id} label={d.name+' · '+(d.kind==='lend'?'借出':'借入')} sub={d.date+' · 含还款'} onClick={()=>nav.go('debtEdit',{id:d.id})} aside={hidden?'••••':money(((d.account===id?d.cents:0)-d.payments.reduce((sum,p)=>sum+(p.account===id?p.cents:0),0))*(d.kind==='lend'?-1:1))}/>)}
      {claims.map(r=><Row key={r.id} label={'报销 · '+r.category} sub={r.claim!.date} aside={hidden?'••••':money(r.claim!.received)} onClick={()=>nav.go('claimEdit',{id:r.id})}/>)}</Card>}
    <BillList rows={rows} hidden={hidden} empty="这个账户还没有账单"/>
  </Page>
}
export function AccountEditor({p}:{p:any}){
  const nav=useNav(),db=useDB(),orig=C.find(db.accounts,p.id)
  const [name,N]=useState(orig?.name||''),[kind,K]=useState(orig?.kind||'现金'),[val,V]=useState(orig?raw(orig.initial):''),[note,T]=useState(orig?.note||'')
  const b=orig?.book||p.book||db.current
  function save(){
    const initial=C.cents(val||'0',true),title=name.trim()||kind
    if(initial===null)return toast('请输入正确的初始余额')
    if(db.accounts.some(a=>a.book===b&&a.id!==orig?.id&&a.name===title))return toast('已有同名账户')
    const data={id:orig?.id||C.id('a'),name:title,kind,book:b,initial,note}
    if(change(s=>upsert(s.accounts,data),'账户已保存'))nav.back()
  }
  async function del(){
    if(!orig)return
    const used=(s:DB)=>[...s.records,...s.plans].some(r=>r.account===p.id||r.to===p.id||r.claim?.account===p.id)||s.debts.some(d=>d.account===p.id||d.payments.some(pm=>pm.account===p.id))
    if(used(db))return toast('账户仍有关联账单、债务或计划，请先移除关联')
    if(await nav.ask('删除账户？','仅删除空账户「'+orig.name+'」。','删除',true)&&change(s=>{
      if(used(s))throw Error('已有新关联，请重新核对')
      s.accounts=s.accounts.filter(a=>a.id!==p.id)
      if(s.auto.account===p.id)s.auto.account=''
      for(const r of [...s.rules,...s.fixes,...s.inbox])if(r.account===p.id)r.account=''
    },'账户已删除'))nav.back(2)
  }
  return <Page title={orig?'编辑账户':'新增账户'} footer={<Primary onClick={save}>保存账户</Primary>}>
    <Card title="账户类型"><div className="chips padded">{accountTypes.map(k=><button className={kind===k?'chosen':''} key={k} onClick={()=>K(k)}>{k}</button>)}</div></Card>
    <Card>
      <Field label="账户名称"><input value={name} placeholder={kind} maxLength={28} onChange={e=>N(e.target.value)}/></Field>
      <Field label="初始余额"><MoneyInput value={val} set={V} signed/></Field>
      <Field label="所属账本"><span>{C.find(db.books,b)?.name}</span></Field>
      <Field label="备注"><input value={note} maxLength={160} placeholder="选填" onChange={e=>T(e.target.value)}/></Field>
      <SwitchRow label="初始余额为负债" on={val.startsWith('-')} change={v=>V((v?'-':'')+val.replace('-',''))}/>
    </Card>
    <p className="footnote">初始余额是记第一笔账之前的金额。信用卡欠款可填负数，交易会在此基础上增减。</p>
    {orig&&<DeleteButton onClick={del}>删除账户</DeleteButton>}
  </Page>
}
export function Claims(){
  const db=useDB(),nav=useNav(),[mode,M]=useState<'pending'|'done'|'all'>('pending')
  const rows=rowsFor(db).filter(r=>r.type==='out'&&(mode==='all'||r.claim&&(mode==='pending'?r.claim.received<r.cents:r.claim.received===r.cents)))
  return <Page title="报销" action={<IconButton label="新增报销支出" icon={Plus} onClick={()=>nav.go('edit',{draft:{claim:{received:0,date:today(),account:''}}})}/>}>
    <Seg items={[['pending','可报销'],['done','已报销'],['all','全部支出']]} value={mode} pick={M} cls="large"/>
    <p className="footnote">在「全部支出」里选择账单即可登记报销。到账会增加所选账户余额，保留原始支出统计。</p>
    {rows.length?<Card>{rows.map(r=><Row key={r.id} label={r.merchant||r.category} sub={r.date+' · '+money(r.cents)} aside={r.claim?'已报 '+money(r.claim.received):'设为报销'} onClick={()=>nav.go('claimEdit',{id:r.id})}/>)}</Card>:<Empty icon={ReceiptText} title="这里还没有账单" action={()=>M('all')} label="选择支出"/>}
  </Page>
}
export function ClaimEditor({id}:{id:string}){
  const db=useDB(),nav=useNav(),row=C.find(db.records,id)!
  const [val,V]=useState(row.claim?.received?raw(row.claim.received):''),[date,D]=useState(row.claim?.received?row.claim.date:today()),[acc,A]=useState(row.claim?.account||row.account)
  function save(remove=false){
    const n=C.cents(val||'0')
    if(!remove&&(n===null||n>row.cents||!C.validDate(date)||date<row.date))return toast('请核对报销金额和到账日期')
    if(change(s=>{const r=C.find(s.records,id)!;if(remove)delete r.claim;else r.claim={account:acc,date,received:n!}},'报销状态已更新'))nav.back()
  }
  return <Page title="报销登记" footer={<Primary onClick={()=>save()}>保存</Primary>}>
    <Card><Row label={row.merchant||row.category} sub={row.date} aside={money(row.cents)}/>
      <Field label="累计已报"><MoneyInput value={val} set={V} placeholder="未报销填 0"/></Field>
      <Field label="到账账户"><AccountSelect value={acc} set={A} book={row.book}/></Field>
      <Field label="到账日期"><input type="date" value={date} onChange={e=>D(e.target.value)}/></Field>
    </Card><button className="soft-btn" onClick={()=>V(raw(row.cents))}>全额报销</button>
    {row.claim&&<DeleteButton onClick={async()=>{if(await nav.ask('取消报销？','会撤销已计入关联账户的报销款。','取消报销',true))save(true)}}>取消报销</DeleteButton>}
  </Page>
}
const unpaid=(d:Debt)=>d.cents-d.payments.reduce((n,p)=>n+p.cents,0)
export function Debts(){
  const db=useDB(),nav=useNav(),list=inBook(db.debts,db.current)
  const [mode,M]=useState<'open'|'closed'>('open'),rows=list.filter(d=>(mode==='closed')===(unpaid(d)===0))
  const add=()=>nav.go('debtEdit',{})
  return <Page title="债务管理" footer={<Primary onClick={add} icon={Plus}>新增借贷</Primary>}>
    <Seg items={[['open','未结清'],['closed','已结清']]} value={mode} pick={M} cls="large"/>
    {rows.length?<Card>{rows.map(d=><Row label={d.name} key={d.id} sub={d.date+' · '+(d.kind==='lend'?'借出 ':'借入 ')+money(d.cents)}
      aside={<span className={d.kind==='lend'?'income':'expense'}>{d.kind==='lend'?'应收 ':'应付 '}{money(unpaid(d))}</span>} onClick={()=>nav.go('debtEdit',{id:d.id})}/>)}</Card>:<Empty title="还没有这类借贷" icon={HandCoins}/>}
    <p className="footnote">借出计入应收，借入计入负债。关联账户后自动更新余额，本金和还款不计入日常收支。</p>
  </Page>
}
export function DebtEditor({p}:{p:any}){
  const nav=useNav(),db=useDB(),old=C.find(db.debts,p.id)
  const [d,S]=useState<Debt>(()=>C.copy(old||{id:C.id('d'),book:db.current,kind:'lend',name:'',cents:0,date:today(),account:'',payments:[],note:''} as Debt))
  const [val,V]=useState(old?raw(d.cents):''),[amount,M]=useState(''),[date,D]=useState(today),[acc,A]=useState(d.account)
  const update=(patch:Partial<Debt>)=>S({...d,...patch})
  const rest=unpaid({...d,cents:C.cents(val)||0})
  function save(){
    const cents=C.cents(val)
    if(!cents||!d.name.trim()||!C.validDate(d.date)||rest<0||d.payments.some(pm=>pm.date<d.date))return toast('请核对借款人、金额和还款日期')
    if(amount)return toast('请先点“加入还款记录”或清空待录入金额')
    if(change(s=>upsert(s.debts,{...d,cents}),'借贷已保存'))nav.back()
  }
  function pay(){
    const cents=C.cents(amount)
    if(!cents||cents>rest||!C.validDate(date)||date<d.date)return toast('还款金额或日期不正确')
    update({payments:[...d.payments,{id:C.id(),cents,date,account:acc}]});M('')
  }
  return <Page title={old?'借贷与还款':'新增借贷'} footer={<Primary onClick={save}>保存全部变动</Primary>}>
    <Seg items={[['lend','我借出'],['borrow','我借入']]} value={d.kind} pick={kind=>update({kind})} cls="large"/>
    <Card>
      <Field label="对方姓名"><input value={d.name} placeholder="必填" maxLength={48} onChange={e=>update({name:e.target.value})}/></Field>
      <Field label="借贷金额"><MoneyInput value={val} set={V}/></Field>
      <Field label="日期"><input type="date" value={d.date} onChange={e=>update({date:e.target.value})}/></Field>
      <Field label="关联账户"><AccountSelect value={d.account} set={account=>update({account})} book={d.book}/></Field>
      <Field label="备注"><input value={d.note} maxLength={160} onChange={e=>update({note:e.target.value})} placeholder="选填"/></Field>
    </Card>
    {d.payments.length>0&&<Card title="还款记录">{d.payments.map(pm=><Row key={pm.id} label={money(pm.cents)} sub={pm.date+' · '+accName(db,pm.account)} aside={<button className="expense" onClick={async()=>{if(await nav.ask('移除这次还款？','保存变动后将恢复相应的应收或应付金额。','移除',true))update({payments:d.payments.filter(x=>x.id!==pm.id)})}}>移除</button>}/>)}</Card>}
    {rest>0&&<Card title={'待还 '+money(rest)+' 元'}>
      <Field label="本次还款"><MoneyInput value={amount} set={M}/></Field><Field label="还款日期"><input type="date" value={date} onChange={e=>D(e.target.value)}/></Field>
      <Field label="还款账户"><AccountSelect value={acc} set={A} book={d.book}/></Field>
      <div className="split padded"><button className="text-action" onClick={()=>M(raw(rest))}>全部还清</button><button className="soft-btn" onClick={pay}>加入还款记录</button></div>
    </Card>}
    {old&&<DeleteButton onClick={async()=>{if(await nav.ask('删除借贷？','关联账户的本金及还款变动也会撤销。','删除',true)&&change(s=>{s.debts=s.debts.filter(x=>x.id!==p.id);s.inbox.filter(i=>i.debtId===p.id).forEach(i=>{delete i.debtId;i.status='removed';i.reason='关联借贷已删除'})}))nav.back()}}>删除借贷</DeleteButton>}
  </Page>
}
export function Holdings({kind}:{kind:Holding['kind']}){
  const db=useDB(),nav=useNav(),list=inBook(db.holdings,db.current).filter(h=>h.kind===kind)
  const invest=kind==='invest',title=invest?'理财':'物品资产',value=list.reduce((n,r)=>n+r.value,0),gain=value-list.reduce((n,r)=>n+r.cost,0)
  return <Page title={title} footer={<Primary icon={Plus} onClick={()=>nav.go('holdingEdit',{kind})}>添加{title}</Primary>}>
    <Card cls="padded budget-box"><small>{title}总额</small><h2>{money(value)}</h2><p>{invest?'累计盈亏':'价值变动'}　<span className={gain>=0?'income':'expense'}>{money(gain)}</span></p></Card>
    {list.length?<Card>{list.map(h=><Row key={h.id} label={h.name} sub={h.date+' · 成本 '+money(h.cost)} aside={money(h.value)} onClick={()=>nav.go('holdingEdit',{kind,id:h.id})}/>)}</Card>:<Empty icon={invest?TrendingUp:Box} title={'还没有'+title}/>}
    <p className="footnote">单独登记的{title}按现值计入净资产。请避免与账户余额重复登记。</p>
  </Page>
}
export function HoldingEditor({p}:{p:any}){
  const db=useDB(),nav=useNav(),old=C.find(db.holdings,p.id)
  const [name,N]=useState(old?.name||''),[cost,K]=useState(old?raw(old.cost):''),[value,V]=useState(old?raw(old.value):''),[date,D]=useState(old?.date||today()),[note,T]=useState(old?.note||'')
  function save(){
    const c=C.cents(cost),v=C.cents(value||cost)
    if(!name.trim()||c===null||v===null||!C.validDate(date)||date>today())return toast('请填写名称、正确金额及持有日期')
    const values=(old?.values||[]).filter(x=>x.date>=date&&x.date!==today())
    values.push({date:today(),cents:v})
    if(change(s=>upsert(s.holdings,{id:old?.id||C.id(),book:db.current,kind:p.kind,name:name.trim(),cost:c,value:v,date,note,values}),'已保存现值'))nav.back()
  }
  return <Page title={(old?'编辑':'新增')+(p.kind==='invest'?'理财':'物品资产')} footer={<Primary onClick={save}>保存</Primary>}>
    <Card><Field label="名称"><input value={name} placeholder="必填" maxLength={60} onChange={e=>N(e.target.value)}/></Field>
      <Field label="持有日期"><input type="date" value={date} max={today()} onChange={e=>D(e.target.value)}/></Field>
      <Field label="成本"><MoneyInput value={cost} set={K}/></Field>
      <Field label="当前价值"><MoneyInput value={value} set={V} placeholder="留空与成本相同"/></Field>
      <Field label="备注"><input value={note} placeholder="选填" maxLength={160} onChange={e=>T(e.target.value)}/></Field>
    </Card>
    {old&&<><Card title="估值记录">{old.values.map(v=><Row key={v.date} label={v.date} aside={money(v.cents)}/>)}</Card>
      <DeleteButton onClick={async()=>{if(await nav.ask('删除这项资产？','相应估值记录将一并移除。','删除',true)&&change(s=>{s.holdings=s.holdings.filter(h=>h.id!==p.id)}))nav.back()}}>删除资产</DeleteButton></>}
  </Page>
}
