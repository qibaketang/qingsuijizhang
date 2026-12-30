import React,{useEffect,useRef,useState} from 'react'
import {ArrowRightLeft,CalendarDays,ChevronLeft,ChevronRight,Check,ChevronDown,Ellipsis,HandCoins,Leaf,Paperclip,Plus,ReceiptText,Ticket,WalletCards,X} from 'lucide-react'
import {C,Bill,Candidate,Category,Kind,accName,dayTitle,lastDay,money,monthTitle,pad,raw,relative,shiftMonth,today,weekday} from './domain'
import {change,choosePhoto,native,photo,problem,reviewHost,toast,useDB} from './platform'
import {CatIcon,useNav} from './ui'
import {confirmReceipt,matchReceipt,sameOrder} from './confirmReceipt'
import {choosePrice,ReceiptChoices} from './ReceiptChoices'
import './review.css'

const parents=['其他','购物消费','食品餐饮','交通出行','文化娱乐','居家生活','教育学习','人情往来','医疗健康']
const utilities=['话费宽带','电费','水费','燃气费','物业费','房租还贷','车位费','家政清洁']
const order=(names:string[],s:string)=>names.includes(s)?names.indexOf(s):99
const modes=[['out','支出'],['in','收入'],['move','转账'],['debt','债务'],['refund','退款'],['claim','报销']] as const
type Mode=typeof modes[number][0]
function ReceiptCategories({kind,name,pick}:{kind:Kind,name:string,pick:(v:string)=>void}){
  const db=useDB(),nav=useNav(),parent=name.split('-')[0]
  const choices=db.categories.filter(c=>c.type===kind)
  const roots=choices.filter(c=>!c.name.includes('-')).sort((a,b)=>order(parents,a.name)-order(parents,b.name))
  const childName=(c:Category)=>c.name.slice(parent.length+1)
  const subs=choices.filter(c=>c.name.startsWith(parent+'-')).sort((a,b)=>order(utilities,childName(a))-order(utilities,childName(b)))
  const lines:Category[][]=[]
  for(let i=0;i<roots.length;i+=6)lines.push(roots.slice(i,i+6))
  const shown=parent==='居家生活'?subs.filter(c=>utilities.includes(childName(c))||c.name===name):subs
  const more=subs.filter(c=>!shown.includes(c))
  if(!roots.length)return <div className="rs-default">{name}</div>
  return <div className="rs-cats">{lines.map((line,i)=><React.Fragment key={i}>
    <div className="rs-grid">{line.map(c=><button key={c.id} aria-pressed={c.name===parent} onClick={()=>pick(c.name)}><span>
      <CatIcon name={c.name} size={19}/>{choices.some(sub=>sub.name.startsWith(c.name+'-'))&&<i><Ellipsis size={8} strokeWidth={4}/></i>}</span>
      <small>{c.name}</small></button>)}</div>
    {line.some(c=>c.name===parent)&&!!subs.length&&<div className="rs-grid rs-subs">
      {shown.map(c=><button key={c.id} aria-pressed={name===c.name} onClick={()=>pick(c.name)}>
        <span><CatIcon name={c.name} size={16}/></span><small>{childName(c)}</small></button>)}
      {!!more.length&&<button onClick={()=>nav.menu(parent,more.map(c=>({label:childName(c),act:()=>pick(c.name)})))}><span><Ellipsis size={16}/></span><small>更多</small></button>}
    </div>}
  </React.Fragment>)}</div>
}

