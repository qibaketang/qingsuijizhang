'use strict'
// 在仓库内运行：node docs/B1-replay.cjs [用例编号]。只从 Git 读取两版源文件，账本均在内存中。R04 的身份比较是 Node 模型。
const execFile = require('node:util').promisify(require('node:child_process').execFile)
const assert = require('node:assert/strict')
const vm = require('node:vm')
const cwd = require('node:path').join(__dirname, '..')
const git = async (...args) => (await execFile('git',args,{cwd,encoding:'utf8'})).stdout
const dev = '2df0462db290b04150f057bc2a5baea3f902c85e'
const old = '6e132cd13b050843e51f6b188184b7f915d8574f'
const gatePath = 'app/src/main/java/cn/qingsui/ledger/ReceiptGate.java'
const now = new Date(2026,11,30,12,3,12).getTime()
const selected = process.argv.slice(2)
function log(id,...args){ if(!selected.length || selected.includes(id))console.log(id,...args) }
function counts(s){return [s.records.length,s.inbox.filter(p=>p.status==='pending').length,s.inbox.length].join('/')}
function describe(p,ev={}){
  return p ? [p.review?'review':p.status,p.type,p.cents,p.discount].join('/') :
    ev.known?'known':ev.skip||'null'
}
// 模型仅处理本脚本的文本子集。取 Java 源码的正则，按 UTF-16 与 32 位有符号运算复算 identity。
function identityModel(src){
  const patterns=['VALID_ID','VALID_TIME','PRIMARY'].map(name=>{
    const line=src.split('\n').find(row=>row.includes('Pattern '+name+'=Pattern.compile('))
    return new RegExp(JSON.parse(line.split('Pattern.compile(')[1].split(');')[0]))
  })
  function javaHash(s){
    let n=0
    for(let i=0;i<s.length;i++)n=(Math.imul(n,31)+s.charCodeAt(i))|0
    return n
  }
  return text=>patterns.reduce((key,re)=>{
    const m=re.exec(text)
    return m ? (Math.imul(key,31)+javaHash(m[0]))|0 : key
  },0)
}
async function replay(ref){
  const src = file=>git('show',ref+':'+file)
  const C=vm.runInNewContext(await src('core/ledger.js')+'\nLedgerCore')
  const gate=await src(gatePath)
  console.log('\n'+ref+' '+JSON.parse(await src('package.json')).version+' | records/pending/inbox')
  function fresh(){
    const s=C.initial()
    Object.assign(s.auto,{enabled:true,access:true,details:true,direct:true,aliOcr:true,notifications:true})
    return s
  }
  function run(s,text,hint='detail',app='ali',time=now,channel='screen',interactive=channel==='screen'){
    const e={hint,interactive,diagnostics:true,feedback:channel==='screen'}
    const p=C.ingest(s,text,app,channel,time,false,e)
    return {p,result:describe(p,e)}
  }
  const pay='支付成功\n交易对方 青禾茶店\n实付金额 21.50元'
  const second=pay.replace('青禾茶店','松溪书屋')
  for(const [label,a,b,mode] of [
    ['ali S>S','as','as'],['wx S>S','ws','ws'],['ali N>N','an','an'],
    ['ali S>wx S','as','ws'],['ali S>N','as','an'],['ali N>S','an','as'],
    ['legacy only','as','as','legacy'],['channel restored','as','as','restore'],
    ['restored cross-app','as','ws','restore'],['restored cross-channel','as','an','restore']
  ]){
    const row=[]
    for(const dt of [20,149,150,151]){
      const s=fresh()
      function send(db,route,t,ms){
        const screen=route[1]==='s'
        return run(db,t,screen?'result':'',route[0]==='a'?'ali':'wx',ms,screen?'screen':'notification')
      }
      const first=send(s,a,pay,now)
      assert.equal(first.result,'booked/out/2150/0')
      assert.equal(counts(s),'1/0/1')
      assert.equal(first.p.merchant,'青禾茶店')
      assert.equal(first.p.order,'')
      assert.equal(s.auto.dedup,150)
      const rec=s.records[0], inbox=s.inbox[0]
      if(mode==='legacy'){s.inbox=[];delete rec.channel}
      if(mode==='restore')rec.channel=inbox.channel
      const time=now+dt*1000
      const probe=send(fresh(),b,second,time).p
      assert.equal(probe.merchant,'松溪书屋')
      assert.equal(probe.cents,2150)
      assert.equal(probe.order,'')
      const hit=C.similar(s,probe,time)
      const target=hit===rec?'R':hit===inbox?'I':hit?'?':'-'
      const next=send(s,b,second,time)
      if(label==='ali S>S'&&dt===20)
        log('R02','first',first.result,'channels',inbox.channel,rec.channel,'second',next.result,'hit',target,'counts',counts(s))
      row.push(dt+'s='+next.result.split('/')[0]+'@'+target+'='+counts(s))
    }
    log('R02',label,row.join(' '))
  }
  for(const suffix of ['B1DEMO0001','B1DEMO0002']){
    const s=fresh()
    run(s,pay+'\n交易单号 B1DEMO0001','result')
    const x=run(s,(suffix.endsWith('1')?pay:second)+'\n交易单号 '+suffix,'result','ali',now+20000)
    log('R02',suffix,x.result,counts(s))
  }
  const key=identityModel(gate)
  const parts=['账单详情\n青禾茶店\n-21.50','支付时间 2026-12-30 12:03:12','交易单号 B1DEMO0001','已优惠 2.50元','推荐服务\n利息7.2折，立减25.12元\n去分期']
  const snapshots=parts.map((_,i)=>parts.slice(0,i+1).join('\n'))
  const s=fresh()
  const k0=key(snapshots[0])
  log('R04','no price',run(s,'账单详情\n青禾茶店').result,counts(s))
  snapshots.forEach((t,i)=>{
    const x=run(s,t)
    log('R04','S'+i,x.result,'dated/clocked/order',!!x.p?.dated,!!x.p?.clocked,!!x.p?.order,
        'modelKey',key(t),'rejectIfSubmittedAtS0',k0!==0&&key(t)!==k0,counts(s))
  })
  for(const [name,t] of [['otherOrder',snapshots[2].replace('0001','0002')],['otherClock',snapshots[2].replace('12:03','13:09')],['otherShop',snapshots[2].replace('青禾茶店','松溪书屋')]])
    log('R04',name,'modelKey',key(t),'diffFromS2',key(t)!==key(snapshots[2]))
  const typo='账单详情\n青禾茶店\n一21.5O\n当前状态 支付成功\n付款方式 零钱'
  const bill='账单详情\n青禾茶店\n-21.50\n交易成功\n支付时间 2026-12-30 12:03:12\n付款方式 余额'
  const installment='账单详情\n清溪超市湖畔店\n-40.47\n交易成功\n支付时间 2026-12-29 18:07:59\n付款方式 花呗'
  const promo='\n推荐服务\n利息7.2折，立减25.12元\n去分期'
  function entries(id,label,t,routes){
    const results=routes.map(h=>{
      const db=fresh()
      const value=h==='image'||h==='imageAli'?describe(C.manualReceipt(db,t,'image',now,h==='imageAli'?'ali':undefined)):run(db,t,h).result
      return h+'='+value+' '+counts(db)
    })
    log(id,label,results.join(' | '))
  }
  for(const amount of ['一21.5O','-21.50','-21.5O','一21.50'])
    entries('R06',amount,typo.replace('一21.5O',amount),['detail','picked','image'])
  for(const [label,t] of [
    ['base40',installment],['installment',installment+promo],['split',installment+promo.replace('，','\n')],
    ['real+ad',installment+'\n已优惠 2.50元'+promo],
    ['base21',bill],['next',bill+'\n推荐服务\n下次实付 10.00元'],
    ['next-control',bill+'\n推荐服务\n下次支付 10.00元']
  ])entries('R08',label,t,['detail','imageAli','image'])
  for(const [label,t] of [['refundHelp',bill+'\n使用帮助\n退款金额说明'],['apply',bill+'\n使用帮助\n申请退款'],
    ['failureHelp',bill+'\n使用帮助\n支付失败怎么办'],['refund',bill.replace('-21.50','+21.50').replace('交易成功','退款成功')],
    ['failed',bill.replace('交易成功','支付失败')]])entries('R09',label,t,['detail','imageAli'])
  if(!gate.includes('emptyWechatPage(')){log('R12','wxWindow route absent');return}
  const wx=fresh()
  const receipt='青禾水果店\n-21.35\n当前状态 支付成功\n支付金额 21.35元\n付款方式 零钱'
  const page='今日精选\n每周读书计划\n限时优惠 ￥9.90\n点击查看详情'
  log('R12','defaults',wx.auto.wxOcr,wx.auto.wxBlankOcr)
  wx.auto.wxOcr=true
  for(const on of [false,true,false]){
    wx.auto.wxBlankOcr=on
    for(const [label,t] of [['receipt',receipt],['page',page]]){
      const x=run(wx,t,'wxWindow','wx')
      log('R12',on,label,x.result,counts(wx))
    }
    if(on){
      log('R12','second JS call',run(wx,receipt,'wxWindow','wx').result,counts(wx))
      for(const [label,t] of [['empty',''],['list','账单\n本月支出 -58.30\n晨光面馆 -20.00\n茶室 -38.30'],['private',receipt+'\n输入支付密码']])
        log('R12',label,run(wx,t,'wxWindow','wx').result,counts(wx))
      log('R12','noninteractive',run(wx,receipt,'wxWindow','wx',now,'screen',false).result,counts(wx))
      log('R12','wrongApp',run(wx,receipt,'wxWindow','ali').result,counts(wx))
      wx.auto.wxOcr=false
      log('R12','wxOcr off',run(wx,receipt,'wxWindow','wx').result,counts(wx))
      wx.auto.wxOcr=true
    }
  }
}
replay(old).then(()=>replay(dev)).catch(error=>{ console.error(error.message);process.exitCode=1 })
