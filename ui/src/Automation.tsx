import {findPairs} from './DuplicateCheck'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Activity,Bell,BookOpen,ChevronRight,Camera,Check,CheckCheck,CheckCircle2,CircleAlert,Clock,FileSearch,FileText,FolderOpen,ImagePlus,Inbox,Info,Keyboard,Mic,MonitorSmartphone,Plus,Power,ReceiptText,ScanLine,ScanText,Settings,Settings2,ShieldCheck,Smartphone,Trash2,WandSparkles,X} from 'lucide-react'
import {C,Auto,Bill,book,Candidate,DB,inBook,money,raw,saveBill,upsert,typeName} from './domain'
import {android,bus,change,current,native,problem,request,status,system,toast,useDB} from './platform'
import {AccountSelect,Card,CatIcon,DeleteButton,Empty,Field,Hint,IconButton,Money,MoneyInput,More,Page,Primary,Row,Save,SearchField,Seg,SwitchRow,TimeStamp,Toggle,useNav} from './ui'
export function useStatus(){
  const [s,S]=useState(status)
  useEffect(()=>{
    const update=()=>S(status())
    bus.addEventListener('native',update);window.addEventListener('focus',update)
    return ()=>{bus.removeEventListener('native',update);window.removeEventListener('focus',update)}
  },[])
  return s
}
function update(patch:Partial<Auto>){return change(s=>Object.assign(s.auto,patch))}
const oldHint=(r:Candidate)=>r.status==='duplicate'&&!r.record&&!r.debtId&&['notification','screen','folder'].includes(r.channel)
function pending(r:Candidate){return r.status==='pending'||r.status==='duplicate'&&!oldHint(r)}
function enabledText(enabled:boolean){return enabled?<span className="income">已开启</span>:<span>已关闭</span>}
function StateTag({on,label}:{on:boolean,label?:string}){return <span className={on?'income':'expense'}>{label||(on?'已连接':'去设置')}</span>}
export function AutoPage(){
  const db=useDB(),a=db.auto,nav=useNav(),s=useStatus()
  const count=db.inbox.filter(pending).length
  async function enable(on:boolean){
    if(!on){update({enabled:false});return}
    if(!android){toast('电脑预览可测试账单文本，后台识别需要安卓安装版');nav.go('lab');return}
    if(!await nav.ask('启用自动记账','开启后仅处理你选择的渠道和应用。通知访问可能看到所有通知，付款页辅助可读取所选应用的窗口文字。青穗只在本机提取交易字段，不操作支付。可随时在这里关闭或到系统撤销授权。','同意并继续'))return
    if(update({enabled:true})&&!s.connected&&!s.screenConnected)nav.go('guide')
  }
  async function watch(v:boolean){
    if(!v){if(update({watch:false,removeShot:false})&&android)native('stopFolder');return}
    if(!android)return toast('需要安卓安装版')
    if(!await nav.ask('仅选择截图目录','授权后会定期检查该目录中新增的图片，在本机识别付款凭证。已有文件会跳过。请选择专用截图目录，不要选择全部照片。','选择文件夹'))return
    try{await request('folder');update({watch:true,ocr:true});toast('将从现在开始检查新截图')}catch(e){problem(e)}
  }
  async function removeShot(on:boolean){
    if(on&&!await nav.ask('识别后删除原截图？','仅对授权目录中新出现、已直接入账的付款截图生效。原文件会被永久删除，不能恢复。待确认、重复和手选的图片会保留。','同意删除',true))return
    update({removeShot:on})
  }
  return <Page title="自动记账">
    {s.hasDraft&&<Card><Row label="核对刚才的账单" sub="弹窗未打开，识别结果仅临时保留 5 分钟" onClick={()=>{try{nav.go('edit',{proposal:native('takeDraft')})}catch(e){problem(e)}}}/></Card>}
    <Hint id="autoIntro" click={()=>nav.go('guide')}>首次使用请阅读自动记账教程，开启后建议检查稳定运行设置。</Hint>
    <Hint id="wxIntro110" click={()=>nav.go('accessibility')}><strong>微信与支付宝</strong>付款成功时可自动记一次。打开单笔账单会先弹出确认页，取消不留记录。点这里检查微信识别状态。</Hint>
    <Card>
      <SwitchRow label="启用自动记账" on={a.enabled} change={enable} sub={a.enabled?(!a.apps.length?'尚未选择应用':(s.connected&&a.notifications||s.screenConnected&&a.access)?'服务已连接 · '+a.apps.length+' 个应用':a.watch&&s.folder?'已开启截图目录识别':'还需要开启至少一个识别渠道'):undefined}/>
      <Row label="自动记账教程" aside={<span className="expense">新手必看</span>} onClick={()=>nav.go('guide')}/>
      <Row label="稳定运行设置" aside={<StateTag on={s.power} label={s.power?'已允许后台':'检查设置'}/>} onClick={()=>nav.go('stable')}/>
    </Card>
    <Card>
      <Row label="偏好设置" onClick={()=>nav.go('preferences')}/>
      <Row label="通知栏设置" aside={a.notifications&&s.connected?'已连接':''} onClick={()=>nav.go('notifications')}/>
      <Row label="付款页辅助识别" sub="账单详情确认页 · 微信识别状态" aside={a.access&&s.screenConnected?'已连接':''} onClick={()=>nav.go('accessibility')}/>
      <Row label="自动记账支持的应用" aside={a.apps.length+' 个'} onClick={()=>nav.go('apps')}/>
      <Row label="自动修正管理" onClick={()=>nav.go('fixes')}/>
      <Row label="已识别的账单" aside={count?<span className="expense">{count} 笔待确认</span>:''} onClick={()=>nav.go('inbox')}/>
      <SwitchRow label="截图识别" sub="手选、分享或从指定目录读取付款截图" on={a.ocr} change={v=>{if(update(v?{ocr:true}:{ocr:false,watch:false,removeShot:false})&&!v&&android)native('stopFolder')}}/>
      {a.ocr&&<>
        <Row label="选择一张截图" icon={ImagePlus} onClick={()=>nav.go('smart',{mode:'image'})}/>
        <SwitchRow label="自动检查新截图" sub={a.watch?s.folder||'请重新授权文件夹':'只检查你授权的文件夹'} on={a.watch} change={watch}/>
        {a.watch&&<Row label="更换截图目录" onClick={()=>watch(true)}/>}
        <SwitchRow label="识别后自动删除截图" sub="仅删除授权目录中已自动入账的原图" on={a.removeShot} disabled={!a.watch} change={removeShot}/>
      </>}
    </Card>
    <Card><Row icon={ScanText} label="测试识别规则" sub="输入样例，查看提取的金额与分类" onClick={()=>nav.go('lab')}/>
      {android&&<Row icon={Activity} label="识别诊断" sub="查看漏识别、判重和弹窗的处理步骤" onClick={()=>nav.go('receiptDiagnostics')}/>}
    </Card>
    {s.issue&&<Hint tone="gold">{s.issue}</Hint>}
    <p className="footnote">关闭总开关会停止后台采集。也可以在系统设置中分别撤销通知使用权、辅助服务和目录访问。</p>
  </Page>
}
export function AppSources(){
  const a=useDB().auto,nav=useNav()
  return <Page title="配置支持的应用" action={<Save label={a.apps.length===C.apps.length?'全不选':'全选'} onClick={()=>update({apps:a.apps.length===C.apps.length?[]:C.apps.map(x=>x[0])})}/>}>
    <Card cls="source-list">{C.apps.map(([id,name,pkg,sub])=><SwitchRow key={id} label={name} sub={sub} on={a.apps.includes(id)}
      change={on=>update({apps:on?[...a.apps,id]:a.apps.filter(k=>k!==id)})}/>)}</Card>
    <p className="footnote">只读取选中应用公开的付款结果文字。渠道和版本可能影响识别，应用列表不代表已在你的手机上完成验证。</p>
  </Page>
}
export function Preferences(){
  const db=useDB(),a=db.auto,nav=useNav()
  async function min(){
    const value=await nav.input('最低识别金额（元）',raw(a.minCents),'0.01','decimal')
    if(value===null)return
    const n=C.cents(value)
    if(n===null||n<1)return toast('最低金额为 0.01 元')
    update({minCents:n})
  }
  async function ignore(){
    const value=await nav.input('忽略包含这些词的账单',a.ignored.join('，'),'多个词用逗号分隔')
    if(value!==null)update({ignored:value.split(/[,，、]/).map(x=>x.trim()).filter(Boolean)})
  }
  return <Page title="偏好设置">
    <Card title="入账方式">
      <SwitchRow label="付款成功时直接入账" sub={a.direct?'明确的新付款直接记录，单笔详情仍需确认':'开启详情弹窗后，付款成功页也会弹窗核对。通知仍进入待确认'} on={a.direct} change={v=>update({direct:v})}/>
      <SwitchRow label="识别收入和退款" on={a.allowIncome} change={v=>update({allowIncome:v})}/>
      <SwitchRow label="从修改中学习" sub="保存你对商家分类与账户的修正" on={a.learn} change={v=>update({learn:v})}/>
      <Field label="记入账本"><select value={a.book} onChange={e=>update({book:e.target.value,account:''})}><option value="">跟随当前账本</option>{db.books.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></Field>
      <Field label="默认账户"><AccountSelect value={a.account} set={account=>update({account,book:account?a.book||db.current:a.book})} book={a.book||db.current}/></Field>
    </Card>
    <Card title="过滤与去重">
      <Field label="跨渠道去重时间窗"><select value={a.dedup} onChange={e=>update({dedup:Number(e.target.value)})}>{[0,30,60,150,300,600].map(n=><option value={n} key={n}>{n?n+' 秒':'只核对交易号与明细'}</option>)}</select></Field>
      <Row label="最低识别金额" aside={money(a.minCents)+' 元'} onClick={min}/>
      <Row label="忽略关键词" aside={a.ignored.join('、')||'未设置'} onClick={ignore}/>
      <Row label="分类关键词" onClick={()=>nav.go('rules')}/>
    </Card>
    <p className="footnote">选择默认账户会固定其所属账本。提现和方向不明确的转账需要确认。同一付款结果只处理一次。跨渠道去重可减少支付平台和商家同时提醒产生的重复记录。</p>
  </Page>
}
export function Setup({name}:{name:string}){
  const nav=useNav(),db=useDB(),a=db.auto,s=useStatus()
  async function permission(type:'listener'|'access'){
    const access=type==='access'
    if(!android)return toast('请在安卓安装版中设置')
    if(!await nav.ask(access?'付款页辅助权限说明':'通知使用权说明',access?
      '青穗通过无障碍服务读取勾选应用里的可见付款结果和单笔账单，详情会弹出核对页。跳过密码和输入框，不执行点击或支付。微信单次图像补识别需要单独开启，可随时关闭。':
      '系统会授予读取通知的能力。青穗仅处理勾选应用的付款结果，过滤普通聊天与验证码。提取的账单存入本机。可随时撤销。','打开系统设置'))return
    if(!a.enabled&&!await nav.ask('同时启用自动记账？','开启后将处理已选择应用和已启用渠道的付款信息。','同意开启'))return
    if(update(access?{access:true,enabled:true}:{notifications:true,enabled:true}))system(type)
  }
  if(name==='notifications')return <Page title="通知栏设置">
    <Hint>支付应用需要允许通知并显示正文。隐藏金额的通知无法自动入账。</Hint>
    <Card>
      <SwitchRow label="识别付款通知" on={a.notifications} change={v=>update({notifications:v})}/>
      <Row label="系统通知使用权" aside={<StateTag on={s.listener} label={s.listener?'已授权':'去授权'}/>} onClick={()=>permission('listener')}/>
      <Row label="监听服务" aside={<StateTag on={s.connected} label={s.connected?'已连接':'未连接'}/>}/>
    </Card>
    <Card>
      <SwitchRow label="入账和待确认提醒" sub="提醒不展示商家、金额等私密信息" on={a.alert} change={v=>{update({alert:v});if(v&&!s.alerts)system('alerts')}}/>
      <Row label="允许青穗显示通知" aside={<StateTag on={s.alerts} label={s.alerts?'已允许':'去设置'}/>} onClick={()=>system('alerts')}/>
    </Card>
    <p className="footnote">若授权后仍未连接，可在系统里关闭再重新开启通知使用权。系统通知使用权与发送通知权限相互独立。</p>
  </Page>
  if(name==='accessibility')return <Page title="付款页辅助识别">
    <Hint click={()=>nav.go('preferences')}>{a.details?'单笔详情先核对，点「新增」才保存。':'已关闭详情核对。'}{a.direct?'明确的新付款会直接入账。':a.details?'付款成功页也会弹窗核对。':'付款结果会进入待确认。'}点这里更改付款偏好。</Hint>
    <Card><SwitchRow label="读取付款结果页" sub="只处理已选应用的付款结果与单笔账单" on={a.access} change={v=>v?permission('access'):update({access:false,wxOcr:false,wxBlankOcr:false,aliOcr:false})}/>
      <SwitchRow label="打开账单详情时弹出确认页" sub="关闭后不弹核对页，付款结果仍按偏好处理" on={a.details} change={details=>update({details})}/>
      <Row label="系统无障碍服务" aside={<StateTag on={s.access} label={s.access?'已授权':'去授权'}/>} onClick={()=>permission('access')}/>
      <Row label="辅助服务" aside={<StateTag on={s.screenConnected} label={s.screenConnected?'已连接':'未连接'}/>}/>
      <Row label="测试系统弹窗" sub={s.probeStatus||(!a.enabled?'请先启用自动记账':'使用示例测试真实弹窗，不写入账本')} onClick={()=>{try{native('testOverlay')}catch(e){problem(e)}}}/>
      <Row label="配置支持的应用" onClick={()=>nav.go('apps')}/></Card>
    <Card title="微信识别状态">
      <Row label="微信" sub={!a.enabled?'请先返回开启自动记账':!a.apps.includes('wx')?'请在支持的应用中选择微信':!a.access||!s.screenConnected?'请开启读取付款结果页，并在系统中连接辅助服务':'可接收微信窗口事件'} aside={a.enabled&&a.apps.includes('wx')&&a.access&&s.screenConnected?'已就绪':'检查'} onClick={()=>a.enabled?nav.go('apps'):nav.back()}/>
      <Row label="最近一次页面识别" sub={s.wxScreen||'本次运行暂未收到可识别的微信账单'}/>
      <Row label="最近一次微信通知" sub={!a.notifications||!s.connected?'点击检查通知使用权':s.wxNotification||'暂未收到微信支付通知，请允许微信显示通知详情'} onClick={()=>nav.go('notifications')}/>
      <SwitchRow label="微信单次补识别" sub={android&&s.api<30?'需要安卓 11 或更高版本':'已确认的付款或详情页缺少可读金额时，在本机补识别一次'} disabled={android&&s.api<30} on={a.wxOcr} change={async v=>{
        if(v&&!await nav.ask('开启微信单次补识别？','仅在微信付款或详情页面缺少可读金额，或你点击「识别当前账单」时取图一次。安卓 14 及以上读取微信窗口，安卓 11 至 13 读取当前屏幕。图片仅在手机内存中识别，不保存、不上传。受保护的页面可能无法读取。','同意开启'))return
        update(v?{wxOcr:true}:{wxOcr:false,wxBlankOcr:false})
      }}/>
      {android&&s.api>=34&&<SwitchRow label="微信无文字网页识别" sub={!a.wxOcr?'请先开启「微信单次补识别」':!a.details?'请先打开账单详情确认页':'微信网页未提供可读文字时，在本机取图一次。仅单笔详情弹窗核对'} disabled={!a.enabled||!a.access||!a.details||!a.apps.includes('wx')||!a.wxOcr} on={a.wxBlankOcr===true} change={async v=>{
        if(v&&!await nav.ask('开启微信无文字网页识别？','有些微信账单和普通网页都不提供可读文字。进入这类页面时，青穗会读取一次当前微信窗口图，普通网页也可能被读取。图片只在本机内存中识别，不保存、不上传。仅判断为单笔详情才弹出确认页，不会直接入账。可随时在这里关闭。','同意开启'))return
        update({wxBlankOcr:v})
      }}/>}
      {s.api>=33&&<Row label="添加「识别当前账单」快捷开关" sub="遇到没有反应的详情页，下拉点一次即可核对" icon={ScanLine} onClick={()=>system('receiptTile')}/>}
      <Row label="体验详情弹窗" onClick={()=>nav.go('lab',{detail:true})}/>
    </Card>
    <Card title="支付宝识别状态">
      <Row label="支付宝" sub={!a.enabled?'请先开启自动记账':!a.apps.includes('ali')?'请在支持的应用中选择支付宝':!a.access||!s.screenConnected?'请开启付款页辅助服务':s.aliScreen||'暂未收到支付宝窗口事件'} onClick={()=>nav.go('apps')}/>
      <Row label="最近一次支付宝通知" sub={s.aliNotification||'暂未收到支付通知，点此检查权限'} onClick={()=>nav.go('notifications')}/>
      <SwitchRow label="支付宝单次补识别" sub="已确认的付款或详情页缺少可读金额时，在本机补识别一次" disabled={android&&s.api<30} on={!!a.aliOcr} change={async v=>{
        if(v&&!await nav.ask('开启支付宝单次补识别？','仅在支付宝付款结果、详情页缺少金额或主动点击「识别当前账单」时取图一次。安卓 14 及以上读取支付宝窗口，安卓 11 至 13 读取当前屏幕。本机识别，不保存、不上传。','同意开启'))return
        update({aliOcr:v})
      }}/>
    </Card>
    <Card cls="article"><h2>没有自动弹窗时</h2><p>确认总开关已开启、对应应用已勾选、辅助服务已连接。若升级后仍无反应，请在系统无障碍设置里关闭青穗后重新开启。</p>
      <p>下拉快捷设置，点编辑，添加「识别当前账单」。如果微信或支付宝没有提供任何文字，请先开启对应的单次补识别。青穗不会自动显示侧边按钮，可在单笔详情主动使用这个快捷设置。只会弹出核对页，不会直接入账。</p>
      <p>受系统保护的页面可能无法取图。可以把可分享的付款截图发给青穗识别，或手动填写。</p></Card>
    <p className="footnote">这里只显示本次运行的时间和结果，不展示通知原文。可在系统无障碍设置中完整撤销权限。</p>
  </Page>
  if(name==='stable')return <Page title="稳定运行设置">
    <Card>
      <Row icon={Power} label="电池优化" sub="可在系统中允许青穗后台运行" aside={<StateTag on={s.power} label={s.power?'已允许':'检查'}/>} onClick={()=>system('power')}/>
      <Row icon={Settings} label="应用详情" sub="检查自启动、后台活动和通知权限" onClick={()=>system('app')}/>
      <Row icon={Bell} label="通知监听" aside={<StateTag on={s.connected}/>} onClick={()=>nav.go('notifications')}/>
      <Row icon={ScanText} label="付款页辅助识别" aside={a.access?<StateTag on={s.screenConnected}/>:'未启用'} onClick={()=>nav.go('accessibility')}/>
      {a.watch&&<Row icon={FolderOpen} label="上次检查截图" aside={s.watchAt?<TimeStamp at={s.watchAt}/>:s.folder||'未授权'}/>}
    </Card>
    <Card cls="article"><h2>后台运行检查</h2><p>1. 允许支付应用发送含金额的通知。部分手机还需在应用管理中允许青穗自启动和后台活动。</p><p>2. 如果系统强行停止了应用，请重新打开，检查服务连接状态。电池限制可能推迟周期记账和截图扫描。</p>
    <p>3. 没收到通知时，请到已识别的账单检查。可分享付款截图，或手动导入支付账单补记。</p></Card>
    {s.issue&&<Hint tone="gold">{s.issue}</Hint>}
  </Page>
  return <Page title="自动记账教程">
    {!android&&<Hint tone="gold">电脑预览不连接手机。可在下方测试识别文本。</Hint>}
    <Card cls="article">
      <h2>选择一种或多种识别方式</h2><p>先打开「启用自动记账」，再按需授权。优先使用付款通知，有金额的支付成功通知可以在后台识别。</p>
      <p>辅助识别会在选中的应用显示付款结果时提取可见金额和商家。遇到无法读取的页面，可以把保存好的截图分享给青穗。</p>
      <p>未完成支付、明显失败的交易和验证码会被过滤。重复提醒会静默跳过。金额不明确和需要关联账户的转账会留在待确认列表。详情页只有点新增才入账。</p>
    </Card>
    <Card>
      <Row label="1　开启总开关" aside={enabledText(a.enabled)} onClick={()=>nav.back()}/>
      <Row label="2　选择应用" aside={a.apps.length+' 个'} onClick={()=>nav.go('apps')}/>
      <Row label="3　通知使用权" aside={<StateTag on={s.connected&&a.notifications}/>} onClick={()=>nav.go('notifications')}/>
      <Row label="4　付款页辅助（可选）" onClick={()=>nav.go('accessibility')}/>
      <Row label="5　检查后台运行" onClick={()=>nav.go('stable')}/>
      <Row label="6　核对识别结果" onClick={()=>nav.go('inbox')}/>
    </Card>
    <Primary icon={ScanText} onClick={()=>nav.go('lab')}>先试一次识别</Primary>
  </Page>
}
const labels={booked:'已入账',pending:'待确认',duplicate:'疑似重复',ignored:'已忽略',removed:'已删除'}
const channels:Record<string,string>={notification:'通知',screen:'付款页',folder:'新截图',image:'截图',share:'分享',lab:'试记'}
export function InboxPage({p}:{p:any}){
  const db=useDB(),nav=useNav()
  const [filter,F]=useState<'all'|'todo'|'done'|'ignored'>(p.pending?'todo':'all'),[q,Q]=useState('')
  const hints=db.inbox.filter(oldHint).length
  const pairs=useMemo(()=>findPairs(db).length,[db])
  const [showHints,show]=useState(false)
  const items=[...db.inbox].reverse().filter(i=>showHints||!oldHint(i)).filter(i=>(filter==='all'||filter==='todo'&&pending(i)||filter==='done'&&i.status==='booked'||filter==='ignored'&&['ignored','removed'].includes(i.status))&&
    (i.merchant+i.note+i.category+i.source+money(i.cents)).toLowerCase().includes(q.toLowerCase().trim()))
  function open(i:Candidate){
    if(i.debtId&&C.find(db.debts,i.debtId)){nav.go('debtEdit',{id:i.debtId});return}
    if(i.record){nav.go('bill',{id:i.record});return}
    nav.menu(i.source+' · '+money(i.cents)+' 元',[
      {label:'核对并入账',icon:Check,sub:i.reason||i.category,act:()=>nav.go('edit',{candidate:i.id})},
      ...(pending(i)?[{label:'忽略这条记录',icon:X,act:()=>change(s=>{const item=C.find(s.inbox,i.id)!;item.status='ignored'},'已忽略')}]:[]),
      {label:'删除识别记录',icon:Trash2,danger:true,act:async()=>{if(await nav.ask('删除识别记录？','这项操作不会删除已保存的账单。','删除',true))change(s=>{s.inbox=s.inbox.filter(x=>x.id!==i.id)})}}
    ])
  }
  async function clean(){
    if(await nav.ask('清理已处理的识别记录？','保留账单和待确认的记录。清理后，历史交易的去重依据会减少。','清理',true))change(s=>{s.inbox=s.inbox.filter(pending)},'已清理')
  }
  return <Page title="已识别的账单" action={<Save label="清理" onClick={clean}/>}>
    <Seg items={[['all','全部'],['todo','待确认'],['done','已入账'],['ignored','已忽略']]} value={filter} pick={F} cls="large"/>
    <SearchField q={q} set={Q} placeholder="搜索来源、商家或金额"/>
    {pairs>0&&<Card><Row label="核对重复入账" sub="逐笔核对，不会自动删除已入账的交易" aside={pairs+' 组'} onClick={()=>nav.go('duplicateCheck')}/></Card>}
    {hints>0&&<Card>
      <Row label={'旧版重复提示已折叠 · '+hints+' 条'} sub="只清理未入账的重复提示，保留已保存的账单" aside={showHints?'收起':'查看'} onClick={()=>{F('all');show(!showHints)}}/>
      <Row label="清理旧版重复提示" icon={Trash2} onClick={async()=>{if(await nav.ask('清理 '+hints+' 条旧版重复提示？','不会删除账单、待确认交易或手动导入的记录。','清理提示',true))change(s=>{s.inbox=s.inbox.filter(i=>!oldHint(i))},'已清理重复提示')}}/>
    </Card>}
    {items.length?items.map(i=>{
      const bill=i.record?C.find(db.records,i.record):null
      const shown=bill||i
      const channel=i.detail&&i.channel==='screen'?'账单详情':channels[i.channel]||i.channel
      const source=channel===i.source?i.source:i.source+' · '+channel
      return <Card cls="inbox-row" key={i.id}>
      <button onClick={()=>open(i)}><div className="split"><strong>{shown.merchant||shown.note||i.source}</strong><Money row={shown}/></div>
        <div className="split"><small>{source} · {C.find(db.books,i.book)?.name}</small><span className={pending(i)?'gold-text':i.status==='booked'?'income':'muted'}>{labels[i.status]}</span></div>
        <small>{shown.date} {shown.time}　{shown.category}</small>{i.reason&&<p>{i.reason}</p>}{bill&&bill.cents!==i.cents&&<p>已修正，原识别金额 {money(i.cents)} 元</p>}
      </button>
      {pending(i)&&<div className="mini-actions"><button onClick={()=>change(s=>{C.find(s.inbox,i.id)!.status='ignored'},'已忽略')}>忽略</button><button className="soft-btn" onClick={()=>nav.go('edit',{candidate:i.id})}>核对入账</button></div>}
    </Card>}):<Empty title="这里还没有识别结果" icon={Inbox} sub="启用自动记账后，识别到的交易会保存在这里。"/>}
  </Page>
}
const samples=[
  ['微信付款','wx','微信支付\n微信支付凭证\n收款方：小满食堂\n支付金额：￥18.60\n零钱余额 128.50元'],
  ['微信详情','wx','清泉自来水有限公司\n-29.80\n当前状态\n支付成功\n商品\n自来水水费缴纳，清泉城市服务有限公司\n付款方式\n零钱'],
  ['支付宝退款','ali','支付宝\n退款成功，退款金额 19.90 元\n商户名称：云朵商店'],
  ['购物优惠','pdd','支付成功\n商品名称：家用棉签\n订单金额 5.99元\n优惠 2.00元\n实付金额 3.99元'],
  ['待付款','mt','美团外卖\n订单待付款，金额 23.00元，请尽快支付']
]
export function Lab({detail=false}:{detail?:boolean}){
  const db=useDB(),nav=useNav()
  const [app,A]=useState('wx'),[text,T]=useState(samples[detail?1:0][2])
  const result=C.draft(db,text,app,'screen',Date.now())
  const enabled=db.auto.apps.includes(app)
  return <Page title="测试识别规则">
    <Hint>只预览解析结果，不会写入账本。这里测试文字规则，不代表手机已经授予后台权限。</Hint>
    <Card><div className="chips padded">{samples.map(([title,key,s])=><button key={title} onClick={()=>{A(key);T(s)}}>{title}</button>)}</div>
      <Field label="来源"><select value={app} onChange={e=>A(e.target.value)}>{C.apps.map(a=><option key={a[0]} value={a[0]}>{a[1]}</option>)}</select></Field>
      <textarea value={text} rows={6} aria-label="测试文本" maxLength={3000} onChange={e=>T(e.target.value)}/>
    </Card>
    {!enabled&&<Hint tone="gold">该应用的自动识别已关闭。以下仅展示解析效果。</Hint>}
    {result?<><Card><Row label="识别金额" aside={<Money row={result}/>}/><Row label="分类" aside={result.category}/>
      <Row label="商家" aside={result.merchant||'未提供'}/><Row label="时间" aside={result.date+' '+result.time}/>
      <Row label="处理建议" aside={result.detail?'弹窗核对后新增':result.reason||'可直接入账'}/></Card>
      <Primary onClick={()=>nav.go('trial',{proposal:{...result,id:C.id('i'),status:'pending',record:'',at:Date.now(),review:true}})}>预览详情确认页</Primary>
      <Primary onClick={()=>nav.go('edit',{draft:{...C.toRecord(result),source:'试记'}})}>用此结果填写账单</Primary></>:
      <Empty title="未识别到已完成的付款" sub="请检查交易状态及金额。待付款、失败和验证码信息会被过滤。" icon={FileSearch}/>}
  </Page>
}
export function Smart({p}:{p:any}){
  const nav=useNav(),db=useDB()
  const [mode,M]=useState<'text'|'voice'|'image'>(p.mode||'text'),[text,T]=useState<string>(p.text||''),[busy,B]=useState(false)
  const operation=useRef(0)
  useEffect(()=>()=>{operation.current++},[])
  async function pick(){
    if(!android)return toast('离线截图识别请使用安卓安装版，也可以粘贴账单文字')
    if(!current().auto.ocr)return toast('请先到自动记账中开启截图识别')
    const token=++operation.current
    B(true)
    try{
      const res=await request<string>('ocr')
      if(operation.current===token){T(res);toast('已提取图片文字，请核对金额')}
    }catch(e){
      if(operation.current===token){
        // Cancelling the picker keeps the previous draft. A failed replacement
        // must not appear to have read the amount from the previous receipt.
        if(!(e instanceof Error&&e.message==='已取消'))T('')
        problem(e)
      }
    }finally{if(operation.current===token)B(false)}
  }
  async function speak(){
    if(!android){toast('请使用手机语音入口，或直接输入一句话');return}
    const token=++operation.current
    B(true)
    try{const result=await request<string>('voice');if(operation.current===token)T(result)}catch(e){if(operation.current===token)problem(e)}finally{if(operation.current===token)B(false)}
  }
  const explicit=mode==='image'||!!p.shared&&mode==='text'
  const result=useMemo(()=>{
    if(busy||!text.trim())return null
    try{
      const now=Date.now()
      if(explicit)return C.manualReceipt(db,text,mode==='image'?'image':'share',now)
      return C.draft(db,text,'',mode,now)
    }catch{return null}
  },[db,text,mode,explicit,busy])
  function proceed(){
    if(busy)return
    if(explicit){
      // A tap opens the editor directly. No filter, inbox write or second parse in between.
      if(result)nav.go('edit',{proposal:result,receiptText:text,depth:2})
      else nav.go('edit',{draft:{source:mode==='image'?'截图':'分享'},receiptText:text,missingReceipt:true,depth:2})
      if(android)try{
        native('receiptFormDiagnostic',{priced:!!result?.cents,merchant:!!result?.merchant,
          time:!!result?.clocked,discount:!!result?.discount,choices:!!result?.choices?.length})
      }catch{/* A diagnostic failure cannot block the editor. */}
      return
    }
    if(result)nav.go('edit',{draft:C.toRecord(result),depth:2})
    else toast('没有识别到金额，请补充数字和用途')
  }
  const canOpen=!busy&&(!!text.trim()||mode==='image')
  return <Page title="快捷记账" action={explicit&&text.trim()&&!busy?<Save label="去核对" onClick={proceed}/>:undefined}
    footer={<Primary onClick={proceed} disabled={!canOpen}>{explicit&&!result&&!text.trim()&&!busy?'手动填写账单':'核对并填写账单'}</Primary>}>
    <Seg items={[['text','文字'],['voice','语音'],['image','截图']]} value={mode} pick={v=>{if(v!==mode){operation.current++;B(false);M(v);T('')}}} cls="large"/>
    {mode==='image'&&<>
      <Hint>选择一张支付成功或账单详情截图。文字在本机识别，原图不会作为凭证自动保存。</Hint>
      <Primary disabled={busy} icon={ScanLine} cls="secondary" onClick={pick}>{busy?'正在识别…':'选择付款截图'}</Primary>
    </>}
    {mode==='voice'&&<>
      <Hint>调用手机的语音识别服务，优先请求离线识别。录音和联网由所选系统服务处理，也可直接打字。</Hint>
      <button className="record-btn" disabled={busy} onClick={speak}><Mic size={29}/>{busy?'正在听…':'点此说话'}</button>
    </>}
    <Card><textarea aria-label="账单内容" value={busy?'':text} readOnly={busy} rows={5} maxLength={8000} placeholder={mode==='image'?'识别文字会显示在这里':'例如 昨天晚餐花了二十五块八'} onChange={e=>T(e.target.value)}/></Card>
    {result?<Card><Row label={result.category} aside={result.cents?<Money row={result}/>:<span className="accent">{result.choices?.length?'选取金额':'补填金额'}</span>} sub={[result.merchant||result.note,result.dated?result.date:undefined,result.clocked?result.time:undefined].filter(Boolean).join(' · ')} onClick={explicit?proceed:undefined}/>{result.reason&&<Row label={result.reason}/>}</Card>:
      !busy&&text.trim()&&<p className="footnote">请核对付款状态和原文。未识别到完成交易，可在下一步手动填写。</p>}
    {explicit&&result&&<p className="footnote">尚未入账。点下方按钮核对，确认后保存到「{book(db).name}」。</p>}
    {!explicit&&<button className="text-action centered" onClick={()=>nav.go('edit',{draft:{note:text.trim().slice(0,180)},depth:2})}>手动填写</button>}
  </Page>
}
