import React,{useState} from 'react'
import {CalendarClock,ChevronRight,Check,CirclePlus,Gift,HandCoins,Plus,Tag,Tags,Wallet,BookMarked,CircleCheckBig,PackageOpen,PencilLine,ArrowRight,Search,Settings2,Trash2,ClipboardCheck,Clock,MoreHorizontal,Calculator,ShoppingBag} from 'lucide-react'
import {C,DB,accName,book,Category,inBook,Kind,money,newBill,Plan,raw,Rule,today,upsert,Wish} from './domain'
import {change,current,runDue,toast,useDB} from './platform'
import {AccountSelect,Card,CatIcon,DeleteButton,Empty,Field,Hint,IconButton,iconMap,MoneyInput,Page,Primary,Progress,Row,Save,SearchField,Seg,SwitchRow,Toggle,useNav} from './ui'
import {types,units} from './Bills'

export function Books(){
  const nav=useNav(),db=useDB()
  return <Page title="账本管理" footer={<Primary icon={Plus} onClick={()=>nav.go('bookEdit',{})}>新建账本</Primary>}>
    <Hint>每个账本单独计算收支、预算和资产。分类和标签可跨账本使用。</Hint>
    <Card>{db.books.map(b=><div className="manage-line" key={b.id}><Row label={b.name} active={db.current===b.id} sub={inBook(db.records,b.id).length+' 笔账单 · '+inBook(db.accounts,b.id).length+' 个账户'} icon={BookMarked} chevron={false}
      aside={db.current===b.id?<Check className="brand" size={20}/>:<small>切换</small>} onClick={()=>{if(change(s=>{s.current=b.id},'当前账本 · '+b.name))nav.root('home')}}/>
      <IconButton label={'编辑'+b.name} icon={PencilLine} size={18} onClick={()=>nav.go('bookEdit',{id:b.id})}/></div>)}</Card>
  </Page>
}
export function BookEditor({id}:{id?:string}){
  const db=useDB(),nav=useNav(),orig=C.find(db.books,id||'')
  const [name,N]=useState(orig?.name||''),[val,V]=useState(orig?raw(orig.budget):''),[active,A]=useState(!orig||id===db.current)
  function save(){
    const n=C.cents(val||'0')
    if(!name.trim()||n===null||db.books.some(b=>b.id!==id&&b.name===name.trim()))return toast('请输入不重复的账本名称和有效预算')
    const b={id:id||C.id('b'),name:name.trim(),budget:n,budgets:orig?.budgets||{}}
    if(change(s=>{upsert(s.books,b);if(active)s.current=b.id},'账本已保存'))nav.back()
  }
  async function remove(){
    const count=inBook(db.records,id!).length
    if(db.books.length===1)return toast('请至少保留一个账本')
    if(!(await nav.ask('删除「'+orig!.name+'」？','该账本的 '+count+' 笔账单、账户、自动识别记录、愿望、资产和周期计划都会被删除。建议先导出备份。','继续',true)))return
    if(await nav.input('输入账本名称以确认删除','',orig!.name)!==orig!.name)return toast('名称不符，未删除任何数据')
    if(change(s=>{
      s.books=s.books.filter(b=>b.id!==id)
      if(s.current===id)s.current=s.books[0].id
      for(const k of ['records','accounts','inbox','debts','plans','holdings','wishes','rules','fixes'] as const)(s as any)[k]=s[k].filter(r=>r.book!==id)
      if(s.auto.book===id){s.auto.book='';s.auto.account='';s.auto.enabled=false}
      if(!C.find(s.accounts,s.auto.account))s.auto.account=''
    },'账本已删除'))nav.root('home')
  }
  return <Page title={orig?'编辑账本':'新建账本'} footer={<Primary onClick={save}>保存账本</Primary>}>
    <Card><Field label="名称"><input maxLength={24} value={name} onChange={e=>N(e.target.value)} placeholder="如 家庭账本"/></Field>
      <Field label="每月预算"><MoneyInput value={val} set={V} placeholder="不设预算"/></Field>
      <SwitchRow label="设为当前账本" on={active} disabled={id===db.current} change={A}/>
    </Card>
    {orig&&db.books.length>1&&<DeleteButton onClick={remove}>删除账本及其数据</DeleteButton>}
  </Page>
}
export function TagsPage(){
  const db=useDB(),nav=useNav()
  async function edit(old?:string){
    const tag=(await nav.input(old?'修改标签':'新增标签',old||'','例如 旅行'))?.trim().replace(/^#/,'')
    if(!tag||tag===old)return
    if(db.tags.includes(tag))return toast('已有同名标签')
    change(s=>{
      if(!old){s.tags.push(tag);return}
      s.tags=s.tags.map(t=>t===old?tag:t)
      for(const r of [...s.records,...s.plans,...s.inbox])r.tags=r.tags.map(t=>t===old?tag:t)
    },'标签已保存')
  }
  function select(t:string){
    nav.menu('#'+t,[
      {label:'查看当前账本的账单',icon:Search,act:()=>nav.go('search',{tag:t})},
      {label:'重命名',icon:PencilLine,act:()=>edit(t)},
      {label:'删除标签',icon:Trash2,danger:true,act:async()=>{if(await nav.ask('删除标签 #'+t+'？','从所有账本中移除此标签，保留相关账单。','删除',true))change(s=>{
        s.tags=s.tags.filter(x=>x!==t)
        for(const row of [...s.records,...s.inbox,...s.plans])row.tags=row.tags.filter(x=>x!==t)
      },'已删除标签')}}
    ])
  }
  return <Page title="标签管理" footer={<Primary icon={Plus} onClick={()=>edit()}>添加标签</Primary>}>
    {db.tags.length?<Card>{db.tags.map(t=><Row key={t} icon={Tag} label={'#'+t} aside={db.records.filter(r=>r.tags.includes(t)).length+' 笔'} onClick={()=>select(t)}/>)}</Card>:<Empty icon={Tags} title="还没有标签" sub="给不同分类的账单加上同一个标签，方便一起查看。"/>}
  </Page>
}
function renameCategory(s:DB,c:Category,next:string,icon:string,remove=false) {
  const name=c.name,match=(n:string)=>n===name||n.startsWith(name+'-')
  const renamed=(n:string)=>next+n.slice(name.length)
  if(!remove){
    for(const x of s.categories){
      if(x.type!==c.type||!match(x.name))continue
      if(x.id===c.id)x.icon=icon
      x.name=renamed(x.name)
    }
  }else s.categories=s.categories.filter(k=>k.id!==c.id)
  for(const v of [...s.records,...s.plans,...s.inbox,...s.rules,...s.fixes])if(v.type===c.type&&match(v.category))v.category=renamed(v.category)
}
export function CategoriesPage({p}:{p:any}){
  const nav=useNav(),db=useDB(),[kind,K]=useState<'out'|'in'>(p.type==='in'?'in':'out')
  const list=db.categories.filter(c=>c.type===kind),edit=(c:Category)=>nav.go('categoryEdit',{id:c.id,type:kind})
  return <Page title="分类管理" footer={<Primary icon={Plus} onClick={()=>nav.go('categoryEdit',{type:kind})}>添加分类</Primary>}>
    <Seg items={[['out','支出'],['in','收入']]} value={kind} pick={K} cls="large"/>
    {list.filter(c=>!c.name.includes('-')).map(c=><Card key={c.id}><Row label={<span className="inline-control"><CatIcon name={c.name}/>{c.name}</span>} onClick={()=>edit(c)}/>
      <div className="chips padded sub-cats">{list.filter(k=>k.name.startsWith(c.name+'-')).map(k=><button key={k.id} onClick={()=>edit(k)}>{k.name.slice(c.name.length+1)}</button>)}
        <button className="brand" onClick={()=>nav.go('categoryEdit',{parent:c.name,type:kind})}>＋ 二级分类</button></div></Card>)}
  </Page>
}
export function CategoryEditor({p}:{p:any}){
  const db=useDB(),nav=useNav(),orig=C.find(db.categories,p.id),siblings=db.categories.filter(c=>c.type===p.type)
  const [name,N]=useState(orig?.name.split('-').pop()||''),[parent,P]=useState<string>(orig?.name.includes('-')?orig.name.split('-')[0]:p.parent||''),[icon,I]=useState(orig?.icon||'bag')
  const children=orig&&siblings.some(c=>c.name.startsWith(orig.name+'-'))
  function save(){
    const v=name.trim(),full=parent?parent+'-'+v:v
    if(!v||v.includes('-')||siblings.some(c=>c.id!==orig?.id&&c.name===full))return toast('请使用不含连字符且不重复的分类名')
    if(change(s=>{
      if(orig)renameCategory(s,orig,full,icon)
      else s.categories.push({id:C.id('c'),name:full,icon,type:p.type})
    },'分类已保存'))nav.back()
  }
  async function remove(){
    if(!orig)return
    const fallback=orig.name.includes('-')?orig.name.split('-')[0]:siblings.find(c=>c.id!==orig.id&&!c.name.includes('-'))?.name
    if(children)return toast('请先移动或删除二级分类')
    if(!fallback)return toast('至少保留一个一级分类')
    if(await nav.ask('删除「'+orig.name+'」？','所有关联账单、识别规则和周期计划将归为「'+fallback+'」。','删除',true)&&change(s=>renameCategory(s,orig,fallback,'',true),'已删除分类'))nav.back()
  }
  return <Page title={orig?'编辑分类':'新增分类'} footer={<Primary onClick={save}>保存分类</Primary>}>
    <Card><Field label="分类名称"><input value={name} onChange={e=>N(e.target.value)} maxLength={12} placeholder="必填"/></Field>
      <Field label="上级分类"><select value={parent} disabled={!!children} onChange={e=>P(e.target.value)}><option value="">无，作为一级分类</option>{siblings.filter(c=>!c.name.includes('-')&&c.id!==orig?.id).map(c=><option key={c.id}>{c.name}</option>)}</select></Field>
    </Card>
    <Card title="图标"><div className="chips padded icon-bank">{Object.entries(iconMap).map(([k,Icon])=><button key={k} className={icon===k?'chosen':''} onClick={()=>I(k)} aria-label={'图标 '+k}><Icon size={22}/></button>)}</div></Card>
    {orig&&<><button className="soft-btn" onClick={()=>nav.go('search',{category:orig.name,type:orig.type})}>查看相关账单</button><DeleteButton onClick={remove}>删除分类</DeleteButton></>}
  </Page>
}
export function Rules({fix=false}:{fix?:boolean}){
  const nav=useNav(),db=useDB(),k=fix?'fixes':'rules',list=db[k],add=()=>nav.go('ruleEdit',{fix})
  return <Page title={fix?'自动修正管理':'分类关键词'} footer={<Primary icon={Plus} onClick={add}>{fix?'新增修正规则':'新增关键词'}</Primary>}>
    <Hint>{fix?'商户匹配后优先使用修正的分类和账户。开启自动学习后，改正已识别账单的分类也会生成规则。':'账单内容包含关键词就会匹配分类。规则按列表从上到下生效，优先级低于商家修正。'}</Hint>
    {fix&&<Card><SwitchRow label="从修改中学习" on={db.auto.learn} change={v=>change(s=>{s.auto.learn=v})}/></Card>}
    {list.length?<Card>{list.map(r=><Row key={r.id} label={r.keyword} sub={(C.find(db.books,r.book)?.name||'所有账本')+' · '+(C.apps.find(a=>a[0]===r.app)?.[1]||'所有渠道')} aside={r.category} onClick={()=>nav.go('ruleEdit',{id:r.id,fix})}/>)}</Card>:<Empty icon={Tags} title={fix?'还没有修正规则':'还没有自定义关键词'} sub="内置关键词仍会自动识别常见餐饮、交通和购物支出。"/>}
  </Page>
}
export function RuleEditor({p}:{p:any}){
  const db=useDB(),nav=useNav(),k=p.fix?'fixes':'rules',orig=C.find(db[k],p.id)
  const [r,R]=useState<Rule>(()=>orig||{id:C.id(),type:'out',book:db.current,keyword:'',category:db.categories.find(c=>c.type==='out')!.name,account:'',app:'',...p.draft})
  const set=(v:Partial<Rule>)=>R({...r,...v})
  function save(){
    if(!r.keyword.trim().split(/[，,、|]/).some(s=>s.trim()))return toast('请输入至少一个关键词')
    if(change(s=>{s[k]=s[k].filter(x=>x.id!==r.id);s[k].unshift({...r,keyword:r.keyword.trim()})},'已保存并优先使用此规则'))nav.back()
  }
  return <Page title={p.fix?'自动修正规则':'分类关键词'} footer={<Primary onClick={save}>保存规则</Primary>}>
    <Seg items={types.slice(0,2)} value={r.type} pick={type=>set({type,category:db.categories.find(c=>c.type===type)!.name})} cls="large"/>
    <Card><Field label="关键词"><input value={r.keyword} onChange={e=>set({keyword:e.target.value})} placeholder="如 星巴克，咖啡" maxLength={160}/></Field>
      <Field label="来源"><select value={r.app} onChange={e=>set({app:e.target.value})}><option value="">所有渠道</option>{C.apps.map(a=><option value={a[0]} key={a[0]}>{a[1]}</option>)}</select></Field>
      <Field label="分类"><select value={r.category} onChange={e=>set({category:e.target.value})}>{db.categories.filter(c=>c.type===r.type).map(c=><option key={c.id}>{c.name}</option>)}</select></Field>
      <Field label="适用账本"><select value={r.book} onChange={e=>set({book:e.target.value,account:''})}><option value="">所有账本</option>{db.books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
      {r.book&&<Field label="匹配账户"><AccountSelect book={r.book} value={r.account} set={account=>set({account})} empty="使用默认设置"/></Field>}
    </Card>
    <p className="footnote">多个关键词用逗号分开，匹配任意一个即可。保存后此规则排在最前。</p>
    {orig&&<DeleteButton onClick={async()=>{if(await nav.ask('删除这条规则？','已经保存的账单不会受影响。','删除',true)&&change(s=>{s[k]=s[k].filter(x=>x.id!==orig.id)}))nav.back()}}>删除规则</DeleteButton>}
  </Page>
}
export function Plans(){
  const db=useDB(),nav=useNav(),plans=inBook(db.plans,db.current)
  function edit(t:Plan){
    nav.menu(t.note||t.merchant||t.category,[
      {label:'编辑计划',icon:PencilLine,act:()=>nav.go('edit',{planId:t.id})},
      {label:'查看生成的账单',icon:CalendarClock,act:()=>nav.go('planHistory',{id:t.id})},
      {label:'删除计划',danger:true,icon:Trash2,act:async()=>{if(await nav.ask('删除此计划？','保留此前生成的账单。','删除',true))change(s=>{s.plans=s.plans.filter(r=>r.id!==t.id)},'已删除计划')}}
    ])
  }
  function toggle(t:Plan,v:boolean){change(s=>{const plan=C.find(s.plans,t.id)!;plan.active=v;if(v){
    while(plan.next<today()){plan.next=C.nextDate(plan.next,plan.unit,plan.step,plan.start)}
    if(plan.end&&plan.next>plan.end)throw Error('计划已到期，请先编辑结束日期')
    C.runPlans(s,Date.now())
  }})}
  return <Page title="周期记账" footer={<Primary icon={Plus} onClick={()=>nav.go('edit',{plan:true})}>新建周期记账</Primary>}>
    <Hint>可自动记录房租、工资和订阅。后台受限时，下次打开会补记到期账单。月末没有对应日期时按该月最后一天记。</Hint>
    {plans.length?<Card>{plans.map(t=><div className="manage-line" key={t.id}><Row icon={CalendarClock} label={(t.merchant||t.note||t.category)+' · '+money(t.cents)}
      sub={'每 '+t.step+' '+units[t.unit]+(t.active?' · 下次 '+t.next+' '+t.time:' · 已停用')} onClick={()=>edit(t)} chevron={false}/>
      <Toggle on={t.active} label="启用周期" onChange={v=>toggle(t,v)}/></div>)}</Card>:<Empty title="还没有周期计划" icon={Clock}/>}
    <button className="soft-btn" onClick={()=>{const before=current().records.length;runDue();if(before===current().records.length)toast('没有待补记的计划')}}>检查到期账单</button>
  </Page>
}
export function Wishes(){
  const db=useDB(),nav=useNav(),list=inBook(db.wishes,db.current)
  return <Page title="愿望清单" footer={<Primary icon={Plus} onClick={()=>nav.go('wishEdit',{})}>新建愿望</Primary>}>
    {list.length?list.map(w=><Card key={w.id}><Row label={w.name} icon={w.done?CircleCheckBig:Gift} sub={w.done?'已实现':w.date||'不设期限'} aside={money(w.saved)+' / '+money(w.target)} onClick={()=>nav.go('wishEdit',{id:w.id})}/>
      <div className="wish-progress"><Progress value={w.done?1:Math.min(1,w.saved/w.target)}/></div></Card>):<Empty title="写下想实现的愿望" sub="设定目标金额，记录每次存下的进度。" icon={Gift}/>}
  </Page>
}
export function WishEditor({id}:{id?:string}){
  const db=useDB(),nav=useNav(),old=C.find(db.wishes,id||'')
  const [name,N]=useState(old?.name||''),[value,V]=useState(old?raw(old.target):''),[saved,S]=useState(old?raw(old.saved):''),[done,Y]=useState(old?.done||false),[date,D]=useState(old?.date||''),[note,T]=useState(old?.note||'')
  function save(buy=false){
    const target=C.cents(value),n=C.cents(saved||'0')
    if(!name.trim()||!target||n===null)return toast('请填写愿望和正确的金额')
    const w={id:old?.id||C.id(),book:db.current,target,saved:n,name:name.trim(),done,date,note}
    if(change(s=>upsert(s.wishes,w),'愿望已保存')){
      if(buy)nav.go('edit',{draft:{cents:target,category:db.categories.find(c=>c.name==='购物消费')?.name||newBill(db).category,note:w.name},wish:w.id,depth:2})
      else nav.back()
    }
  }
  return <Page title={old?'编辑愿望':'新建愿望'} footer={<Primary onClick={()=>save()}>保存愿望</Primary>}>
    <Card>
      <Field label="愿望"><input value={name} placeholder="想买的东西或想做的事" maxLength={48} onChange={e=>N(e.target.value)}/></Field>
      <Field label="目标金额"><MoneyInput value={value} set={V}/></Field>
      <Field label="已攒金额"><MoneyInput value={saved} set={S}/></Field>
      <Field label="目标日期"><input type="date" value={date} onChange={e=>D(e.target.value)}/></Field>
      <Field label="备注"><input value={note} maxLength={160} placeholder="选填" onChange={e=>T(e.target.value)}/></Field>
      <SwitchRow label="愿望已实现" on={done} change={Y}/>
    </Card>
    <p className="footnote">已攒金额只记录进度，不影响资产。实现时可以转为一笔实际支出。</p>
    {!done&&<button className="soft-btn" onClick={()=>save(true)}>实现愿望并记支出</button>}
    {old&&<DeleteButton onClick={async()=>{if(await nav.ask('删除这个愿望？','不影响已入账的支出。','删除',true)&&change(s=>{s.wishes=s.wishes.filter(w=>w.id!==id)}))nav.back()}}>删除愿望</DeleteButton>}
  </Page>
}
