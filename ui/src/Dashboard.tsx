import React,{useMemo,useRef,useState} from 'react'
import {Solar} from 'lunar-typescript'
import {BookMarked,Search,SquarePlus,CalendarPlus,ChevronRight,ChevronLeft,ChevronDown,Settings2,Wallet,Calculator,
  ScanLine,PencilLine,ImagePlus,Archive,CalendarClock,Mic,Tags,Cloud,FolderSync,FileInput,Images,Clock,ClipboardList,
  Bell,CalendarDays,UserRoundPen,Crown,Leaf,Check,LayoutGrid,TextSearch,WandSparkles,BookOpen,ChartNoAxesColumn,MessageCircle,Inbox,Download,
  BadgeCheck,Camera,HandCoins,CircleHelp,ScanText,Plus,ArrowRight,RefreshCcw} from 'lucide-react'
import {Bill,book,budget,budgetUsed,C,dayTitle,group,lastDay,money,monthNow,monthTitle,pad,raw,relative,rowsFor,shiftMonth,today,weekday} from './domain'
import {android,change,useDB,toast,photo,preview,switchPreview,memo,resetDemo,status} from './platform'
import {useNav,Option,Card,Hint,IconButton,More,Fab,BillList,Primary,Empty,Row,SummaryLine,Progress} from './ui'
import {Garden,Mark} from './art'
import {MonthCover} from './MonthCover'

