import React,{useState} from 'react'
import {Bell,Book,Calculator,Check,CircleDollarSign,CircleHelp,Cloud,Crown,EyeOff,FileCheck2,FileText,Gift,HandCoins,Info,Palette,ScanText,Settings,ShieldCheck,UserRound,Wallet,WalletCards} from 'lucide-react'
import {book,C,money,monthNow,newBill,raw,today} from './domain'
import {android,change,choosePhoto,photo,problem,system,toast,useDB} from './platform'
import {Card,DeleteButton,Field,Hint,MoneyInput,Page,Primary,Row,Seg,SwitchRow,useNav} from './ui'
import {Mark} from './art'
import {useStatus} from './Automation'
export function Profile(){
  const nav=useNav(),s=useDB().settings
  const [name,N]=useState(s.name),[avatar,A]=useState(s.avatar)
  const src=photo(avatar)
  async function pick(){try{A(await choosePhoto(true))}catch(e){problem(e)}}
  return <Page title="个人资料" footer={<Primary onClick={()=>{
    if(!name.trim())return toast('请输入昵称')
    if(change(d=>{d.settings.name=name.trim();d.settings.avatar=avatar},'个人资料已更新'))nav.back()
  }}>保存资料</Primary>}>
    <Card><button className="avatar-picker" onClick={pick}>{src?<img src={src}/>:<Mark size={70}/>}<span>更换头像</span></button>
      <Field label="昵称"><input value={name} onChange={e=>N(e.target.value)} maxLength={20}/></Field>
    </Card>
    {avatar&&<button className="soft-btn" onClick={()=>A('')}>恢复默认头像</button>}
    <p className="footnote">头像和昵称仅用于本机展示，会一起保存在完整备份中。</p>
  </Page>
}
const themes=[['mint','青穗','#60a68f'],['sea','潮汐','#538da9'],['rose','玫瑰','#bf7680'],['violet','紫藤','#8270b1'],['tea','乌龙','#a77c45']]
export function PlusPage(){
  const s=useDB().settings
  return <Page title="高级版">
    <Card cls="plus-info padded"><Crown size={34}/><h2>{s.plus?'高级版已开启':'随心定制你的账本'}</h2><p>这是个人使用版，无需订阅或付款。自动记账、备份和统计始终可以使用。</p>
      {!s.plus&&<Primary onClick={()=>change(db=>{db.settings.plus=true},'高级功能已开启')}>免费开通</Primary>}
    </Card>
    {s.plus&&<><Card title="界面主题"><div className="themes">{themes.map(([id,name,color])=><button key={id} onClick={()=>change(db=>{db.settings.theme=id})}><i style={{background:color}}>{s.theme===id&&<Check size={20}/>}</i>{name}</button>)}</div></Card>
      <Card><SwitchRow label="放大文字" on={!!s.large} change={v=>change(db=>{db.settings.large=v})}/></Card></>}
  </Page>
}
export function SettingsPage(){
  const db=useDB(),s=db.settings,nav=useNav(),st=useStatus()
  return <Page title="更多设置">
    <Card>
      <Row label="个人资料" icon={UserRound} aside={s.name} onClick={()=>nav.go('profile')}/>
      <Row label="主题和字体" icon={Palette} aside={themes.find(t=>t[0]===s.theme)?.[1]} onClick={()=>nav.go('plus')}/>
      <Row label="月度预算" icon={Calculator} onClick={()=>nav.go('budget',{month:monthNow()})}/>
    </Card>
    <Card title="显示与隐私">
      <SwitchRow label="日历从周一开始" on={s.weekMonday} change={v=>change(d=>{d.settings.weekMonday=v})}/>
      <SwitchRow label="显示农历和节日" on={s.lunar} change={v=>change(d=>{d.settings.lunar=v})}/>
      <SwitchRow label="隐藏资产首页金额" on={s.hidden} change={v=>change(d=>{d.settings.hidden=v})}/>
      <SwitchRow label="禁止本应用截屏" sub="保护青穗的页面和最近任务预览" on={!!s.secure} change={v=>{if(!android)return toast('仅安卓安装版支持');change(d=>{d.settings.secure=v})}}/>
      <Row label="恢复已关闭的提示" onClick={()=>change(d=>{d.settings.dismissed=[]},'提示已恢复')}/>
    </Card>
    <Card title="每日提醒">
      <SwitchRow label="提醒我记账" icon={Bell} on={s.reminder} change={v=>{
        if(!android)return toast('系统提醒需要安卓安装版')
        if(change(d=>{d.settings.reminder=v})&&v&&!st.alerts)system('alerts')
      }}/>
      {s.reminder&&<Field label="提醒时间"><input type="time" value={s.remindAt} onChange={e=>{const v=e.target.value;if(v)change(d=>{d.settings.remindAt=v})}}/></Field>}
    </Card>
    {s.reminder&&<p className="footnote">每天检查当天是否已记账。受系统省电影响，实际提醒可能晚于所设时间。</p>}
    <Card><Row label="自动记账" icon={ScanText} onClick={()=>nav.go('auto')}/><Row label="数据备份" icon={FileCheck2} onClick={()=>nav.go('backup')}/><Row label="关于与隐私" icon={Info} onClick={()=>nav.go('about')}/></Card>
  </Page>
}
export function Tools(){
  const nav=useNav()
  return <Page title="实用工具">
    <Card><Row label="AA 分摊" icon={Calculator} sub="按人数精确分到分" onClick={()=>nav.go('split')}/>
      <Row label="快捷记账" icon={ScanText} sub="文字、语音与截图" onClick={()=>nav.go('smart',{mode:'text'})}/>
      <Row label="月度预算" icon={CircleDollarSign} onClick={()=>nav.go('budget',{month:monthNow()})}/>
      <Row label="物品资产" icon={Gift} onClick={()=>nav.go('holding',{kind:'item'})}/>
      <Row label="报销登记" icon={HandCoins} onClick={()=>nav.go('claims')}/>
      <Row label="账户转账" icon={WalletCards} onClick={()=>nav.go('edit',{type:'move'})}/>
    </Card>
  </Page>
}
export function Split(){
  const nav=useNav()
  const [amount,A]=useState(''),[count,N]=useState('2')
  const n=C.cents(amount)||0,k=Number(count),valid=n>0&&Number.isInteger(k)&&k>0&&k<=1000
  const min=valid?Math.floor(n/k):0,diff=n-min*k
  return <Page title="AA 分摊">
    <Card><Field label="总金额"><MoneyInput value={amount} set={A}/></Field>
      <Field label="分摊人数"><input type="number" min={1} max={1000} value={count} onChange={e=>N(e.target.value)}/></Field></Card>
    {valid?<Card title="分摊结果 · 选择自己的份额记一笔">
      {diff>0&&<Row label={diff+' 人各付'} aside={money(min+1)} onClick={()=>nav.go('edit',{draft:{cents:min+1,note:'AA 分摊'}})}/>}
      {k>diff&&<Row label={k-diff+' 人各付'} aside={money(min)} onClick={min?()=>nav.go('edit',{draft:{cents:min,note:'AA 分摊'}}):undefined}/>}
    </Card>:<p className="footnote">请输入总金额和 1 到 1000 的整数人数。</p>}
  </Page>
}
export function About(){
  const nav=useNav()
  return <Page title="关于青穗">
    <Card cls="about"><Mark size={68}/><h2>青穗记账</h2><small>1.1.14 · {android?'安卓个人版':'电脑体验版'}</small></Card>
    <Card cls="article"><h2>数据与隐私</h2>
      <p>{android?'账本和凭证保存在本机应用目录，卸载或清除数据前请先备份。':'账本和图片保存在当前浏览器，清除站点数据可能丢失记录。请及时导出备份。'}</p>
      <p>自动记账默认关闭。开启后仅在你选择的渠道读取交易结果，提取金额、时间、商家、来源等字段。不会点击支付、读取验证码完成验证或执行资金操作。</p>
      <p>付款通知和页面只提取交易字段。微信单次补识别默认关闭，开启后按需在本机识别，不保留屏幕图片。手动输入、分享和截图片段可用于填写备注，请在保存前核对。识别结果可能有误，请定期对账。</p>
      <p>安卓截图文字由随应用提供的 ML Kit 模型在设备上识别。语音使用手机安装的识别服务，请查看该服务的隐私设置。联网功能包括用户选择的 WebDAV 备份与第三方组件的运行服务。</p>
      <p>在系统设置中可撤销权限。在账单详情删除单笔数据，或在「账本管理」中删除整本数据。云盘或导出文件由你单独管理。</p>
    </Card>
    <Card><Row label="开源组件和声明" icon={FileText} onClick={()=>nav.go('licenses')}/></Card>
  </Page>
}
