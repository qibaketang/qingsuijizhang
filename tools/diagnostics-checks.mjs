import assert from 'node:assert/strict'
import {browser,view} from './browser.mjs'
const b=await browser()
try {
  const {page:p,errors}=await view(b,320,680)
  await p.addInitScript(()=>{
    let report={version:'1.test',started:'',total:0,rows:[],remaining:0,limit:40,
      screenEnabled:true,screenConnected:false,notificationEnabled:true,notificationConnected:true,detailsEnabled:true,
      labels:{ALI:'支付宝',WINDOW:'进入窗口',START:'收到事件',FIELD_TITLE:'单笔标题',RECHECK:'弹窗前复查未通过'},
      privateSetting:'not-for-export'}
    const state=JSON.parse(localStorage['qs.v1.preview'])
    window.Qingsui={call(op,input){
      const args=JSON.parse(input)
      let value=true
      if(op==='read')value=state
      if(op==='write'){Object.assign(state,args);value=++state.rev}
      if(op==='status')value={cloudUser:'secret',cloudUrl:'example',folder:'private',api:36}
      if(op==='receiptDiagnostics'){
        if(args.action==='start')Object.assign(report,{started:'08:45:00',remaining:600000})
        if(args.action==='stop')report.remaining=0
        if(args.action==='clear')Object.assign(report,{started:'',total:0,rows:[],remaining:0})
        value=report
      }
      if(op==='save'){
        window.saved=args
        queueMicrotask(()=>window.nativeEvent({ticket:args.ticket,value:true}))
      }
      return JSON.stringify({value})
    }}
    window.receive=()=>{
      const row={source:'ALI',entry:'WINDOW',at:'08:45:01',fields:['TITLE'],nodes:18,
        flow:[['START',0],['RECHECK',119]]}
      Object.assign(report,{rows:Array.from({length:40},(_,i)=>({...row,id:41-i})),total:41})
      window.nativeEvent({type:'resume'})
    }
  })
  await p.reload()
  const tap=async label=>p.getByText(label,{exact:true}).last().tap()
  await tap('我的')
  await tap('自动记账')
  await tap('识别诊断')
  await tap('开始诊断')
  await tap('开始记录')
  await p.getByText(/尚未收到识别事件/).waitFor()
  await p.evaluate(()=>window.receive())
  await tap('停止记录')
  const first=p.locator('details.trace-row').first()
  await first.locator('summary').tap()
  assert.match(await first.innerText(),/单笔标题/)
  assert.match(await first.innerText(),/\+119 ms/)
  assert.equal(await p.locator('.trace-row').count(),40)
  assert.equal(await p.locator('.receipt-traces main').evaluate(e=>e.scrollWidth<=e.clientWidth),true)
  await tap('导出记录')
  const data=await p.evaluate(()=>window.saved)
  assert.equal(data.mime,'application/json')
  const exported=Buffer.from(data.base64,'base64').toString()
  assert.doesNotMatch(exported,/not-for-export|privateSetting|secret|cloud|labels|merchant|records|inbox|cents|folder/)
  const file=JSON.parse(exported)
  assert.equal(file.rows.length,40)
  assert.equal(file.screenConnected,false)
  assert.equal(file.remaining,0)
  await tap('清空诊断')
  await tap('确认清空')
  await p.getByText('开始诊断',{exact:true}).waitFor()
  assert.equal(await p.locator('.trace-row').count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS 320px diagnostic session, resume, timeline, export allowlist and clear')
} finally {await b.close()}
