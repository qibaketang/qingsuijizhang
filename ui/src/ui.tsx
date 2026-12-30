import React,{createContext,useContext,useEffect,useRef,useState,ReactNode} from 'react'
import {ChevronLeft,ChevronRight,EllipsisVertical,X,Plus,CalendarDays,Wallet,House,ChartPie,Smile,Mic,Utensils,ShoppingBag,
   Car,HeartPulse,BookOpen,Clapperboard,Ellipsis,Gift,Coins,Coffee,Soup,Fish,ScrollText as ToiletPaper,Beef,Croissant,Bike,TrainFront,
   ArrowRightLeft,Banknote,Shirt,ShoppingBasket,HandCoins,Tags,ReceiptText,Check,ScanLine,TriangleAlert,ArrowUpRight,ArrowDownLeft,Leaf,Search,CheckCircle2} from 'lucide-react'
import {Droplets,PlugZap,Flame,Phone,Home as HomeIcon,Building2,Brush,SquareParking,Gamepad2,LayoutGrid,Signpost} from 'lucide-react'
import type {LucideIcon} from 'lucide-react'
import {C,DB,Bill,Total,Kind,dayTitle,relative,weekday,money,raw,group,accName,typeName} from './domain'
import {change,useDB,toast} from './platform'
import {ReceiptArt} from './art'
export type Tab='home'|'calendar'|'assets'|'stats'|'me'
export interface Route{name:string,p:any,key:string}
export type Option={label:string,sub?:string,icon?:LucideIcon,act:()=>void,danger?:boolean,checked?:boolean}
export interface Nav {
  go:(name:string,p?:any)=>void,back:(depth?:number)=>void,root:(tab?:Tab)=>void,
  menu:(title:string,options:Option[])=>void,
  ask:(title:string,message:string,ok?:string,danger?:boolean)=>Promise<boolean>,
  input:(title:string,value?:string,placeholder?:string,mode?:'text'|'decimal'|'password'|'date'|'month')=>Promise<string|null>,
  setTab:(tab:Tab)=>void
}
export const NavContext=createContext<Nav>(null!)
export const useNav=()=>useContext(NavContext)
export function useTitle(title:string){useEffect(()=>{document.title=title+' · 青穗记账'},[title])}
export const tabs:[Tab,string,LucideIcon][]=[['home','首页',House],['calendar','日历',CalendarDays],['assets','资产',Wallet],['stats','统计',ChartPie],['me','我的',Smile]]
export function Dock({active}:{active:Tab}){
  const {setTab}=useNav()
  return <nav className="dock">{tabs.map(([id,label,Icon])=><button key={id} aria-current={id===active?'page':undefined} onClick={()=>setTab(id)}>
    <Icon size={22} strokeWidth={2.1} fill={active===id?'var(--soft)':'none'}/><span>{label}</span></button>)}</nav>
}
export function Fab({action,label='快捷记账',icon:Icon}:{action:()=>void,label?:string,icon?:LucideIcon}){
  return <button className="fab" aria-label={label} onClick={action}>{Icon?<Icon size={28}/>:<><ScanLine className="scan" size={31}/><Mic size={19} strokeWidth={2.6}/><Plus className="fabplus" size={14} strokeWidth={3.6}/></>}</button>
}
export function IconButton({icon:Icon,label,onClick,size=22,cls='',disabled=false}:{icon:LucideIcon,label:string,onClick:()=>void,size?:number,cls?:string,disabled?:boolean}){
  return <button aria-label={label} type="button" title={label} className={'icon-btn '+cls} disabled={disabled} onClick={onClick}><Icon size={size}/></button>
}
export function More({onClick}:{onClick:()=>void}){return <IconButton label="更多" icon={EllipsisVertical} size={25} cls="brand" onClick={onClick}/>}
export function Page({title,action,children,footer,cls='',close}:{title:ReactNode,action?:ReactNode,children:ReactNode,footer?:ReactNode,cls?:string,close?:()=>void}){
  const nav=useNav()
  return <div className={'page '+cls}>
    <header className="bar"><IconButton icon={ChevronLeft} label="返回" onClick={close||(()=>nav.back())} size={28}/><h1>{title}</h1><div className="spacer"/>{action}</header>
    <main className="page-main scroll">{children}</main>{footer&&<footer className="footer">{footer}</footer>}
  </div>
}
export function Card({children,cls='',title}:{children:ReactNode,cls?:string,title?:string}){
  return <section className={'card '+cls}>{title&&<h3 className="card-label">{title}</h3>}{children}</section>
}
export function Primary({onClick,children,disabled=false,cls='',icon:Icon}:{onClick:()=>void,children:ReactNode,disabled?:boolean,cls?:string,icon?:LucideIcon}){
  return <button type="button" className={'primary '+cls} disabled={disabled} onClick={onClick}>{Icon&&<Icon size={21}/>} {children}</button>
}
export function Toggle({on,onChange,label,disabled=false}:{on:boolean,onChange:(v:boolean)=>void,label:string,disabled?:boolean}){
  return <button type="button" className="toggle" role="switch" aria-label={label} aria-checked={on} disabled={disabled} onClick={e=>{e.stopPropagation();onChange(!on)}}><i/></button>
}
export function Row({label,sub,icon:Icon,aside,onClick,chevron,cls='',active}:{label:ReactNode,sub?:ReactNode,icon?:LucideIcon,aside?:ReactNode,onClick?:()=>void,chevron?:boolean,cls?:string,active?:boolean}){
  const Tag=onClick?'button':'div'
  return <Tag className={'row '+cls+(active?' active':'')} onClick={onClick}>
    {Icon&&<Icon size={21} strokeWidth={1.95}/>}<div className="label"><div>{label}</div>{sub&&<small>{sub}</small>}</div>
    {aside!=null&&<div className="aside">{aside}</div>}{(chevron??!!onClick)&&<ChevronRight className="chev" size={19}/>}</Tag>
}
export function SwitchRow({label,sub,on,change,icon,disabled}:{label:string,sub?:ReactNode,on:boolean,change:(on:boolean)=>void,icon?:LucideIcon,disabled?:boolean}){
  return <Row label={<span className="toggle-label" onClick={()=>!disabled&&change(!on)}>{label}</span>} icon={icon} sub={sub} aside={<Toggle on={on} disabled={disabled} onChange={change} label={label}/>}/>
}
export function Hint({children,id,tone='green',click}:{children:ReactNode,id?:string,tone?:'green'|'red'|'gold',click?:()=>void}){
  const db=useDB()
  if(id&&db.settings.dismissed.includes(id))return null
  return <div className={'hint '+tone}>{click?<button onClick={click}>{children}</button>:<div>{children}</div>}
    {id&&<IconButton label="关闭提示" icon={X} onClick={()=>change(s=>s.settings.dismissed.push(id))} size={13}/>}</div>
}
export function Seg<T extends string>({items,value,pick,cls=''}:{items:[T,string][],value:T,pick:(v:T)=>void,cls?:string}){
  return <div className={'seg '+cls}>{items.map(([id,label])=><button type="button" aria-pressed={value===id} key={id} onClick={()=>pick(id)}>{label}</button>)}</div>
}
export function Field({label,children,cls=''}:{label:ReactNode,children:ReactNode,cls?:string}){
  return <label className={'field '+cls}><span>{label}</span>{children}</label>
}
export function MoneyInput({value,set,placeholder='0.00',signed=false}:{value:string,set:(s:string)=>void,placeholder?:string,signed?:boolean}){
  return <input type="text" inputMode="decimal" value={value} placeholder={placeholder} maxLength={15} onChange={e=>{
    const v=e.target.value.replace('。','.').replace('，','.').replace(/,/g,'')
    if((signed?/^-?\d{0,10}(?:\.\d{0,2})?$/:/^\d{0,10}(?:\.\d{0,2})?$/).test(v))set(v)
  }} onBlur={()=>{if(value.startsWith('.'))set('0'+value)}}/>
}
export function AccountSelect({value,set,book,empty='不关联账户',omit=''}:{value:string,set:(v:string)=>void,book:string,empty?:string,omit?:string}){
  const db=useDB()
  return <select value={value} onChange={e=>set(e.target.value)}><option value="">{empty}</option>
    {db.accounts.filter(a=>a.book===book&&a.id!==omit).map(a=><option value={a.id} key={a.id}>{a.name}</option>)}</select>
}
export function Empty({title,sub,action,label='添加',small=true,icon:Icon}:{title:string,sub?:ReactNode,action?:()=>void,label?:string,small?:boolean,icon?:LucideIcon}){
  return <div className={'empty'+(small?'':' big')}>{Icon?<Icon className="empty-icon" size={30}/>:<ReceiptArt small={small}/>}
    <strong>{title}</strong>{sub&&<p>{sub}</p>}{action&&<button className="soft-btn" onClick={action}>{label}</button>}</div>
}
export const iconMap:Record<string,LucideIcon>={utensils:Utensils,bag:ShoppingBag,house:House,car:Car,heart:HeartPulse,book:BookOpen,film:Clapperboard,dots:Ellipsis,gift:Gift,wallet:Wallet,coins:Coins,coffee:Coffee,soup:Soup,fish:Fish,paper:ToiletPaper,beef:Beef,bread:Croissant,bike:Bike,train:TrainFront,shirt:Shirt,basket:ShoppingBasket,tags:Tags,hand:HandCoins,leaf:Leaf,receipt:ReceiptText}
const specific:Record<string,LucideIcon>={'其他':LayoutGrid,'话费宽带':Phone,'电费':PlugZap,'水费':Droplets,'燃气费':Flame,'物业费':Building2,'房租还贷':HomeIcon,'车位费':SquareParking,'家政清洁':Brush,'文化娱乐':Gamepad2,'交通出行':Signpost,'早餐':Coffee,'晚餐':Soup,'午餐':Utensils,'生鲜食品':Fish,'日常家居':ToiletPaper,'公交地铁':TrainFront,'工资':Banknote,'服饰鞋包':Shirt,'日用品':ShoppingBasket,'收款':HandCoins,'零食':Croissant,'饮料':Coffee,'外卖':Bike,'红包':Gift}
export function CatIcon({name,size=21}:{name:string,size?:number}){
  const db=useDB()
  const icon=db.categories.find(c=>c.name===name)?.icon
  const Icon=name==='账户转账'?ArrowRightLeft:specific[name.slice(name.indexOf('-')+1)]||iconMap[icon||'']||ReceiptText
  return <Icon size={size} strokeWidth={2.05}/>
}
export function SummaryLine({total,hideBalance=false}:{total:Total,hideBalance?:boolean}){
  return <span className="summary-line">
    <span>收 <b className="income">{money(total.income)}</b></span>
    <span>支 <b className="expense">{money(total.expense)}</b></span>
    {!hideBalance&&<span>余 <b>{money(total.balance)}</b></span>}
  </span>
}
export function Money({row,hidden=false}:{row:Bill,hidden?:boolean}){
  return <span className={'money '+row.type}>{hidden?'••••':(row.type==='out'?'-':row.type==='in'?'+':'')+money(row.cents)}</span>
}
export function BillRow({row,hidden=false}:{row:Bill,hidden?:boolean}){
  const nav=useNav(),db=useDB()
  const subtitle=row.type==='move'?accName(db,row.account)+' → '+accName(db,row.to):[row.merchant,row.note!==row.merchant?row.note:'',...row.tags.map(t=>'#'+t)].filter(Boolean).join(' · ')||row.time+' · '+row.source
  return <button className="bill-row" onClick={()=>nav.go('bill',{id:row.id})}>
    <CatIcon name={row.category}/>
    <div className="bill-line">
      <div className="bill-main">
        <span className="truncate">{row.category}</span>
        <span className="bill-amount"><Money row={row} hidden={hidden}/></span>
      </div>
      <div className="bill-meta">
        <small>{subtitle}</small>
        {(row.claim||row.excluded||row.discount>0&&!hidden)&&<span className="bill-flags">
          {row.claim&&<em>{row.claim.received>=row.cents?'已报':'待报'}</em>}
          {row.excluded&&<em>不计</em>}
          {row.discount>0&&!hidden&&<>
            <em>惠{raw(row.discount)}</em><s aria-label={'原价 '+money(row.cents+row.discount)}>{money(row.cents+row.discount)}</s>
          </>}
        </span>}
      </div>
    </div>
  </button>
}
export function BillList({rows,dayOnly=false,hidden=false,empty='还没有账单',limit=80}:{rows:Bill[],dayOnly?:boolean,hidden?:boolean,empty?:string,limit?:number}){
  const [max,setMax]=useState(limit)
  const all=group(rows,r=>r.date)
  if(!rows.length)return <Empty title={empty} icon={ReceiptText}/>
  let used=0
  return <>{Object.entries(all).map(([date,arr])=>{
    if(used>=max)return null
    const part=arr.slice(0,max-used)
    used+=part.length
    return <div className="bill-day" key={date}>
      {!dayOnly&&<div className="day-heading"><div><strong>{dayTitle(date)}</strong> {relative(date)} <span>{weekday(date)}</span></div>
        {!hidden&&<SummaryLine total={C.total(arr)} hideBalance/>}</div>}
      <Card cls="bill-card">{part.map(r=><BillRow key={r.id} row={r} hidden={hidden}/>)}</Card>
    </div>
  })}{rows.length>max&&<button className="more-btn" onClick={()=>setMax(m=>m+limit)}>显示更多 · 还有 {rows.length-max} 笔</button>}</>
}
export function TimeStamp({at}:{at:number}){const d=new Date(at);return <>{C.date(d)} {C.time(d)}</>}
export function removeAction(nav:Nav,title:string,message:string,action:()=>void){
  return async()=>{if(await nav.ask(title,message,'删除',true))action()}
}
export function Progress({value}:{value:number}){
  return <div className={'progress'+(value>1?' over':'')}><i style={{width:Math.max(0,Math.min(100,value*100))+'%'}}/></div>
}
export function DeleteButton({onClick,children='删除'}:{onClick:()=>void,children?:ReactNode}){return <button type="button" className="danger-btn" onClick={onClick}>{children}</button>}
export function Save({onClick,label='保存',disabled=false}:{onClick:()=>void,label?:string,disabled?:boolean}){return <button type="button" className="bar-save" onClick={onClick} disabled={disabled}>{label}</button>}
export function SearchField({q,set,placeholder='搜索分类、商家、备注或金额'}:{q:string,set:(s:string)=>void,placeholder?:string}){return <div className="search-field"><Search size={19}/><input type="search" placeholder={placeholder} value={q} onChange={e=>set(e.target.value)}/></div>}