function When({date,time,done}:{date:string,time:string,done:(date:string,time:string)=>void}){
  const [selected,S]=useState(date),[month,M]=useState(date.slice(0,7)),[hour,H]=useState(time.slice(0,2)),[minute,N]=useState(time.slice(3))
  const offset=(C.noon(month+'-01').getDay()+6)%7
  const cells=Array.from({length:Number(lastDay(month).slice(-2))},(_,i)=>month+'-'+pad(i+1))
  async function save(){
    if(!/^\d{1,2}$/.test(hour)||+hour>23||!/^\d{1,2}$/.test(minute)||+minute>59||!C.validDate(selected))return toast('请检查日期和时间')
    done(selected,pad(+hour)+':'+pad(+minute))
  }
  return <div className="rs-calendar">
    <div className="split"><button aria-label="上个月" disabled={month<='1900-01'} onClick={()=>M(shiftMonth(month,-1))}><ChevronLeft size={20}/></button>
      <strong>{monthTitle(month)}</strong><button aria-label="下个月" disabled={month>='2199-12'} onClick={()=>M(shiftMonth(month,1))}><ChevronRight size={20}/></button></div>
    <div className="rs-days">{'一二三四五六日'.split('').map(w=><small key={w}>{w}</small>)}
      {cells.map((v,i)=><button key={v} aria-pressed={v===selected} style={i===0?{gridColumnStart:offset+1}:{}} onClick={()=>S(v)}>{i+1}</button>)}</div>
    <div className="rs-clock"><button onClick={()=>{S(today());M(today().slice(0,7))}}>今天</button>
      <label><input aria-label="时" inputMode="numeric" value={hour} onFocus={e=>e.target.select()} maxLength={2} onChange={e=>H(e.target.value)}/><span>:</span>
      <input aria-label="分" inputMode="numeric" value={minute} onFocus={e=>e.target.select()} maxLength={2} onChange={e=>N(e.target.value)}/></label>
      <button onClick={save}>确定时间</button></div>
  </div>
}
export function ReviewSheet({proposal:p,trial=false}:{proposal:Candidate,trial?:boolean}){
  const db=useDB(),nav=useNav()
  const [r,R]=useState<Bill>(()=>C.toRecord(p)),[mode,M]=useState<Mode>(p.type==='in'&&p.category.endsWith('-退款')?'refund':p.type)
  useEffect(()=>{
    if(!reviewHost)return
    const frame=requestAnimationFrame(()=>native('ready'))
    return ()=>cancelAnimationFrame(frame)
  },[])
  const [debt,D]=useState<'lend'|'borrow'>(p.type==='in'?'borrow':'lend')
  const [calendar,K]=useState(false),[addingPhoto,P]=useState(false)
  const locking=useRef(false),area=useRef<HTMLDivElement>(null)
  const patch=(values:Partial<Bill>)=>{showIssue('');R(last=>({...last,...values}))}
  const kind:Kind=mode==='debt'?(debt==='lend'?'out':'in'):mode==='claim'?'out':mode==='refund'?'in':mode
  const isDebt=mode==='debt',isMove=mode==='move',isOut=kind==='out'&&!isDebt
  const bookName=C.find(db.books,r.book)?.name||'选择账本'
  const [issue,showIssue]=useState('')
  const match=matchReceipt(db,p,{...r,type:kind})
  const exact=sameOrder(p,match.existing)
  const possible=!trial&&p.picked&&match.booked&&!exact
  const blocked=!trial&&match.booked&&!possible
  const dateLabel=relative(r.date)||(r.date.slice(0,4)===today().slice(0,4)?dayTitle(r.date):r.date)
  function close(saved=false){
    if(reviewHost)native('closeReview',{saved})
    else nav.back()
  }
  useEffect(()=>{
    if(!calendar)return
    const back=window.goBack
    window.goBack=()=>{K(false);return true}
    return ()=>{window.goBack=back}
  },[calendar])
  function select(next:Mode){
    const type=next==='in'||next==='refund'?'in':next==='move'?'move':'out'
    M(next);K(false)
    let category=next==='refund'?'其他收入-退款':next==='move'?'账户转账':r.category
    if(next!=='move'&&next!=='debt'&&next!=='refund'&&!db.categories.some(c=>c.type===type&&c.name===category)){
      category=type===p.type?p.category:C.classify(db,r.merchant+' '+r.note,type,p.app||'',+r.time.slice(0,2),r.book)
    }
    patch({category})
    area.current?.scrollTo({top:0})
  }
  function book(){
    nav.menu('选择账本',db.books.map(b=>({label:b.name,checked:r.book===b.id,act:()=>{if(r.book!==b.id)patch({book:b.id,account:'',to:''})}})))
  }
  function account(to=false){
    const value=to?r.to:r.account
    const options=db.accounts.filter(a=>a.book===r.book&&(!isMove||a.id!==(to?r.account:r.to)))
    nav.menu(isMove?(to?'转入账户':'转出账户'):'选择账户',[
      ...(!isMove?[{label:'无账户',sub:options.length?undefined:'可在青穗的「资产」中添加账户',checked:!value,act:()=>patch({account:''})}]:[]),
      ...options.map(a=>({label:a.name,sub:a.kind,checked:value===a.id,act:()=>patch(to?{to:a.id}:{account:a.id})})),
      ...(isMove&&!options.length?[{label:'需要两个不同的账户',sub:'请先在「资产」中添加账户',act:()=>{}}]:[])
    ])
  }
  async function amount(discount=false){
    const x=await nav.input(discount?'优惠金额（元）':'实际金额（元）',!discount&&!r.cents?'':raw(discount?r.discount:r.cents),'0.00','decimal')
    if(x===null)return
    const val=C.cents(x||'0')
    if(val===null||!discount&&!val)return toast('请检查金额，最多保留两位小数')
    patch(discount?{discount:val}:{cents:val})
  }
  async function tags(){
    const value=await nav.input('标签',r.tags.join('，'),'用逗号分隔，如生活、家庭')
    if(value!==null)patch({tags:[...new Set(value.split(/[、，,]/).map(t=>t.trim()).filter(Boolean))]})
  }
  async function addPhoto(){
    if(addingPhoto||r.photos.length>=6)return toast('最多添加 6 张附件')
    P(true)
    try{patch({photos:[...r.photos,await choosePhoto()]})}catch(e){problem(e)}finally{P(false)}
  }
  async function save(){
    if(locking.current||addingPhoto||blocked)return
    if(trial){toast('预览结束，未写入账本');close();return}
    if(calendar)return toast('请先确认交易时间')
    if(!r.cents){await amount();return}
    if(isMove&&(!r.account||!r.to||r.account===r.to))return showIssue('账户转账需要两个账户。转给他人可选支出，收到转账可选收入。')
    if(!C.validDate(r.date))return showIssue('请检查账单日期')
    const bill:Bill={...r,merchant:r.merchant.trim(),note:r.note.trim(),type:kind,discount:isOut?r.discount:0,to:isMove?r.to:'',
      excluded:isMove||isDebt?false:r.excluded,noBudget:isOut&&r.noBudget,claim:mode==='claim'?{received:0,date:r.date,account:r.account}:undefined}
    locking.current=true
    if(possible&&!await nav.ask('可能是同一笔账单','账本中有相近的记录。请确认这是一笔独立交易。','另记一笔')){
      locking.current=false;return
    }
    if(change(s=>confirmReceipt(s,p,bill,isDebt?debt:undefined,possible?match.existing?.id:undefined),'',showIssue)){close(true);return}
    locking.current=false
  }
  return <div className={'rs-surface'+(trial?' rs-trial':'')}>
    {trial&&<div className="rs-sample"><small>样例账单 · 仅供预览</small><div>{p.merchant||p.source}</div><b>{p.type==='out'?'−':'+'}{money(p.cents)}</b></div>}
    <button type="button" className="rs-dismiss" aria-label="关闭核对页" onClick={()=>close()}/>
    <section role="dialog" aria-modal="true" aria-label="青穗记账 · 核对账单" className="rs-sheet">
      <div className="rs-brand"><Leaf size={12} strokeWidth={2.2}/>青穗记账</div>
      <div className="rs-head">
        <div className="rs-tabs">{modes.map(([key,label])=><button key={key} aria-pressed={mode===key} onClick={()=>select(key)}>{label}</button>)}</div>
        <button className="rs-book" onClick={book}><span>{bookName}</span><ChevronDown size={12}/></button>
      </div>
      <div className="rs-scroll scroll" ref={area}>
        {blocked?<div className="rs-info"><Check size={16}/>已收到同一笔付款，这笔已经入账</div>:possible?<div className="rs-info">有相近账单，请核实是否为另一笔交易</div>:p.reason&&!(r.cents&&!p.cents)&&!['非当日账单','请核对交易状态','交易时间较早，请核对'].includes(p.reason)?<div className="rs-info">{p.reason}</div>:null}
        <ReceiptChoices items={p.choices} pick={choice=>{
          const next=choosePrice(db,r,choice,p)
          patch(next);M(next.type||'out')
        }}/>
        {calendar?<When date={r.date} time={r.time} done={(date,time)=>{patch({date,time});K(false)}}/>:
        isMove?<div className="rs-transfer"><button onClick={()=>account()}><small>转出账户</small>{r.account?accName(db,r.account):'请选择'}</button>
          <button aria-label="交换转出转入" onClick={()=>patch({account:r.to,to:r.account})}><ArrowRightLeft size={21}/></button>
          <button onClick={()=>account(true)}><small>转入账户</small>{r.to?accName(db,r.to):'请选择'}</button></div>:
        isDebt?<div className="rs-transfer"><button aria-pressed={debt==='lend'} onClick={()=>D('lend')}>我借出</button><HandCoins size={24}/><button aria-pressed={debt==='borrow'} onClick={()=>D('borrow')}>我借入</button></div>:
        mode==='refund'?<div className="rs-default"><ReceiptText size={19}/>其他收入 · 退款</div>:
        <ReceiptCategories kind={kind} name={r.category} pick={category=>patch({category})}/>}
        <div className="rs-fields">
          <div className="rs-top"><button aria-label="修改金额" onClick={()=>amount()} className={'rs-value '+kind}>{r.cents?(kind==='out'?'−':kind==='in'?'+':'')+money(r.cents):'填写金额'}</button>
            <button className="rs-date" onClick={()=>{K(!calendar);area.current?.scrollTo({top:0})}}><CalendarDays size={16}/><span>{dateLabel}，{weekday(r.date)}<small>{r.time}</small></span></button></div>
          {!isDebt&&<div className="rs-tools">
            {!isMove&&<button onClick={()=>account()}><WalletCards size={16}/><span>{r.account?accName(db,r.account):'无账户'}</span></button>}
            {isOut&&<button aria-pressed={mode==='claim'} onClick={()=>select(mode==='claim'?'out':'claim')}><ReceiptText size={16}/>{mode==='claim'?'待报销':'不报销'}</button>}
            <button onClick={addPhoto} disabled={addingPhoto}><Paperclip size={16}/>{addingPhoto?'添加中':'附件'}</button>
            {isOut&&<button onClick={()=>amount(true)}><Ticket size={16}/><span>{r.discount?'惠 '+money(r.discount):'优惠'}</span></button>}
          </div>}
          {isDebt&&<button className="rs-debt-account" onClick={()=>account()}><WalletCards size={16}/>{r.account?accName(db,r.account):'无账户'}</button>}
          <label className="rs-line"><span>{isDebt?'对方':'商家'}</span><input value={r.merchant} autoComplete="off" aria-label={isDebt?'对方姓名':'修改商家'} maxLength={48} placeholder={isDebt?'请填写姓名':'点击填写'} onChange={e=>patch({merchant:e.target.value})}/></label>
          <label className="rs-line"><span>备注</span><textarea aria-label="修改备注" maxLength={240} value={r.note} placeholder="点击填写备注" rows={r.note.length>21?2:1} onChange={e=>patch({note:e.target.value})}/></label>
          {!isDebt&&!!r.photos.length&&<div className="rs-photos">{r.photos.map(id=><button key={id} aria-label="移除附件" onClick={()=>patch({photos:r.photos.filter(k=>k!==id)})}><img alt="凭证" src={photo(id)}/><X size={13}/></button>)}</div>}
        </div>
        {!isDebt&&<div className="rs-flags">
          {!isMove&&<button aria-pressed={r.excluded} onClick={()=>patch({excluded:!r.excluded})}>{r.excluded&&<Check size={12}/>}不计收支</button>}
          {isOut&&<button aria-pressed={!!r.noBudget} onClick={()=>patch({noBudget:!r.noBudget})}>{r.noBudget&&<Check size={12}/>}不计预算</button>}
          <button onClick={tags}><Plus size={13}/>{r.tags.length?r.tags.join('、'):'标签'}</button>
        </div>}
      </div>
      {issue&&<div role="alert" className="rs-info">{issue}</div>}
      <div className="rs-actions"><button onClick={()=>close()}>{blocked?'关闭':'取消'}</button>
        <button onClick={save} disabled={blocked||addingPhoto}>{blocked?'已入账':trial?'完成预览':!r.cents?'填写金额':possible?'核对重复':'新增'}</button></div>
    </section>
  </div>
}
