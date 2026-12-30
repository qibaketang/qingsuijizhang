import React,{useMemo,useRef,useState} from 'react'
import {ArrowDownUp,CalendarClock,Camera,Check,ChevronDown,ChevronRight,ChevronUp,Copy,ImagePlus,Plus,ReceiptText,Tag,Trash2,Wallet,X,Search,Calendar,RotateCcw,Tags,SlidersHorizontal,PencilLine,BadgeCheck,ScanLine,Banknote,Calculator,Delete} from 'lucide-react'
import {AccountSelect,BillList,Card,CatIcon,DeleteButton,Empty,Field,Hint,IconButton,Money,MoneyInput,Page,Primary,Progress,Row,Save,SearchField,Seg,SummaryLine,SwitchRow,useNav} from './ui'
import {accName,Bill,book,budget,budgetUsed,C,Candidate,DB,deleteBill,group,inBook,Kind,lastDay,money,monthNow,monthTitle,newBill,nowTime,Plan,raw,rowsFor,saveBill,today,typeName,upsert,weekday} from './domain'
import {change,choosePhoto,current,photo,problem,saveFile,toast,useDB,fromB64} from './platform'
import {choosePrice,ReceiptChoices} from './ReceiptChoices'
import {ReceiptArt} from './art'
import {confirmReceipt,matchReceipt,sameOrder} from './confirmReceipt'

