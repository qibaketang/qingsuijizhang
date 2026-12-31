import React,{useEffect,useState} from 'react'
import {Activity,ChevronDown,Clock,Download,RefreshCw,Trash2} from 'lucide-react'
import {bus,native,problem,saveFile,toast} from './platform'
import {Card,IconButton,Page,Primary,useNav} from './ui'
import './receipt-diagnostics.css'

type Trace={id:number,at:string,source:string,entry:string,nodes:number,fields:string[],flow:[string,number][]}
type Report={
  version:string,started:string,remaining:number,total:number,limit:number,
  screenEnabled:boolean,notificationEnabled:boolean,detailsEnabled:boolean,
  screenConnected:boolean,notificationConnected:boolean,labels:Record<string,string>,rows:Trace[]
}
type Action='start'|'stop'|'clear'|'read'
function snapshot(action:Action='read'){return native<Report>('receiptDiagnostics',{action})}
function service(enabled:boolean,connected:boolean){return !enabled?'未开启':connected?'已连接':'未连接'}
function TraceRow({row,labels}:{row:Trace,labels:Report['labels']}){
  const [last,ms]=row.flow[row.flow.length-1]
  return <details className="trace-row">
    <summary>
      <div><small>#{row.id}　{row.at}</small><strong>{labels[row.source]} · {labels[row.entry]}</strong>
        <span>{labels[last]}</span></div>
      <small>{ms} ms</small><ChevronDown size={17}/>
    </summary>
    {(row.nodes>=0||row.fields.length>0)&&<p>
      {row.nodes>=0&&<span>{row.nodes>=481?'超过 480':row.nodes} 个控件　</span>}
      {row.fields.map(f=>labels['FIELD_'+f]).join('、')||'未匹配字段'}
    </p>}
    <ol>{row.flow.map(([step,delay],i)=><li key={i}><time>+{delay} ms</time>{labels[step]}</li>)}</ol>
  </details>
}

export function ReceiptDiagnosticsPage(){
  const nav=useNav()
  const [report,setReport]=useState<Report>(()=>snapshot())
  const [seconds,setSeconds]=useState(0)
  const running=report.remaining>0
  function update(action:Action='read'){
    try{setReport(snapshot(action))}catch(e){problem(e)}
  }
  useEffect(()=>{
    function refresh(){update()}
    function resume(e:Event){if((e as CustomEvent).detail?.type==='resume')refresh()}
    bus.addEventListener('native',resume)
    window.addEventListener('focus',refresh)
    return ()=>{bus.removeEventListener('native',resume);window.removeEventListener('focus',refresh)}
  },[])
  useEffect(()=>{
    if(!report.remaining)return
    const until=Date.now()+report.remaining
    function tick(){
      const remaining=Math.ceil((until-Date.now())/1000)
      setSeconds(Math.max(0,remaining))
      if(remaining<=0)update()
    }
    tick()
    const timer=setInterval(tick,1000)
    return ()=>clearInterval(timer)
  },[report])
  async function start(){
    if(await nav.ask('开始本机诊断？','将替换上次诊断，记录应用类别、时间、识别步骤和字段有无。10 分钟后自动停止，随时可以清空。不会改变自动记账设置。','开始记录'))update('start')
  }
  async function clear(){
    if(await nav.ask('清空诊断？','会停止记录并删除本机诊断历史。账本和已经导出的文件不受影响。','确认清空',true))update('clear')
  }
  async function download(){
    try{
      const data=snapshot()
      setReport(data)
      const {version,started,remaining,total,limit,screenEnabled,screenConnected,notificationEnabled,notificationConnected,detailsEnabled,rows}=data
      const output={version,started,remaining,total,limit,screenEnabled,screenConnected,notificationEnabled,notificationConnected,detailsEnabled,rows}
      await saveFile(new TextEncoder().encode(JSON.stringify(output,null,2)),'青穗识别诊断.json','application/json')
      toast('已导出诊断记录')
    }catch(e){problem(e)}
  }
  const events=report.rows.some(row=>row.entry!=='SERVICE')
  return <Page title="识别诊断" cls="receipt-traces" action={<IconButton icon={RefreshCw} label="刷新记录" onClick={()=>update()}/>}>
    <Card cls="trace-session">
      <h2><Activity size={20}/>{running?'正在记录':report.started?'诊断已停止':'本机诊断'}
        {running&&<span><Clock size={14}/>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span>}
      </h2>
      <p>{running?'请切到目标应用，打开一笔账单详情，再回这里查看记录。':'记录最近 '+report.limit+' 条事件，10 分钟后自动停止。诊断不保存交易内容或图片，不自动上传。'}</p>
      <Primary onClick={running?()=>update('stop'):start}>{running?'停止记录':report.started?'重新诊断':'开始诊断'}</Primary>
    </Card>
    <Card cls="trace-services">
      <h3>当前服务状态</h3>
      <div>付款页辅助<span>{service(report.screenEnabled,report.screenConnected)}</span></div>
      <div>单笔详情核对<span>{report.detailsEnabled?'已开启':'未开启'}</span></div>
      <div>支付通知<span>{service(report.notificationEnabled,report.notificationConnected)}</span></div>
    </Card>
    {report.started&&<>
      <div className="trace-heading"><strong>本次记录 · {report.rows.length} 条</strong><small>{report.started} 开始</small></div>
      {!events&&<p className="trace-help">尚未收到识别事件。请检查服务连接和已选应用，复现后返回刷新。仅凭这条提示无法判断漏识别的原因。</p>}
      <div className="trace-actions">
        <button onClick={download}><Download size={17}/>导出记录</button><button onClick={clear}><Trash2 size={17}/>清空诊断</button>
      </div>
      {report.total>report.limit&&<p className="trace-help">共收到 {report.total} 条，已保留最近 {report.limit} 条。</p>}
      {report.rows.length>0&&<Card>{report.rows.map(row=><TraceRow key={row.id} row={row} labels={report.labels}/>)}</Card>}
    </>}
  </Page>
}
