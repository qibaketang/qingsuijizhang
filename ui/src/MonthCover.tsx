import React,{useLayoutEffect,useRef,useState} from 'react'
import {ChevronDown,ChevronRight} from 'lucide-react'
import {lastDay,money,monthTitle,Total} from './domain'
import {Garden} from './art'
import {useNav} from './ui'

type Value={text:string,scale:number,short:boolean}

// Only the glyphs may shrink. The line boxes, columns and illustration stay put.
// Amounts remain integer cents. Rounding here is strictly a presentation choice.
function fitAmount(node:HTMLElement,ctx:CanvasRenderingContext2D,cents:number|null,primary:boolean):Value {
  const exact=cents===null?'设置预算':money(cents)
  const style=getComputedStyle(node)
  ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily
  const width=node.clientWidth-3
  const scale=(s:string)=>Math.min(1,width/Math.max(1,ctx.measureText(s).width))
  const min=primary ? .61 : .8
  for(const text of [exact,exact.replace(/,/g,'')]){
    const k=scale(text)
    if(k>=min||cents===null)return {text,scale:k,short:false}
  }
  const v=cents!,n=Math.abs(v)
  const [unit,name]:[number,string]=n>=1e14?[1e14,'万亿']:n>=1e10?[1e10,'亿']:[1e6,'万']
  for(let digits=2;digits>=0;digits--){
    const val=Number((n/unit).toFixed(digits))
    const text=(Math.round(val*unit)===n?'':'≈')+(v<0?'-':'')+val+name
    const k=scale(text)
    if(k>=min||digits===0)return {text,scale:k,short:true}
  }
  return {text:exact,scale:scale(exact),short:false}
}

export function MonthCover({month,prefix,total,remaining,selectMonth}:{
  month:string,prefix:string,total:Total,remaining:number|null,selectMonth:()=>void
}){
  const nav=useNav(),root=useRef<HTMLElement>(null)
  const {income,balance,expense}=total
  const [values,setValues]=useState<Value[]>([])
  useLayoutEffect(()=>{
    const holder=root.current!
    const ctx=document.createElement('canvas').getContext('2d')
    if(!ctx)return
    const cells=Array.from(holder.querySelectorAll<HTMLElement>('.cover-value'))
    const fit=()=>{
      // The home layer is hidden while a bill is being edited. Measure on return.
      if(!holder.clientWidth)return
      const data=[income,balance,remaining,expense]
      const fitted=cells.map((el,i)=>fitAmount(el,ctx,data[i],i===3))
      const common=Math.min(...fitted.slice(0,3).map(v=>v.scale))
      for(let i=0;i<3;i++)fitted[i].scale=common
      setValues(prev=>fitted.every((v,i)=>prev[i]?.text===v.text&&prev[i].scale===v.scale&&prev[i].short===v.short)?prev:fitted)
    }
    fit()
    if(typeof ResizeObserver==='undefined'){
      window.addEventListener('resize',fit)
      return ()=>window.removeEventListener('resize',fit)
    }
    const observer=new ResizeObserver(fit)
    cells.forEach(el=>observer.observe(el))
    return ()=>observer.disconnect()
  },[income,balance,remaining,expense])
  const incomeDetails=()=>nav.go('search',{type:'in',start:month+'-01',end:lastDay(month)})
  const expenseDetails=()=>nav.go('search',{type:'out',start:month+'-01',end:lastDay(month)})
  const cells=[
    {label:prefix+'收入',exact:money(income),act:incomeDetails},
    {label:prefix+'结余',exact:money(balance),act:()=>nav.setTab('stats')},
    {label:'剩余月预算',exact:remaining===null?'设置预算':money(remaining),act:()=>nav.go('budget',{month})},
    {label:prefix+'支出',exact:money(expense),act:expenseDetails}
  ]
  const value=(i:number)=><span style={{fontSize:(values[i]?.scale??1)+'em'}}>{values[i]?.text??cells[i].exact}</span>
  const showExact=()=>nav.menu(monthTitle(month)+' · 金额明细',cells.map(({label,exact,act})=>({
    label:label+'　'+exact,act
  })))
  return <section className="cover home-cover" ref={root} aria-label={monthTitle(month)+'收支'}>
    <div className="cover-row">
      {cells.slice(0,3).map(({label,exact,act},i)=><button key={label} onClick={act} aria-label={label+' '+exact}>
        <span>{label}</span><b className="cover-value" title={exact}>{value(i)}</b>
      </button>)}
    </div>
    <div className="cover-bottom">
      <Garden/>
      <button className="month-spend" onClick={selectMonth} aria-label={'选择月份，当前'+monthTitle(month)+'，支出 '+cells[3].exact+' 元'}>
        <span>{prefix}支出(元) <ChevronDown size={14}/></span>
        <strong className="cover-value" title={cells[3].exact}>{value(3)}</strong>
      </button>
      {values.some(v=>v.short)&&<button className="cover-exact" onClick={showExact}>金额明细<ChevronRight size={13}/></button>}
    </div>
  </section>
}