export const types:[Kind,string][]=[['out','支出'],['in','收入'],['move','转账']]
export const units={day:'天',week:'周',month:'月',year:'年'}
export function Categories({type,value,set}:{type:Kind,value:string,set:(name:string)=>void}){
  const db=useDB(),nav=useNav()
  const options=db.categories.filter(c=>c.type===type)
  const [open,setOpen]=useState(value.split('-')[0])
  const roots=options.filter(c=>!c.name.includes('-'))
  const subs=options.filter(c=>c.name.startsWith(open+'-'))
  return <>
    <div className="category-grid">{roots.map(c=><button key={c.id} className={open===c.name?'selected':''} onClick={()=>{setOpen(c.name);set(c.name)}}>
      <span><CatIcon name={c.name} size={22}/></span><small>{c.name}</small></button>)}
      <button onClick={()=>nav.go('categories',{type})}><span><Plus size={20}/></span><small>管理</small></button>
    </div>
    {subs.length>0&&<div className="chips category-chips">
      <button className={value===open?'chosen':''} onClick={()=>set(open)}>全部</button>
      {subs.map(c=><button key={c.id} className={value===c.name?'chosen':''} onClick={()=>set(c.name)}>{c.name.slice(open.length+1)}</button>)}
    </div>}
  </>
}
export function PhotoStrip({ids,set}:{ids:string[],set?:(ids:string[])=>void}){
  const nav=useNav()
  async function add(){try{const id=await choosePhoto();set?.([...ids,id])}catch(e){problem(e)}}
  return <div className="photo-strip">{ids.map((id,i)=><div className="thumb" key={id}>
    <button onClick={()=>nav.go('photo',{id})}><img src={photo(id)} alt={'凭证 '+(i+1)}/></button>
    {set&&<IconButton label="移除图片" icon={X} size={14} onClick={()=>set(ids.filter(k=>id!==k))}/>}</div>)}
    {set&&ids.length<9&&<button className="photo-add" onClick={add}><ImagePlus size={20}/>添加图片</button>}</div>
}
function emptyForm(db:DB,p:any) {
  const src=p.planId?C.find(db.plans,p.planId):p.id?C.find(db.records,p.id):null
  const candidate=p.candidate?C.find(db.inbox,p.candidate):null
  if(src)return C.copy(src)
  if(p.proposal)return C.toRecord(p.proposal)
  if(candidate)return C.toRecord(candidate)
  return {...newBill(db,p.date||today(),p.type),...p.draft}
}
export function Edit({p}:{p:any}){
  const db=useDB(),nav=useNav()
  const [form,F]=useState<Bill>(()=>emptyForm(db,p))
  const [amount,A]=useState(form.cents?p.proposal?money(form.cents).replace(/,/g,''):raw(form.cents):'')
  const [off,O]=useState(form.discount?raw(form.discount):'')
  const [extra,E]=useState(!!form.discount||!!form.excluded||!!form.noBudget||!!form.claim||!!form.photos.length||!!form.tags.length)
  const [op,P]=useState<{n:number,sign:1|-1}|null>(null)
  const planning=p.plan||!!p.planId
  const [plan,Q]=useState<Partial<Plan>>(()=>p.planId?C.copy(C.find(db.plans,p.planId)!):{start:form.date,next:form.date,step:1,unit:'month',end:'',active:true})
  const amountRef=useRef<HTMLInputElement>(null)
  const proposal=p.proposal as Candidate|undefined
  const [issue,issueText]=useState('')
  const saving=useRef(false)
  const fail=(message:string)=>{issueText(message);toast(message)}
  const set=(patch:Partial<Bill>)=>F({...form,...patch})
  const type=form.type,accountList=inBook(db.accounts,form.book)
  const isMove=type==='move'
  const pending=C.find(db.inbox,p.candidate)
  function switchType(type:Kind){
    if(type!==form.type)set({type,category:newBill(db,form.date,type).category,to:'',claim:undefined})
  }
  function calc(){
    const n=C.cents(amount.startsWith('.')?'0'+amount:amount)
    if(n===null)return null
    return op?op.n+op.sign*n:n
  }
  function operator(sign:1|-1){
    const n=calc()
    if(n===null||n<0){toast('先输入有效金额');return}
    P({n,sign});A('');amountRef.current?.focus()
  }
  async function addTag(){
    const name=(await nav.input('新标签','','例如 旅行'))?.trim().replace(/^#/,'')
    if(name&&!form.tags.includes(name))set({tags:[...form.tags,name]})
  }
  async function save(again=false){
    if(saving.current)return
    issueText('')
    const n=calc(),discount=C.cents(off||'0')
    if(n===null||n<=0||n>999999999999||discount===null){fail('请输入有效金额，最多两位小数');amountRef.current?.focus();return}
    if(!C.validDate(form.date)||!form.time){fail('请填写日期和时间');return}
    if(!isMove&&!db.categories.some(c=>c.name===form.category&&c.type===type)){fail('请选择有效分类');return}
    if(isMove&&(!form.account||!form.to||form.account===form.to)){fail('转账需要两个不同的账户。也可切换到支出或收入。');return}
    if(form.claim?.received&&form.claim.date<form.date){toast('报销到账日期不能早于支出');return}
    const r:Bill={...form,cents:n,discount:type==='out'&&!planning?discount:0,to:isMove?form.to:'',excluded:!isMove&&form.excluded,
      merchant:form.merchant.trim(),note:form.note.trim(),claim:type==='out'&&!planning?form.claim:undefined}
    if(pending?.status==='duplicate'&&!(await nav.ask('仍要入账吗？','这笔交易可能已经记过。请确认它是另一笔独立交易。','确认入账')))return
    if(planning){
      if(!plan.step||plan.step<1||!Number.isInteger(plan.step)||plan.step>365){toast('周期请输入 1 到 365 的整数');return}
      if(plan.end&&(!C.validDate(plan.end)||plan.end<form.date)){toast('结束日期不能早于开始日期');return}
      const old=C.find(db.plans,p.planId)
      const next=old&&form.date===old.start&&plan.unit===old.unit&&plan.step===old.step?old.next:form.date
      if(next<today()&&!(await nav.ask('补记历史账单','将从 '+next+' 开始，按周期补记已到期的账单。','继续')))return
      const task={...r,start:form.date,unit:plan.unit!,step:plan.step,end:plan.end||'',active:plan.active!,next,source:'周期'} as Plan
      if(change(s=>{upsert(s.plans,task);C.runPlans(s,Date.now())},'周期计划已保存'))nav.back()
      return
    }
    saving.current=true
    let separate=''
    if(proposal){
      const conflict=matchReceipt(current(),proposal,r).existing
      if(conflict){
        const existingId='record' in conflict?conflict.record:conflict.id
        if(sameOrder(proposal,conflict)){
          saving.current=false
          if(existingId&&C.find(current().records,existingId)){
            toast('同一订单已入账，已打开原账单')
            nav.go('bill',{id:existingId})
          }else fail('同一订单已入账，请在已识别的账单中查看')
          return
        }
        if(!await nav.ask('可能已记过这笔账',conflict.date+' '+conflict.time+' · '+money(conflict.cents)+' 元。确认这是另一笔独立交易再添加。','另记一笔')){
          saving.current=false
          return
        }
        separate=conflict.id
      }
    }
    const ok=change(s=>{
      if(proposal){
        confirmReceipt(s,proposal,r,undefined,separate)
        return
      }
      if(p.id&&!C.find(s.records,p.id))throw Error('原账单已删除')
      const before=C.find(s.records,r.id)
      if(before?.autoId&&s.auto.learn&&r.merchant&&(before.category!==r.category||before.account!==r.account)&&type!=='move'){
        const rule=s.fixes.find(f=>f.keyword===r.merchant&&f.book===r.book&&f.type===r.type)
        upsert(s.fixes,{id:rule?.id||C.id(),book:r.book,type:r.type,keyword:r.merchant,category:r.category,account:r.account,app:r.app||''})
      }
      saveBill(s,r,p.candidate)
      if(p.wish){const w=C.find(s.wishes,p.wish);if(w)w.done=true}
    },'已保存 · '+typeName[type]+' '+money(n)+' 元',issueText)
    if(!ok){saving.current=false;return}
    if(proposal||p.missingReceipt||p.candidate){
      nav.root('home')
      nav.go('bill',{id:r.id,justAdded:true})
      return
    }
    saving.current=false
    if(again){
      F({...newBill(db,form.date,type),book:form.book,account:form.account,category:form.category})
      A('');O('');P(null);E(false);amountRef.current?.focus()
    }else nav.back(p.depth||1)
  }
  return <Page title={planning?p.planId?'编辑周期':'新增周期记账':p.id?'编辑账单':p.candidate||proposal||p.missingReceipt?'确认账单':'记一笔'} action={<Save onClick={()=>save()}/>}
    footer={<>{issue&&<p role="alert" className="save-issue">{issue}</p>}<div className="footer-actions">{!planning&&!p.id&&!p.candidate&&!proposal&&!p.draft&&!p.wish&&<button className="soft-btn" onClick={()=>save(true)}>再记一笔</button>}<Primary onClick={()=>save()}>{planning?'保存周期':p.candidate||proposal||p.missingReceipt?'确认入账':'保存账单'}</Primary></div></>}>
    {pending?.reason&&<Hint tone="gold">{pending.reason}</Hint>}
    {p.missingReceipt&&<Hint tone="gold">没有读到明确的单笔付款。请核对支付状态，手动填写金额。</Hint>}
    {proposal&&<Hint tone={proposal.reason&&!(!proposal.cents&&amount)?'gold':undefined}>{proposal.reason&&(proposal.cents||!amount)?proposal.reason+'。':''}请核对金额、日期和账本，点「确认入账」后保存。</Hint>}
    {p.receiptText&&<details className="receipt-reference"><summary>查看识别原文{form.merchant?' · '+form.merchant:''}</summary><div>{p.receiptText}</div></details>}
    <Card cls="edit-main">
      <Seg<Kind> items={types} value={type} pick={switchType} cls="large"/>
      <ReceiptChoices items={proposal?.choices} pick={choice=>{
        set(choosePrice(db,form,choice,proposal!));A(money(choice.cents).replace(/,/g,''));P(null);issueText('')
      }}/>
      <div className={'amount-input '+type}>
        <label htmlFor="amount">¥</label><input aria-label="金额" id="amount" ref={amountRef} inputMode="decimal" placeholder={p.receiptText||p.missingReceipt||proposal?'请输入金额':'0.00'} style={amount.length>8?{fontSize:amount.length>11?'1.17em':'1.52em'}:undefined} value={amount}
          onChange={e=>{const v=e.target.value.replace('。','.').replace(/,/g,'');if(/^\d{0,10}(\.\d{0,2})?$/.test(v)){A(v);issueText('')}}} maxLength={13}/>
        {op?<><button className="op-result" onClick={()=>{const n=calc();if(n!==null&&n>=0){A(raw(n));P(null)}}}>{raw(op.n)} {op.sign===1?'+':'−'} =</button><IconButton label="取消计算" icon={X} size={19} onClick={()=>{A(raw(op.n));P(null)}}/></>:<><button aria-label="加" onClick={()=>operator(1)}>+</button><button aria-label="减" onClick={()=>operator(-1)}>−</button></>}
      </div>
      {!isMove&&<Categories key={type} type={type} value={form.category} set={category=>set({category})}/>}
    </Card>
    <Card>
      <Field label={planning?'开始日期':'日期'}><input aria-label="日期" type="date" value={form.date} onChange={e=>set({date:e.target.value})}/></Field>
      <Field label="时间"><input aria-label="时间" type="time" value={form.time} onChange={e=>set({time:e.target.value})}/></Field>
      <Field label="账本"><select disabled={!!p.candidate||!!form.claim?.received||!!p.id||!!p.planId||!!p.wish} value={form.book} onChange={e=>set({book:e.target.value,account:'',to:''})}>{db.books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
      <Field label={isMove?'转出账户':'账户'}><AccountSelect book={form.book} value={form.account} set={account=>set({account,to:form.to===account?'':form.to})} empty={isMove?'请选择':'不关联账户'}/></Field>
      {isMove&&<Field label="转入账户"><AccountSelect book={form.book} value={form.to} set={to=>set({to})} omit={form.account} empty="请选择"/></Field>}
      {accountList.length<(isMove?2:1)&&<button className="small-action" onClick={()=>nav.go('accountEdit',{book:form.book})}><Plus size={16}/>新建资产账户</button>}
    </Card>
    {planning&&<Card title="重复规则">
      <Field label="每隔"><div className="inline-control"><input aria-label="周期间隔" type="number" min="1" max="365" value={plan.step||''} onChange={e=>Q({...plan,step:Number(e.target.value)})}/>
        <select aria-label="周期单位" value={plan.unit} onChange={e=>Q({...plan,unit:e.target.value as Plan['unit']})}>{Object.entries(units).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></div></Field>
      <Field label="结束日期"><input type="date" value={plan.end} onChange={e=>Q({...plan,end:e.target.value})}/></Field>
      <SwitchRow label="启用计划" on={!!plan.active} change={active=>Q({...plan,active})}/>
    </Card>}
    <Card>
      {!isMove&&<Field label="商家 / 对方"><input placeholder="选填" value={form.merchant} maxLength={96} onChange={e=>set({merchant:e.target.value})}/></Field>}
      <Field label="备注"><input placeholder="写点什么…" maxLength={600} value={form.note} onChange={e=>set({note:e.target.value})}/></Field>
      {!planning&&<Row label="更多信息" sub={isMove?'标签、图片':'优惠、标签、图片、报销与统计'} aside={extra?<ChevronUp size={17}/>:<ChevronDown size={17}/>} onClick={()=>E(!extra)} chevron={false}/>}
      {extra&&!planning&&<>
        {type==='out'&&<Field label="优惠金额"><MoneyInput value={off} set={O} placeholder="上方请填实付金额"/></Field>}
        <div className="chips padded">{Array.from(new Set(db.tags.concat(form.tags))).map(tag=><button className={form.tags.includes(tag)?'chosen':''} key={tag} onClick={()=>set({tags:form.tags.includes(tag)?form.tags.filter(t=>t!==tag):[...form.tags,tag]})}>#{tag}</button>)}<button onClick={addTag}>＋ 新标签</button></div>
        <PhotoStrip ids={form.photos} set={photos=>set({photos})}/>
        {type==='out'&&<SwitchRow label="需要报销" disabled={!!form.claim?.received} on={!!form.claim} change={on=>set({claim:on?{date:form.date,account:form.account,received:0}:undefined})}/>}
        {type==='out'&&<SwitchRow label="不计入预算" sub="从预算用量中排除这笔支出" on={!!form.noBudget} change={noBudget=>set({noBudget})}/>}
        {!isMove&&<SwitchRow label="不计入收支统计" sub="仍会影响关联的账户余额" on={form.excluded} change={excluded=>set({excluded})}/>}
      </>}
    </Card>
  </Page>
}
export function BillDetails({id,justAdded=false}:{id:string,justAdded?:boolean}){
  const db=useDB(),nav=useNav(),r=C.find(db.records,id)
  if(!r)return <Page title="账单详情"><Empty title="这条账单已删除"/></Page>
  const clone=()=>{const {id,autoId,planId,claim,importKey,order,photos,...rest}=r;nav.go('edit',{draft:{...rest,date:today(),time:nowTime(),source:'手动'}})}
  const del=async()=>{if(await nav.ask('删除这笔账单？','将同步更新账本、账户余额和统计。'+(r.claim?.received?'已报销金额也将一同撤销。':''),'删除',true)&&change(s=>deleteBill(s,id),'已删除'))nav.back()}
  return <Page title="账单详情" action={<IconButton icon={PencilLine} label="编辑账单" onClick={()=>nav.go('edit',{id})}/>}
    footer={<div className="footer-actions"><DeleteButton onClick={del}/><Primary icon={Copy} onClick={clone}>再记一笔</Primary></div>}>
    {justAdded&&<Hint click={()=>nav.go('search',{start:r.date,end:r.date,book:r.book})}>已入账 · {C.find(db.books,r.book)?.name} · {r.date}　查看当天账单</Hint>}
    <Card cls="detail-top"><CatIcon name={r.category} size={32}/><strong>{r.category}</strong><Money row={r}/>{r.excluded&&<small>不计入收支统计</small>}{r.noBudget&&r.type==='out'&&<small>不计入预算</small>}</Card>
    <Card>
      {r.discount>0&&<><Row label="原价" aside={money(r.cents+r.discount)}/><Row label="优惠" aside={money(r.discount)}/></>}
      <Row label="时间" aside={r.date+' '+weekday(r.date)+' '+r.time}/>
      <Row label={r.type==='move'?'转出账户':'账户'} aside={accName(db,r.account)}/>
      {r.to&&<Row label="转入账户" aside={accName(db,r.to)}/>}
      <Row label="账本" aside={C.find(db.books,r.book)?.name}/>
      <Row label="来源" aside={r.source+(r.autoId?' · 自动识别':'')}/>
      {r.merchant&&<Row label="商家 / 对方" aside={r.merchant}/>}
      {r.note&&<Row label="备注" aside={r.note}/>}
      {r.tags.length>0&&<Row label="标签" aside={r.tags.map(t=>'#'+t).join(' ')}/>}
      {r.claim&&<Row label="报销" aside={'已报 '+money(r.claim.received)} onClick={()=>nav.go('claimEdit',{id})}/>}
      {r.photos.length>0&&<PhotoStrip ids={r.photos}/>}
    </Card>
    {r.merchant&&r.type!=='move'&&<Card><Row icon={Tag} label="按商家创建自动修正规则" sub={'以后将 '+r.merchant+' 归入 '+r.category} onClick={()=>nav.go('ruleEdit',{fix:true,draft:{keyword:r.merchant,app:r.app||'',account:r.account,type:r.type,category:r.category,book:r.book}})}/></Card>}
  </Page>
}
export function SearchBills({p}:{p:any}){
  const db=useDB(),nav=useNav()
  const [q,Q]=useState<string>(p.q||'')
  const [filter,F]=useState(false)
  const [f,S]=useState({start:p.start||'',end:p.end||'',after:p.after||'',before:p.before||'',type:p.type||'',category:p.category||'',tag:p.tag||'',account:p.account||'',min:'',max:'',source:p.source||'',onlyStats:!!p.onlyStats})
  const clear=()=>{Q('');S({start:'',end:'',after:'',before:'',type:'',category:'',tag:'',account:'',min:'',max:'',source:'',onlyStats:false})}
  const rows=useMemo(()=>{
    const low=C.cents(f.min)??0,hi=C.cents(f.max)??Infinity,words=q.trim().toLowerCase().split(/\s+/)
    return rowsFor(db,f.start,f.end||'9999',p.book||db.current).filter(r=>(!f.type||r.type===f.type)&&(!f.category||r.category===f.category||r.category.startsWith(f.category+'-'))&&
      (!f.tag||r.tags.includes(f.tag))&&(!f.account||r.account===f.account||r.to===f.account)&&(!f.source||r.source===f.source)&&(!f.onlyStats||!r.excluded&&r.type!=='move')&&(!f.after||r.time>=f.after)&&(!f.before||r.time<=f.before)&&r.cents>=low&&r.cents<=hi&&
      words.every(w=>[r.note,r.merchant,r.source,r.category,r.tags.map(t=>'#'+t).join(' '),raw(r.cents),r.date,accName(db,r.account)].join(' ').toLowerCase().includes(w)))
  },[db,q,f,p.book])
  const s=(k:keyof typeof f,v:string)=>S({...f,[k]:v})
  return <Page title={p.title||'搜索账单'} action={<IconButton icon={SlidersHorizontal} label="筛选" onClick={()=>F(!filter)}/>}>
    <SearchField q={q} set={Q}/>
    <Seg items={[['','全部'],...types] as [string,string][]} value={f.type} pick={v=>S({...f,type:v,category:''})} cls="large"/>
    {filter&&<Card>
      <Field label="开始日期"><input type="date" value={f.start} onChange={e=>s('start',e.target.value)}/></Field>
      <Field label="结束日期"><input type="date" value={f.end} onChange={e=>s('end',e.target.value)}/></Field>
      <Field label="开始时刻"><input type="time" value={f.after} onChange={e=>s('after',e.target.value)}/></Field>
      <Field label="结束时刻"><input type="time" value={f.before} onChange={e=>s('before',e.target.value)}/></Field>
      <Field label="分类"><select value={f.category} onChange={e=>s('category',e.target.value)}><option value="">全部分类</option>{db.categories.filter(c=>!f.type||f.type===c.type).map(c=><option key={c.id}>{c.name}</option>)}</select></Field>
      <Field label="标签"><select value={f.tag} onChange={e=>s('tag',e.target.value)}><option value="">全部标签</option>{db.tags.map(t=><option key={t}>{t}</option>)}</select></Field>
      <Field label="账户"><AccountSelect book={p.book||db.current} value={f.account} set={v=>s('account',v)} empty="全部账户"/></Field>
      <Field label="来源"><select value={f.source} onChange={e=>s('source',e.target.value)}><option value="">不限来源</option>{Array.from(new Set(inBook(db.records,p.book||db.current).map(r=>r.source))).map(t=><option key={t}>{t}</option>)}</select></Field>
      <Field label="最低金额"><MoneyInput value={f.min} set={v=>s('min',v)} placeholder="不限"/></Field>
      <Field label="最高金额"><MoneyInput value={f.max} set={v=>s('max',v)} placeholder="不限"/></Field>
      <SwitchRow label="仅计入统计的账单" on={f.onlyStats} change={v=>S({...f,onlyStats:v})}/>
      <div className="footer-actions padded"><button className="soft-btn" onClick={clear}>清空</button><Primary onClick={()=>F(false)}>查看 {rows.length} 笔</Primary></div>
    </Card>}
    {!filter&&Object.values(f).some(Boolean)&&<div className="chips"><button onClick={()=>F(true)}>{f.start&&f.start===f.end?f.start:[f.start||'不限',f.end||'不限'].join(' 至 ')} {(f.after||f.before)?(f.after||'00:00')+'–'+(f.before||'23:59'):''} {f.category||f.tag||f.source||''}</button><button onClick={clear}>清空筛选 ×</button></div>}
    <div className="split"><small>共 {rows.length} 笔</small><SummaryLine total={C.total(rows)}/></div>
    <BillList rows={rows} empty="没有符合条件的账单"/>
  </Page>
}
export function Budget({month}:{month:string}){
  const db=useDB(),nav=useNav(),b=book(db)
  const [m,M]=useState(month||monthNow())
  const [base,B]=useState(raw(b.budget)||'')
  const [special,S]=useState(b.budgets[m]!==undefined?raw(b.budgets[m]):'')
  const used=budgetUsed(rowsFor(db,m+'-01',lastDay(m)))
  const n=C.cents(special||base||'0')||0
  const days=Number(lastDay(m).slice(8)),remaining=m===monthNow()?days-Number(today().slice(8))+1:days
  function save(){
    const budget=C.cents(base||'0'),one=C.cents(special||'0')
    if(budget===null||one===null)return toast('请检查预算金额')
    if(change(s=>{const k=book(s);k.budget=budget;if(special)k.budgets[m]=one;else delete k.budgets[m]},'预算已更新'))nav.back()
  }
  return <Page title="预算管理" footer={<Primary onClick={save}>保存预算</Primary>}>
    <Card cls="padded budget-box"><small>{monthTitle(m)} · {b.name}</small><h2>{n>0?money(n-used):'未设置'}</h2><span>剩余预算</span>
      <Progress value={n?used/n:0}/><div className="split"><span>已用 {money(used)}</span><span>预算 {money(n)}</span></div>
      {m>=monthNow()&&n>0&&<p>剩余 {remaining} 天，每日可用 {money(Math.max(0,Math.floor((n-used)/remaining)))} 元</p>}
    </Card>
    <Card><Field label="每月默认预算"><MoneyInput value={base} set={B}/></Field>
      <Field label="指定月份"><input type="month" value={m} onChange={e=>{const month=e.target.value;if(C.validDate(month+'-01')){M(month);S(b.budgets[month]!==undefined?raw(b.budgets[month]):'')}}}/></Field>
      <Field label="当月单独设置"><MoneyInput value={special} set={S} placeholder="留空使用默认预算"/></Field>
    </Card>
    <p className="footnote">转账、标记不计收支或不计预算的账单不占预算。填 0 可取消预算。</p>
  </Page>
}
export function Photos({id}:{id?:string}){
  const db=useDB(),nav=useNav()
  if(id){
    const src=photo(id)
    return <Page title="查看图片" action={<Save label="导出" onClick={async()=>{try{await saveFile(fromB64(src.split(',')[1]),'青穗凭证-'+id+'.jpg','image/jpeg');toast('已导出图片')}catch(e){problem(e)}}}/>}>
      <div className="photo-view"><img src={src} alt="账单凭证"/></div>
    </Page>
  }
  const rows=rowsFor(db).filter(r=>r.photos.length)
  return <Page title="账单图片">{!rows.length?<Empty title="还没有凭证图片" sub="在记一笔的「更多信息」里添加图片"/>:
    rows.map(r=><Card key={r.id}><Row label={r.category} sub={r.date} aside={money(r.cents)} onClick={()=>nav.go('bill',{id:r.id})}/><PhotoStrip ids={r.photos}/></Card>)}
  </Page>
}
