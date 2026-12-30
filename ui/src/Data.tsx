import React,{useState} from 'react'
import {Archive,BookOpen,Check,ChevronRight,Cloud,CloudDownload,CloudUpload,Download,FileDown,FileSpreadsheet,FolderOpen,HardDriveDownload,LockKeyhole,RefreshCcw,Save,Shield,Upload} from 'lucide-react'
import {Bill,book,C,DB,money,rowsFor,saveBill,today,validate} from './domain'
import {android,bytesToB64,change,current,fromB64,memo,native,pickFile,problem,refresh,replace,request,revision,saveFile,status,toast,useDB} from './platform'
import {csv,encrypted,importBills,pack,restorePhotos,unpack} from './files'
import {Card,DeleteButton,Empty,Field,Hint,Page,Primary,Row,Seg,SummaryLine,SwitchRow,TimeStamp,useNav} from './ui'

function useWork(){
  const [busy,B]=useState('')
  async function run(msg:string,fn:()=>Promise<void>){
    if(busy)return
    B(msg)
    try{await fn()}catch(e){problem(e)}finally{B('')}
  }
  return {busy,run}
}
function Busy({busy}:{busy:string}){return busy?<div className="working" role="status"><span className="spin"/>{busy}</div>:null}
function useRestore(){
  const nav=useNav()
  return async(bytes:Uint8Array,password:string,rev:number)=>{
    const payload=await unpack(bytes,password)
    const s=payload.state
    const ok=await nav.ask('确认恢复这份账本？','备份含 '+s.books.length+' 个账本、'+s.records.length+' 笔账单，更新于 '+new Date(s.updated).toLocaleString('zh-CN')+'。恢复将替换当前全部账本。建议先备份现有数据，自动识别和提醒需要重新开启。','恢复并替换',true)
    if(!ok)return false
    refresh()
    if(rev!==revision())throw Error('本地内容已改变，请重新选择备份')
    restorePhotos(payload)
    replace(s,rev)
    memo('backupAt','')
    nav.root('home');toast('账本已恢复')
    return true
  }
}
export function Backup(){
  const db=useDB(),nav=useNav(),{busy,run}=useWork(),restore=useRestore()
  const [last,L]=useState(Number(memo('backupAt'))||0)
  const [encryptedFile,E]=useState(true),[pw,P]=useState(''),[again,A]=useState('')
  const doBackup=()=>run('正在创建完整备份',async()=>{
    if(encryptedFile&&(pw.length<8||pw!==again))throw Error('请两次输入相同的密码，至少 8 位')
    if(!encryptedFile&&!await nav.ask('导出未加密的备份？','文件里包含账单、账户和凭证原图，任何拿到文件的人都能读取。请妥善保管。','继续导出'))return
    const snapshot=current()
    const bytes=await pack(snapshot,encryptedFile?pw:'')
    await saveFile(bytes,'青穗账本-'+today()+(encryptedFile?'.qsbackup':'.zip'),'application/octet-stream')
    const ts=Date.now();L(ts);memo('backupAt',String(ts));P('');A('')
    toast(android?'备份已保存':'已发起下载，请妥善保管备份文件')
  })
  async function select(){
    const rev=revision()
    const {bytes}=await pickFile('.zip,.qsbackup')
    const pw=encrypted(bytes)?await nav.input('输入备份密码','','打开加密备份','password'):''
    if(pw!==null)await restore(bytes,pw,rev)
  }
  return <Page title="数据备份">
    <Card cls="padded backup-intro"><Shield size={28}/><h2>{last?'上次导出':'还没有导出备份'}</h2>
      {last>0&&<span><TimeStamp at={last}/></span>}<p>{db.books.length} 个账本　{db.records.length} 笔账单</p>
      <small>{last>=db.updated?'已导出当前版本':'数据保存在本地，换机或卸载前请备份'}</small></Card>
    <Card title="完整备份">
      <SwitchRow label="加密备份" sub="包含所有账本、设置和凭证图片" on={encryptedFile} change={E}/>
      {encryptedFile&&<>
        <Field label="备份密码"><input type="password" autoComplete="new-password" value={pw} onChange={e=>P(e.target.value)} maxLength={128} placeholder="至少 8 位"/></Field>
        <Field label="再次输入"><input type="password" autoComplete="new-password" value={again} onChange={e=>A(e.target.value)} maxLength={128} placeholder="确认密码"/></Field>
      </>}
    </Card>
    {encryptedFile&&<p className="footnote">密码不会写入备份或发送给云端。请自行保存，忘记后无法找回。</p>}
    <Primary icon={Download} disabled={!!busy} onClick={doBackup}>导出完整备份</Primary>
    <Card>
      <Row label="从备份文件恢复" icon={FolderOpen} sub="支持青穗加密备份和完整 ZIP 文件" onClick={()=>run('正在检查备份',select)}/>
      <Row label="云同步" icon={Cloud} onClick={()=>nav.go('cloud')}/>
    </Card>
    <p className="footnote">完整备份上限 28 MB，不包含系统授权和云端登录信息。仅需账单时可导出 CSV。</p>
    <Busy busy={busy}/>
  </Page>
}
type CloudReply={found:boolean,etag:string,base64?:string}
export function CloudPage(){
  const nav=useNav(),db=useDB(),{busy,run}=useWork(),restore=useRestore()
  const [config,S]=useState(status)
  const [url,U]=useState(config.cloudUrl),[user,N]=useState(config.cloudUser),[pass,P]=useState(''),[key,K]=useState('')
  async function connect(){
    if(!android)throw Error('WebDAV 同步请使用安卓安装版')
    if(!url.trim().toLowerCase().startsWith('https://')||!user.trim()||!pass)throw Error('请填写 HTTPS 地址、用户名和应用密码')
    if(!await nav.ask('连接你指定的云盘？','将使用应用密码访问 '+url.trim()+'，仅在你选择同步时传输加密账本。登录信息由设备密钥保护。','连接'))return
    await request('cloud',{action:'configure',url:url.trim(),user:user.trim(),password:pass})
    S(status());P('');toast('已保存 WebDAV 配置')
  }
  async function sync(direction:'push'|'pull'){
    if(!android||!config.cloudUrl)throw Error('请先配置 WebDAV')
    if(key.length<8)throw Error('同步密码至少 8 位')
    const rev=revision()
    const remote=await request<CloudReply>('cloud',{action:'get'})
    if(direction==='pull'){
      if(!remote.found||!remote.base64)throw Error('云端还没有账本，请先从有数据的手机上传')
      if(await restore(fromB64(remote.base64),key,rev))native('syncMark')
      return
    }
    let replaceText='这是第一次同步，将在指定目录创建 qingsui-v1.qsbackup。'
    if(remote.found){
      if(!remote.etag||!remote.base64)throw Error('服务端缺少版本标记，为避免覆盖已停止上传')
      const existing=(await unpack(fromB64(remote.base64),key)).state
      replaceText='云端已有 '+existing.records.length+' 笔账单，更新于 '+new Date(existing.updated).toLocaleString('zh-CN')+'。上传将用本机版本替换它，不合并数据。'
    }else{
      const confirm=await nav.input('再次确认同步密码','','请牢记此密码','password')
      if(confirm===null)return
      if(confirm!==key)throw Error('输入的密码不一致')
    }
    if(!await nav.ask('上传 '+db.records.length+' 笔账单？',replaceText,'上传本机版本',remote.found))return
    refresh()
    if(revision()!==rev)throw Error('账本已变化，请重新上传')
    const bytes=await pack(current(),key)
    await request('cloud',{action:'put',base64:bytesToB64(bytes),etag:remote.etag||''})
    S(status());K('');memo('backupAt',String(Date.now()));toast('加密账本已上传')
  }
  return <Page title="云同步">
    <Hint>连接自己的 WebDAV 云盘，手动上传或取回整份加密账本。每次使用前请核对两端的账单数和更新时间。</Hint>
    {!android&&<Hint tone="gold">安卓安装版可通过 HTTPS 连接你的云盘。电脑预览可使用本地备份。</Hint>}
    <Card title="WebDAV 配置">
      <Field label="目录地址"><input value={url} type="url" placeholder="https://…/dav/" onChange={e=>U(e.target.value)}/></Field>
      <Field label="用户名"><input value={user} onChange={e=>N(e.target.value)} autoComplete="off" placeholder="云盘账号"/></Field>
      <Field label="应用密码"><input type="password" autoComplete="new-password" value={pass} onChange={e=>P(e.target.value)} placeholder={config.cloudUrl?'已保存，如需更换请填写':'云盘专用授权密码'}/></Field>
      <Row icon={Cloud} label="保存并连接" onClick={()=>run('正在连接',connect)}/>
    </Card>
    {config.cloudUrl&&<>
      <Card title="加密同步">
        <Row label="上次同步" aside={config.syncedAt?<TimeStamp at={config.syncedAt}/>:'尚未同步'}/>
        <Field label="同步密码"><input autoComplete="new-password" type="password" value={key} maxLength={128} onChange={e=>K(e.target.value)} placeholder="自设密码，不是云盘密码"/></Field>
        <Row label="上传本机版本" icon={CloudUpload} sub={config.cloudUrl} onClick={()=>run('正在核对云端版本',()=>sync('push'))}/>
        <Row label="取回云端版本" icon={CloudDownload} onClick={()=>run('正在下载并检查',()=>sync('pull'))}/>
      </Card>
      <DeleteButton onClick={async()=>{if(await nav.ask('断开云盘？','仅移除本机保存的连接信息，云端备份将保留。','断开',true)){native('disconnect');S(status());U('');N('');P('');K('')}}}>断开云盘</DeleteButton>
    </>}
    <p className="footnote">请使用已存在的专用目录和应用专用密码。同步密码单独设置，每次操作都要输入，遗失后无法恢复。切换设备前请先上传。</p>
    <Busy busy={busy}/>
  </Page>
}
export function ImportExport({p}:{p:any}){
  const db=useDB(),nav=useNav(),{busy,run}=useWork()
  const [from,F]=useState<string>(p.start||''),[to,T]=useState<string>(p.end||'')
  const [preview,R]=useState<ReturnType<typeof importBills>|null>(null)
  const [rev,V]=useState(0)
  const [included,I]=useState(new Set<string>()),[limit,more]=useState(8)
  const selected=preview?[...preview.rows,...preview.reviewRows.filter(r=>included.has(r.id))]:[]
  const rows=rowsFor(db,from,to||'9999')
  const read=()=>run('正在核对交易并去重',async()=>{
    const revisionAtPick=revision()
    const file=await pickFile('.csv,.xlsx,.txt')
    const list=importBills(db,file.name,file.bytes)
    I(new Set());more(8);V(revisionAtPick);R(list)
  })
  async function confirm(){
    if(!preview||!selected.length)return
    if(!await nav.ask('导入到「'+book(db).name+'」？','将新增 '+selected.length+' 笔账单。'+(included.size?'含你勾选的 '+included.size+' 笔疑似重复账单。':'')+'未匹配的账户不会自动建立。建议导入前先做完整备份。','确认导入'))return
    refresh()
    if(rev!==revision()){R(null);toast('账本已更新，请重新选择文件');return}
    if(change(s=>{
      const tags=new Set(s.tags)
      const ids=new Set(s.records.map(r=>r.id))
      for(const r of selected){
        if(ids.has(r.id)||r.book!==s.current)throw Error('当前账本或账单标识已变动，请重新导入')
        s.records.push(r);ids.add(r.id)
        for(const tag of r.tags)tags.add(tag)
      }
      s.tags=Array.from(tags)
    },'已导入 '+selected.length+' 笔账单')){R(null);nav.root('home')}
  }
  return <Page title="导入导出">
    <Card title="账单导入">
      <Row label="选择账单文件" icon={FileSpreadsheet} sub="支持微信 XLSX / CSV、支付宝 CSV、青穗 CSV" onClick={read}/>
      <Row label="导入账本" icon={BookOpen} aside={book(db).name} onClick={()=>nav.go('books')}/>
    </Card>
    {preview&&<Card cls="padded import-preview">
      <h2>{preview.source} · 可导入 {selected.length} 笔</h2>
      <SummaryLine total={C.total(selected)}/>
      <p>已去重 {preview.duplicate} 笔　疑似重复 {preview.review} 笔　跳过 {preview.skipped} 笔</p>
      {preview.issues.map((issue,i)=><small key={i}>{issue}</small>)}
      {preview.rows.slice(0,5).map(r=><div key={r.id} className="split"><small>{r.date}　{r.merchant||r.category}</small><b className={r.type}>{money(r.cents)}</b></div>)}
      {preview.review>0&&<div className="review-import">
        <strong>核对同一时间的等额账单</strong>
        <p>默认跳过疑似重复项。勾选确实需要补记的交易。</p>
        {preview.reviewRows.slice(0,limit).map(r=><label key={r.id}>
          <input type="checkbox" checked={included.has(r.id)} onChange={e=>{const next=new Set(included);if(e.target.checked)next.add(r.id);else next.delete(r.id);I(next)}}/>
          <span>{r.merchant||r.category}<small>{r.date} {r.time}</small></span>
          <b className={r.type}>{r.type==='in'?'+':r.type==='out'?'-':''}{money(r.cents)}</b>
        </label>)}
        {preview.review>limit&&<button className="text-action" onClick={()=>more(limit+20)}>继续核对</button>}
      </div>}
      <Primary disabled={!selected.length} onClick={confirm}>确认导入</Primary>
    </Card>}
    <Card title="账单导出">
      <Field label="开始日期"><input type="date" value={from} onChange={e=>F(e.target.value)}/></Field>
      <Field label="结束日期"><input type="date" value={to} onChange={e=>T(e.target.value)}/></Field>
      <Row label="导出 CSV" sub={book(db).name+' · '+rows.length+' 笔'} icon={FileDown} onClick={()=>run('正在生成明细',async()=>{
        if(to&&from>to)throw Error('开始日期不能晚于结束日期')
        await saveFile(csv(db,rows),'青穗账单-'+today()+'.csv','text/csv');toast('明细已导出')
      })}/>
    </Card>
    <p className="footnote">日期留空即不限。请先解压支付平台导出的文件，选择交易明细表。收支方向不明或交易关闭的条目会跳过。疑似重复的条目可逐笔核对。CSV 为明文，仅含明细。换机请使用完整备份。</p>
    <button className="soft-btn" onClick={()=>nav.go('backup')}>前往完整备份</button>
    <Busy busy={busy}/>
  </Page>
}
