import React,{useMemo,useState} from 'react'
import {ChartNoAxesCombined,ChartNoAxesColumn,ChartLine,ChevronDown,ChevronLeft,ChevronRight,ChevronUp,Maximize,ReceiptText,Search,Settings2,FileDown,Wallet,CalendarDays} from 'lucide-react'
import {C,Bill,DB,dayTitle,group,inBook,lastDay,money,monthNow,monthTitle,pad,raw,rowsFor,shiftMonth,today,typeName} from './domain'
import {change,toast,useDB} from './platform'
import {BillList,Card,CatIcon,Empty,Field,IconButton,More,Page,Row,Seg,SummaryLine,useNav} from './ui'

type Metric='expense'|'income'|'balance'
type Scope='day'|'month'|'year'|'custom'
type Point={label:string,start:string,end:string,v:number}
function pointFilter(point:Point,metric:Metric){
  const hour=parseInt(point.label,10)
  const period=point.label.endsWith('时')?{after:pad(hour)+':00',before:pad(hour+1)+':59'}:{}
  return {start:point.start,end:point.end,...period,type:metric==='income'?'in':metric==='expense'?'out':'',onlyStats:true}
}
const labels={expense:'支出',income:'收入',balance:'结余'}
const scopeLabels={day:'日',month:'月',year:'年',custom:''}
const colors={expense:'var(--red)',income:'var(--brand)',balance:'var(--dark)',asset:'var(--dark)'}
const axis=(n:number)=>Math.abs(n)>=1000000?Number((n/1000000).toFixed(1))+'万':Math.abs(n)>=100000?Number((n/100000).toFixed(1))+'k':Number((n/100).toFixed(2)).toString()
function buckets(start:string,end:string,scope:Scope,rows:Bill[],db:DB,account:string){
  if(!C.validDate(start)||!C.validDate(end)||end<start)return []
  const days=Math.round((+C.noon(end)- +C.noon(start))/86400000)+1
  const slots:{start:string,end:string,label:string,rows:Bill[]}[]=[]
  if(scope==='day'){
    for(let k=0;k<24;k+=2)slots.push({start,end,label:k+'时',rows:rows.filter(r=>Math.floor(+r.time.slice(0,2)/2)*2===k)})
  }else if(scope==='year'||days>62&&days<=1096){
    let cur=start.slice(0,7)
    while(cur<=end.slice(0,7)){
      const m=cur,first=start>m+'-01'?start:m+'-01',last=end<lastDay(m)?end:lastDay(m)
      slots.push({start:first,end:last,label:+m.slice(5)+'月',rows:rows.filter(r=>r.date.startsWith(m))})
      cur=shiftMonth(m,1)
    }
  }else{
    const step=Math.ceil(days/46)
    for(let i=0;i<days;i+=step){
      const lo=C.plusDays(start,i),hi=C.plusDays(start,Math.min(i+step-1,days-1))
      slots.push({start:lo,end:hi,label:days>1096?lo.slice(0,4):days>31?lo.slice(5):String(+lo.slice(8)),rows:rows.filter(r=>r.date>=lo&&r.date<=hi)})
    }
  }
  return slots.map((slot,i)=>{
    const t=C.total(slot.rows)
    let pos=0
    if(scope==='day'){
      const prior=C.positions(db,db.current,C.plusDays(start,-1))
      pos=account?prior.balances[account]||0:prior.net
      const cutoff=pad(i*2+1)+':59'
      for(const r of rows.filter(r=>r.time<=cutoff)){
        if(r.account&&(!account||account===r.account))pos+=r.type==='in'?r.cents:-r.cents
        if(r.to&&(!account||account===r.to))pos+=r.cents
      }
      if(i===11){const close=C.positions(db,db.current,end);pos=account?close.balances[account]:close.net}
    }else{
      const p=C.positions(db,db.current,slot.end)
      pos=account?p.balances[account]:p.net
    }
    return {...slot,...t,asset:pos}
  })
}
function Plot({values,color,line=false,area=false,onPoint,tall=false}:{values:Point[],color:string,line?:boolean,area?:boolean,onPoint?:(p:Point)=>void,tall?:boolean}){
  const [selected,setSelected]=useState(-1)
  const id=React.useId().replace(/:/g,'')
  if(!values.length)return <Empty icon={CalendarDays} title="请选择有效日期"/>
  const W=346,H=tall?248:153,L=46,R=8,T=16,B=25,h=H-T-B,w=W-L-R
  const list=values.map(p=>p.v)
  let hi=Math.max(...list),lo=Math.min(...list)
  if(!area){hi=Math.max(0,hi);lo=Math.min(0,lo)}
  if(hi===lo){const delta=Math.max(100,Math.ceil(Math.abs(hi)*.06));hi+=delta;lo-=delta}
  const diff=(hi-lo)/4,pow=10**Math.floor(Math.log10(diff)),step=Math.max(1,Math.ceil(diff/pow)*pow)
  const min=Math.floor(lo/step)*step,max=Math.ceil(hi/step)*step
  const y=(n:number)=>T+h*(max-n)/(max-min)
  const zero=y(0),slice=w/values.length
  const x=(i:number)=>L+(i+.5)*slice
  const pts=list.map((n,i)=>x(i)+','+y(n)).join(' ')
  const ticks=Array.from({length:Math.round((max-min)/step)+1},(_,i)=>min+step*i)
  const every=Math.ceil(values.length/(values[0].label.length>=3?6:13))
  const point=values[selected]
  return <div className="plot">
    <svg viewBox={'0 0 '+W+' '+H} role="img" aria-label={'趋势图，最低 '+money(Math.min(...list))+'，最高 '+money(Math.max(...list))}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor={color} stopOpacity=".19"/><stop offset="1" stopColor={color} stopOpacity="0"/></linearGradient></defs>
      {ticks.map((n,i)=><g key={i}><path d={'M'+L+' '+y(n)+'H'+(W-R)} stroke={n===0?'#aabbb8':'#edf2ef'} strokeWidth=".75"/><text x={L-6} y={y(n)+3} textAnchor="end">{axis(n)}</text></g>)}
      <path d={'M'+L+' '+T+'V'+(T+h)+'H'+(W-R)} stroke="#b7c5bf" strokeWidth=".75" fill="none"/>
      {line?<>{area&&<polygon points={x(0)+','+(T+h)+' '+pts+' '+x(list.length-1)+','+(T+h)} fill={'url(#'+id+')'}/>}
        <polyline fill="none" points={pts} strokeWidth={2.2} stroke={color} strokeLinecap="round" strokeLinejoin="round"/>
        {values.length===1&&<circle cx={x(0)} cy={y(values[0].v)} r="3" fill={color}/>}</>:
        list.map((n,i)=>n!==0?<rect key={i} x={x(i)-Math.min(14,slice*.56)/2} width={Math.min(14,slice*.56)} y={n>0?Math.min(y(n),zero-1):zero} rx={Math.min(2,slice/3)}
          height={Math.max(1,Math.abs(y(n)-zero))} fill={n<0?'var(--red)':color}/>:null)}
      {point&&<><path d={'M'+x(selected)+' '+T+'v'+h} stroke={color} strokeDasharray="3 3"/><circle cx={x(selected)} cy={y(point.v)} r="3" fill={color} stroke="#fff"/></>}
      {values.map((v,i)=><g key={i} onClick={()=>setSelected(i)}>{i%every===0&&<text x={x(i)} y={H-7} textAnchor="middle">{v.label}</text>}
        <rect x={L+i*slice} y={0} width={slice} height={H} fill="transparent"><title>{v.label+' · '+money(v.v)}</title></rect></g>)}
    </svg>
    {point&&<button className="chart-tip" onClick={()=>onPoint?.(point)}>{point.start}{point.end!==point.start?' 至 '+point.end:point.label.includes('时')?' '+point.label:''}　<strong>{money(point.v)}</strong>{onPoint&&<ChevronRight size={14}/>}</button>}
  </div>
}
function Flow({rows,start,end}:{rows:Bill[],start:string,end:string}){
  const nav=useNav()
  const [detail,D]=useState<'first'|'all'>('first')
  const [dir,A]=useState<'out'|'in'>('out')
  const buckets=group(rows.filter(r=>r.type===dir&&!r.excluded),r=>detail==='first'?r.category.split('-')[0]:r.category)
  const ranked=Object.entries(buckets).map(([name,list])=>({name,cents:list.reduce((n,r)=>n+r.cents,0),count:list.length})).sort((a,b)=>b.cents-a.cents)
  const sum=ranked.reduce((n,r)=>n+r.cents,0),color=dir==='out'?'var(--red)':'var(--brand)'
  let y0=15
  const shown=ranked.slice(0,8),h=Math.max(94,shown.length*37+6),total=shown.reduce((t,r)=>t+r.cents,0)
  const detailOf=(category:string)=>nav.go('search',{start,end,category,type:dir,onlyStats:true})
  return <Card cls="stats-card">
    <div className="stats-header"><h2>收支对比</h2><Seg items={[['first','一级分类'],['all','全部']]} value={detail} pick={D}/></div>
    <div className="flow-tabs"><button className={dir==='out'?'expense':''} onClick={()=>A('out')}>支出 {money(C.total(rows).expense)}</button>
      <button className={dir==='in'?'income':''} onClick={()=>A('in')}>收入 {money(C.total(rows).income)}</button></div>
    {!sum?<Empty title={'这段时间没有'+typeName[dir]} icon={ReceiptText}/>:<>
      <svg className="flow" viewBox={'0 0 340 '+h}>
        {shown.map((v,i)=>{
          const y=y0,y1=3+(h-6)/shown.length*(i+.5),wide=(h-30)*v.cents/total,bar=Math.max(3,Math.min(27,wide))
          y0+=wide
          return <g key={i} onClick={()=>detailOf(v.name)}>
            <path d={'M38 '+y+' C100 '+y+' 120 '+(y1-bar/2)+' 193 '+(y1-bar/2)+' v'+bar+' C120 '+(y1+bar/2)+' 100 '+(y+wide)+' 38 '+(y+wide)+' Z'} fill={color} opacity={.23-i*.012}/>
            <rect x="33" y={y} height={wide} width="6" fill={color} opacity=".7"/>
            <rect x="190" y={y1-bar/2} height={bar} width="6" fill={color} rx="1"/>
            <text x="204" y={y1+4} fontSize="11" fill={color}>{v.name.split('-').pop()!.slice(0,6)}</text>
            <text x="336" y={y1+4} textAnchor="end" fontSize="11" fill={color}>{money(v.cents)}</text>
          </g>
        })}
      </svg>
      {ranked.map(v=><button key={v.name} className="rank" onClick={()=>detailOf(v.name)}><CatIcon name={v.name} size={18}/><span className="truncate">{v.name}</span><small>{v.count} 笔 · {(v.cents/sum*100).toFixed(1)}%</small><b>{money(v.cents)}</b><ChevronRight size={15}/></button>)}
    </>}
  </Card>
}
export function Stats(){
  const db=useDB(),nav=useNav()
  const [scope,S]=useState<Scope>('month'),[metric,M]=useState<Metric>('expense')
  const [date,D]=useState(today),[from,F]=useState(monthNow()+'-01'),[to,T]=useState(today)
  const [account,A]=useState(''),[line,L]=useState(false),[more,B]=useState(false)
  const now=monthNow(),m=date.slice(0,7),year=date.slice(0,4)
  const start=scope==='day'?date:scope==='month'?m+'-01':scope==='year'?year+'-01-01':from
  const end=scope==='day'?date:scope==='month'?lastDay(m):scope==='year'?year+'-12-31':to
  const valid=C.validDate(start)&&C.validDate(end)&&end>=start
  const a=db.accounts.find(k=>k.id===account&&k.book===db.current)
  const rows=useMemo(()=>valid?rowsFor(db,start,end):[],[db,start,end,valid])
  const t=C.total(rows),prefix=scopeLabels[scope]
  const data=useMemo(()=>buckets(start,end,scope,rows,db,a?.id||''),[start,end,scope,rows,db,a])
  const values=data.map(v=>({label:v.label,start:v.start,end:v.end,v:v[metric]}))
  const asset=data.map(v=>({label:v.label,start:v.start,end:v.end,v:v.asset}))
  const months=Array.from({length:24},(_,i)=>shiftMonth(now,-i))
  const years=Array.from({length:12},(_,i)=>Number(now.slice(0,4))-i)
  const details=(p:Point)=>nav.go('search',pointFilter(p,metric))
  const selectMonth=async()=>{const val=await nav.input('选择月份',m,'','month');if(val&&C.validDate(val+'-01'))D(val+'-01')}
  return <main className="tab-main stats scroll">
    <div className="stats-head">
      <div className="inline-control"><Seg<Scope> cls="plain" items={[['day','日常'],['month','月统计'],['year','年统计'],['custom','自定义']]} value={scope} pick={S}/>
        <div className="spacer"/><More onClick={()=>nav.menu('统计选项',[
          {label:'本期明细',icon:Search,act:()=>nav.go('search',{start,end})},{label:'按月选择',icon:CalendarDays,act:()=>{S('month');selectMonth()}},
          {label:'导出本期账单',icon:FileDown,act:()=>nav.go('import',{start,end})}
        ])}/></div>
      {scope==='month'?<div className="month-scroll"><button onClick={selectMonth}>{year}</button>
        {(!months.includes(m)?[m,...months]:months).map(v=><button key={v} className={m===v?'picked':''} onClick={()=>D(v+'-01')}>{v===now?'本月':v===shiftMonth(now,-1)?'上月':v.endsWith('-12')||v===m&&v.slice(0,4)!==now.slice(0,4)?monthTitle(v):Number(v.slice(5))+'月'}</button>)}</div>:
       scope==='year'?<div className="month-scroll">{Array.from(new Set([...(years.includes(Number(year))?[]:[Number(year)]),...years])).map(v=><button className={v===Number(year)?'picked':''} key={v} onClick={()=>D(v+'-01-01')}>{v}年</button>)}</div>:
       scope==='day'?<div className="month-controls"><IconButton label="前一天" icon={ChevronLeft} onClick={()=>D(C.plusDays(date,-1))}/><input type="date" value={date} onChange={e=>C.validDate(e.target.value)&&D(e.target.value)}/><button className="brand" onClick={()=>D(today())}>今天</button><IconButton label="后一天" icon={ChevronRight} onClick={()=>D(C.plusDays(date,1))}/></div>:
       <div className="date-range"><input aria-label="开始日期" type="date" value={from} onChange={e=>F(e.target.value)}/><span>至</span><input aria-label="结束日期" type="date" value={to} onChange={e=>T(e.target.value)}/></div>}
    </div>
    {!valid?<Empty title="请选择有效的起止日期" icon={CalendarDays}/>:<>
      <button className={'period-total'+([t.income,t.expense,t.balance].some(n=>money(n).length>9)?' long-amounts':'')} onClick={()=>B(!more)}>
        <div>{(['expense','income','balance'] as Metric[]).map(k=><span key={k}>{prefix+labels[k]}<b>{money(t[k])}</b></span>)}</div>
        {more&&<p>共 {rows.filter(r=>!r.excluded&&r.type!=='move').length} 笔收支　优惠 {money(t.discount)}　日均支出 {money(Math.round(t.expense/(Math.round((+C.noon(end)- +C.noon(start))/86400000)+1)))}</p>}
        {more?<ChevronUp size={15}/>:<ChevronDown size={15}/>}
      </button>
      <Card cls="stats-card">
        <div className="stats-header"><button onClick={()=>nav.go('chart',{values,color:colors[metric],line,title:labels[metric]+'趋势',start,end,metric})}><h2>收支统计</h2><Maximize size={14}/></button>
          <div className="spacer"/><IconButton label={line?'切换柱状图':'切换折线图'} icon={line?ChartNoAxesColumn:ChartLine} size={18} onClick={()=>L(!line)}/>
          <Seg<Metric> items={[['expense','支出'],['income','收入'],['balance','结余']]} value={metric} pick={M}/></div>
        <Plot key={metric+start+end} values={values} color={colors[metric]} line={line} onPoint={details}/>
      </Card>
      <Card cls="stats-card">
        <div className="stats-header"><button onClick={()=>nav.menu('资产走势',[{label:'净资产',checked:!a,act:()=>A('')},...inBook(db.accounts,db.current).map(k=>({label:k.name,checked:a?.id===k.id,act:()=>A(k.id)}))])}>
          <h2>{a?a.name+'走势':'资产走势'}</h2><ChevronDown size={18}/></button><div className="spacer"/><IconButton label="展开资产走势" icon={Maximize} size={14} onClick={()=>nav.go('chart',{values:asset,color:colors.asset,line:true,title:'资产走势',start,end})}/></div>
        <Plot key={'assets'+start+end+account} values={asset} color={colors.asset} line area/>
      </Card>
      <Flow rows={rows} start={start} end={end}/>
      <Card><Row label="查看本期账单" icon={ReceiptText} aside={rows.length+' 笔'} onClick={()=>nav.go('search',{start,end})}/></Card>
    </>}
  </main>
}
export function ExpandedChart({p}:{p:any}){
  const nav=useNav()
  return <Page title={p.title}>
    <Card cls="stats-card"><h3>{p.start} 至 {p.end}</h3><Plot values={p.values} color={p.color} line={p.line} tall/></Card>
    <Card>{p.values.map((v:Point,i:number)=><Row key={i} label={v.start+(v.end!==v.start?' 至 '+v.end:v.label.includes('时')?' '+v.label:'')} aside={money(v.v)} onClick={p.metric?()=>nav.go('search',pointFilter(v,p.metric)):undefined}/>)}</Card>
  </Page>
}