export function useQuick(){
  const nav=useNav(),db=useDB()
  return (date=today())=>nav.menu('快捷记账',[
    {label:'语音记账',icon:Mic,sub:'试试说 “今天午餐二十五块八”',act:()=>nav.go('smart',{mode:'voice'})},
    {label:'识别付款截图',icon:ScanLine,sub:android?'在手机上离线识别中文账单':'安卓安装版提供离线中文识别',act:()=>nav.go('smart',{mode:'image'})},
    {label:'粘贴账单或输入一句话',icon:ScanText,act:()=>nav.go('smart',{mode:'text'})},
    {label:'手动记账',icon:PencilLine,act:()=>nav.go('edit',{date})},
    {label:'自动记账',icon:WandSparkles,sub:db.auto.enabled?'查看识别状态与偏好':'开启付款通知与支付页识别',act:()=>nav.go('auto')}
  ])
}
export function useBooks(){
  const nav=useNav(),db=useDB()
  return ()=>nav.menu('切换账本',[
    ...db.books.map(b=>({label:b.name,icon:BookMarked,checked:b.id===db.current,act:()=>change(s=>{s.current=b.id},'已切换到'+b.name)})),
    {label:'管理账本',icon:Settings2,act:()=>nav.go('books')},{label:'新建账本',icon:Plus,act:()=>nav.go('bookEdit',{})}
  ])
}
function useMonth(set:(m:string)=>void){
  const nav=useNav()
  return async(m:string)=>{
    const value=await nav.input('选择月份',m,'','month')
    if(value&&C.validDate(value+'-01'))set(value)
    else if(value!==null)toast('请选择有效的月份')
  }
}
export function Home(){
  const db=useDB(), nav=useNav(),quick=useQuick(),books=useBooks()
  const [month,setMonth]=useState(monthNow),monthSelect=useMonth(setMonth)
  const b=book(db),rows=rowsFor(db,month+'-01',lastDay(month)),total=C.total(rows),limit=budget(b,month)
  const pending=db.inbox.filter(i=>i.book===b.id&&(i.status==='pending'||i.status==='duplicate'&&!['screen','notification','folder'].includes(i.channel))).length
  const thisMonth=month===monthNow(),text=thisMonth?'本月':Number(month.slice(5))+'月'
  const backupAt=Number(memo('backupAt')||0)
  const more=()=>nav.menu('账本选项',[
    {label:'选择月份',sub:monthTitle(month),icon:CalendarDays,act:()=>monthSelect(month)},
    {label:'预算管理',icon:Calculator,act:()=>nav.go('budget',{month})},
    {label:'自动记账',icon:WandSparkles,act:()=>nav.go('auto')},
    {label:'已识别的账单',icon:Inbox,act:()=>nav.go('inbox')},
    {label:'导入导出',icon:FileInput,act:()=>nav.go('import')},
    {label:'账本管理',icon:BookMarked,act:()=>nav.go('books')}
  ])
  return <>
    <main className="tab-main home scroll">
      <header className="home-header">
        <button className="book-title" onClick={books} aria-label={'切换账本，当前'+b.name}><BookMarked size={24} strokeWidth={1.65} fill="var(--brand)"/><h1 className="truncate">{b.name}</h1></button>
        <div className="spacer"/><IconButton label="搜索账单" icon={Search} cls="brand" onClick={()=>nav.go('search')}/><More onClick={more}/>
      </header>
      {!android&&<Hint tone="gold" click={switchPreview}>{preview?'正在体验示例账本，点击切换到本地账本':'电脑本地账本 · 点击切换到示例体验'}</Hint>}
      {android&&(!backupAt||db.updated>backupAt+7*86400000)&&<Hint tone="red" id="backup" click={()=>nav.go('backup')}>账单数据宝贵，点击查看备份状态</Hint>}
      {pending>0&&<button className="inbox-tip" onClick={()=>nav.go('inbox',{pending:true})}><Inbox size={18}/>有 {pending} 笔识别结果待确认<div className="spacer"/><ChevronRight size={17}/></button>}
      <MonthCover month={month} prefix={text} total={total} remaining={limit?limit-budgetUsed(rows):null} selectMonth={()=>monthSelect(month)}/>
      {!thisMonth&&<div className="month-controls"><IconButton label="上个月" icon={ChevronLeft} onClick={()=>setMonth(shiftMonth(month,-1))}/>
        <button onClick={()=>monthSelect(month)}>{monthTitle(month)}</button><button className="brand" onClick={()=>setMonth(monthNow())}>回本月</button>
        <IconButton label="下个月" icon={ChevronRight} onClick={()=>setMonth(shiftMonth(month,1))}/></div>}
      <Primary icon={SquarePlus} onClick={()=>nav.go('edit',{date:thisMonth?today():month+'-01'})}>添加一条新记账</Primary>
      {rows.length?<BillList key={month+db.current} rows={rows}/>:<Empty title={thisMonth?'从第一笔收支开始':'这个月还没有账单'}
        sub={thisMonth?'手动记一笔，或开启自动记账':monthTitle(month)}
        label={thisMonth?'设置自动记账':'回到本月'} action={()=>thisMonth?nav.go('auto'):setMonth(monthNow())}/>}
    </main><Fab action={()=>quick()}/>
  </>
}
function solarText(day:string){
  const d=C.noon(day),sol=Solar.fromYmd(d.getFullYear(),d.getMonth()+1,d.getDate()),l=sol.getLunar()
  const festival=sol.getFestivals()[0]||l.getFestivals()[0]||''
  const term=l.getJieQi()
  return {brief:term||festival||(l.getDay()===1?l.getMonthInChinese()+'月':l.getDayInChinese()),full:festival||term||l.getMonthInChinese()+'月'+l.getDayInChinese()}
}
function calendarAmount(fen:number){
  const unit=fen>=1e14?1e14:fen>=1e10?1e10:fen>=1e6?1e6:0
  if(!unit)return raw(fen)
  const amount=fen/unit
  return Number(amount.toFixed(amount<10?2:amount<100?1:0))+(unit===1e14?'万亿':unit===1e10?'亿':'万')
}
export function Calendar(){
  const db=useDB(),nav=useNav(),quick=useQuick()
  const [date,setDate]=useState(today),m=date.slice(0,7),mon=db.settings.weekMonday
  const rows=rowsFor(db,m+'-01',lastDay(m)),byDate=group(rows,r=>r.date),day=byDate[date]||[]
  const slots=useMemo(()=>{
    const first=C.noon(m+'-01').getDay(),days=Number(lastDay(m).slice(8))
    return [...Array((first+(mon?6:0))%7).fill(''),...Array.from({length:days},(_,i)=>m+'-'+pad(i+1))] as string[]
  },[m,mon])
  const lunar=useMemo(()=>new Map(slots.filter(Boolean).map(s=>[s,solarText(s)])),[slots])
  const start=useRef<[number,number]>([0,0])
  const choose=useMonth(v=>setDate(v===monthNow()?today():v+'-01'))
  const shift=(n:number)=>{const t=shiftMonth(m,n);setDate(t+'-'+pad(Math.min(Number(date.slice(8)),Number(lastDay(t).slice(8)))))}
  const menu=()=>nav.menu('日历设置',[
    {label:'上个月',icon:ChevronLeft,act:()=>shift(-1)},{label:'下个月',icon:ChevronRight,act:()=>shift(1)},
    {label:mon?'改为周日开始':'改为周一开始',icon:CalendarDays,act:()=>change(s=>{s.settings.weekMonday=!mon})},
    {label:db.settings.lunar?'隐藏农历和节日':'显示农历和节日',icon:Leaf,act:()=>change(s=>{s.settings.lunar=!s.settings.lunar})},
    {label:'本月收支明细',icon:TextSearch,act:()=>nav.go('search',{start:m+'-01',end:lastDay(m)})}
  ])
  return <><main className="tab-main calendar scroll">
    <header className="cal-header">
      <button className="cal-title" onClick={()=>choose(m)}><h1>{monthTitle(m)}<ChevronDown size={15}/></h1><SummaryLine total={C.total(rows)}/></button>
      <div className="spacer"/><button className="today-btn" aria-label="回到今天" onClick={()=>setDate(today())}>今</button>
      <IconButton label="在选中日期记账" icon={CalendarPlus} cls="brand" onClick={()=>nav.go('edit',{date})}/><More onClick={menu}/>
    </header>
    <div className="cal-grid" onTouchStart={e=>{const t=e.touches[0];start.current=[t.clientX,t.clientY]}}
      onTouchEnd={e=>{const t=e.changedTouches[0],dx=t.clientX-start.current[0];if(Math.abs(dx)>48&&Math.abs(t.clientY-start.current[1])<34)shift(dx>0?-1:1)}}>
      {(mon?'一二三四五六日':'日一二三四五六').split('').map(k=><span key={k} className="day-name">{k}</span>)}
      {slots.map((d,i)=>{
        if(!d)return <span key={'empty'+i}/>
        const a=byDate[d],t=C.total(a||[]),weekend=[0,6].includes(C.noon(d).getDay())
        return <button className={'cal-day '+(d===date?'selected ':d>today()?'future ':weekend?'weekend ':'')+(d===today()?'today':'')} key={d} aria-label={a?.length?d+' 支出 '+money(t.expense)+' 收入 '+money(t.income):d} onClick={()=>setDate(d)}>
          <b>{Number(d.slice(8))}</b>{a?.length?<span className="cal-values" title={'支 '+money(t.expense)+'　收 '+money(t.income)}><i>-{calendarAmount(t.expense)}</i><i>+{calendarAmount(t.income)}</i></span>:<small>{db.settings.lunar?lunar.get(d)?.brief:''}</small>}
        </button>
      })}
    </div>
    <div className="cal-day-head"><span>{relative(date)||weekday(date)}　{db.settings.lunar?lunar.get(date)?.full:dayTitle(date)}</span><SummaryLine total={C.total(day)}/></div>
    {day.length?<BillList rows={day} dayOnly/>:<Empty title="当天还没有账单" icon={CalendarDays} action={()=>nav.go('edit',{date})} label={'记在'+dayTitle(date)}/>}
  </main><Fab action={()=>quick(date)}/></>
}
const grid=[
  ['auto','自动记账',WandSparkles],['plans','周期记账',Clock],['wishes','愿望清单',ClipboardList],['rules','分类关键词',MessageCircle],
  ['books','账本管理',BookMarked],['tags','标签管理',Tags],['categories','分类管理',LayoutGrid],['settings','更多设置',Settings2]
] as const
export function Me(){
  const db=useDB(),nav=useNav(),s=db.settings
  const days=new Set(db.records.map(r=>r.date)).size
  const pic=photo(s.avatar)
  return <main className="tab-main me scroll">
    <div className="profile-top"/>
    <button className="profile cover" onClick={()=>nav.go('profile')}>
      <Garden variant="profile"/><div className="avatar">{pic?<img src={pic}/>:<Mark size={56}/>}</div>
      <strong>{s.name}</strong><p>已坚持记账 {days} 天<br/>已记录 {db.records.length} 条账单</p>
    </button>
    <Card cls="upgrade"><Row label={s.plus?'高级功能已启用':'升级到高级版'} sub={s.plus?'自定义主题与大字模式':'免费开启，记账更轻松'} aside={<b className="soft-btn">{s.plus?'去设置':'去开通'}</b>} onClick={()=>nav.go('plus')} chevron={false}/></Card>
    <Card cls="tool-grid">{grid.map(([name,label,Icon])=><button key={name} onClick={()=>nav.go(name)}>
      <span><Icon size={22} strokeWidth={2.15}/></span>{label}
      {name==='auto'&&db.inbox.some(i=>i.status==='pending')&&<i/>}
    </button>)}</Card>
    <Card title="数据管理">
      <Row label="云同步" icon={Cloud} aside={android&&status().cloudUrl?<span className="income">已配置</span>:<span className="expense">未开启，数据仅存本地</span>} onClick={()=>nav.go('cloud')}/>
      <Row label="数据备份" icon={FolderSync} onClick={()=>nav.go('backup')}/>
      <Row label="导入导出" icon={FileInput} onClick={()=>nav.go('import')}/>
      <Row label="账单图片" icon={Images} onClick={()=>nav.go('photos')}/>
    </Card>
    <Card><Row label="实用工具" icon={Calculator} onClick={()=>nav.go('tools')}/><Row label="关于青穗记账" icon={CircleHelp} onClick={()=>nav.go('about')}/></Card>
    {!android&&<Card><Row label={preview?'切换到本地账本':'切换到示例账本'} sub="两种模式各自保存，和手机数据独立" icon={RefreshCcw} onClick={switchPreview}/>
      {preview&&<Row label="重置示例" icon={Archive} onClick={async()=>{if(await nav.ask('重置示例账本','将清除在示例模式下所做的修改，保留本地账本。','重置',true))resetDemo()}}/>}
    </Card>}
    <p className="signature">青穗记账 · 1.1.14</p>
  </main>
}
