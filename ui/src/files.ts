import {zipSync,unzipSync,strFromU8,strToU8} from 'fflate'
import {allPhotos,Bill,C,DB,Kind,money,newBill,raw,rowsFor,typeName,validate,accName} from './domain'
import {bytesToB64,fromB64,photo,storePhoto} from './platform'

const MAX=28*1024*1024
const magic=strToU8('QINGSUI1')
function checkSize(n:number,max=MAX){if(n>max)throw Error('文件或图片过大，单个备份最多 28 MB')}
const enc=(s:string)=>new Uint8Array(strToU8(s))
const decode=(b:Uint8Array)=>strFromU8(b)
function concat(arrays:Uint8Array[]){
  const out=new Uint8Array(arrays.reduce((n,x)=>n+x.length,0))
  let n=0
  for(const x of arrays){out.set(x,n);n+=x.length}
  return out
}
async function keyFor(password:string,salt:Uint8Array){
  if(!crypto?.subtle)throw Error('当前环境不支持加密，请在安卓安装版使用')
  const material=await crypto.subtle.importKey('raw',enc(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(salt),iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export function encrypted(bytes:Uint8Array){return magic.every((v,i)=>bytes[i]===v)}
export async function pack(s:DB,password:string){
  const files:Record<string,Uint8Array>=Object.create(null)
  const state=strToU8(JSON.stringify(validate(s)));files['ledger.json']=state
  let size=state.length;checkSize(size)
  for(const id of allPhotos(s)){
    const content=photo(id)
    if(!content)throw Error('有附件缺失，未生成不完整的备份')
    const data=fromB64(content.split(',')[1]);size+=data.length;checkSize(size)
    files['images/'+id+'.jpg']=data
  }
  const bytes=zipSync(files,{level:4})
  checkSize(bytes.length)
  if(!password)return bytes
  if(password.length<8)throw Error('加密密码至少 8 位')
  const salt=crypto.getRandomValues(new Uint8Array(16))
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const key=await keyFor(password,salt)
  const buf=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new Uint8Array(bytes))
  return concat([magic,salt,iv,new Uint8Array(buf)])
}
function unzip(bytes:Uint8Array,include:(name:string)=>boolean,max=MAX){
  let size=0,count=0
  const out=unzipSync(bytes,{filter:f=>{
    if(!include(f.name))return false
    size+=f.originalSize
    if(size>max||++count>4000)throw Error('解压后的文件超过限制')
    return true
  }})
  return out
}
export async function unpack(input:Uint8Array,password:string){
  let bytes=input
  checkSize(input.length,MAX+1024)
  if(encrypted(bytes)){
    try{
      const key=await keyFor(password,bytes.slice(8,24))
      const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(bytes.slice(24,36))},key,new Uint8Array(bytes.slice(36)))
      bytes=new Uint8Array(raw)
    }catch(e){throw Error('密码不正确或文件已损坏')}
  }
  const files=unzip(bytes,n=>n==='ledger.json'||/^images\/[\w-]{1,90}\.jpg$/.test(n))
  if(!files['ledger.json'])throw Error('没有找到青穗备份')
  const state=validate(JSON.parse(decode(files['ledger.json'])))
  for(const id of allPhotos(state)){
    const image=files['images/'+id+'.jpg']
    if(!image||image[0]!==255||image[1]!==216)throw Error('备份缺少有效的凭证图片')
  }
  return {state,files}
}
export function restorePhotos(payload:Awaited<ReturnType<typeof unpack>>){
  const {files,state}=payload
  // Restore under fresh keys so a cancelled or failed restore never changes a live photo.
  const ids=new Map<string,string>()
  for(const key of allPhotos(state)){
    const id=C.id('p')
    storePhoto(id,bytesToB64(files['images/'+key+'.jpg']))
    ids.set(key,id)
  }
  if(state.settings.avatar)state.settings.avatar=ids.get(state.settings.avatar)!
  for(const r of state.records)r.photos=r.photos.map(k=>ids.get(k)!)
}
function quote(cell:string){
  let t=String(cell)
  if(/^\s*[=+@-]/.test(t))t="'"+t
  return '"'+t.replace(/"/g,'""')+'"'
}
export function csv(s:DB,rows:Bill[]){
  const table=[['日期','时间','收支类型','实付金额','分类','商户名称','备注','优惠金额','账户','转入账户','标签','来源','不计入统计','交易编号']]
  for(const r of rows)table.push([r.date,r.time,typeName[r.type],raw(r.cents),r.category,r.merchant,r.note,raw(r.discount),r.account?accName(s,r.account):'',r.to?accName(s,r.to):'',r.tags.join('|'),r.source,r.excluded?'是':'否',r.id])
  return strToU8('\uFEFF'+table.map(r=>r.map(quote).join(',')).join('\r\n'))
}
export function readCSV(text:string){
  const sep=text.split(/\r?\n/).some(l=>l.includes('\t')&&l.split('\t').length>=5&&!l.includes(','))?'\t':','
  let row:string[]=[],v='',quoted=false
  const records:string[][]=[]
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){v+='"';i++}else quoted=!quoted
    }else if(c===sep&&!quoted){row.push(v.trim());v=''}
    else if(c==='\n'&&!quoted){row.push(v.trim());if(row.some(Boolean))records.push(row);row=[];v=''}
    else if(c!=='\r')v+=c
    if(row.length>200||v.length>20000||records.length>60000)throw Error('表格过大，请分批导入')
  }
  if(quoted)throw Error('CSV 引号未闭合')
  row.push(v.trim());if(row.some(Boolean))records.push(row)
  return records
}
function xlsx(bytes:Uint8Array){
  const items=unzip(bytes,n=>/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(n),24*1024*1024)
  function xml(name:string){
    const txt=decode(items[name])
    if(/<!DOCTYPE|<!ENTITY/i.test(txt))throw Error('不支持此表格的 XML 扩展')
    return new DOMParser().parseFromString(txt,'application/xml')
  }
  if(!items['xl/worksheets/sheet1.xml'])throw Error('没有找到第一张工作表，请先导出 CSV')
  const strings=items['xl/sharedStrings.xml']?Array.from(xml('xl/sharedStrings.xml').getElementsByTagName('si'),v=>v.textContent||''):[]
  const rows:string[][]=[]
  const sheet=xml('xl/worksheets/sheet1.xml')
  for(const row of Array.from(sheet.getElementsByTagName('row'))){
    const fields:string[]=[]
    for(const cell of Array.from(row.getElementsByTagName('c'))){
      const col=(cell.getAttribute('r')||'').replace(/\d/g,'')
      const index=[...col].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1
      if(index<0||index>199)continue
      const v=cell.getElementsByTagName('v')[0]?.textContent||''
      const t=cell.getAttribute('t')
      fields[index]=(t==='s'?strings[+v]||'':t==='inlineStr'?cell.textContent||'':v).trim()
    }
    if(fields.length)rows.push(fields)
  }
  return rows
}
function parseTable(name:string,bytes:Uint8Array){
  checkSize(bytes.length,12*1024*1024)
  if(/\.xlsx$/i.test(name)||bytes[0]===80&&bytes[1]===75)return xlsx(bytes)
  if(/\.xls$/i.test(name))throw Error('请先将旧版 XLS 另存为 XLSX 或 CSV')
  let text
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{text=new TextDecoder('gb18030').decode(bytes)}
  return readCSV(text.replace(/^\uFEFF/,''))
}
export function importBills(s:DB,name:string,bytes:Uint8Array){
  const table=parseTable(name,bytes)
  const start=table.findIndex(r=>r.some(h=>/^(交易时间|交易创建时间|交易日期|日期|收付款时间|支付时间)$/.test(h))&&r.some(h=>h.includes('金额')))
  if(start<0)throw Error('找不到日期和金额列。请选择微信或支付宝明细，或青穗导出的 CSV。')
  const header=table[start].map(h=>h.trim().replace(/\s|[()（）\/]/g,''))
  const index=(names:string[])=>names.map(k=>header.indexOf(k)).find(i=>i>=0)??-1
  const col={date:index(['日期','交易时间','交易创建时间','交易日期','收付款时间','支付时间']),time:index(['时间']),type:index(['收支类型','收支','收支方向','收入支出','类型']),
    amount:index(['实付金额','金额元','交易金额元','交易金额','金额','实付金额元']),discount:index(['优惠金额']),category:index(['分类','交易分类','交易类型']),vendor:index(['商户名称','交易对方','商户','商家']),
    note:index(['备注']),desc:index(['商品','商品说明','商品名称']),status:index(['交易状态','当前状态','状态']),account:index(['账户','支付方式','收付款方式','付款方式']),
    to:index(['转入账户']),tags:index(['标签']),source:index(['来源']),excluded:index(['不计入统计']),id:index(['交易编号','交易订单号','交易单号','交易号','订单号'])}
  if(col.amount<0||col.type<0)throw Error('表格需要包括收支方向和金额')
  const source=col.source>=0?'青穗':header.includes('当前状态')||header.includes('商品')?'微信':'支付宝'
  const previous=rowsFor(s)
  const rows:Bill[]=[],reviewRows:Bill[]=[],known=new Set(previous.map(r=>r.id))
  const seen=new Set(previous.map(r=>r.importKey).filter(Boolean))
  const signature=(r:Bill)=>[r.date,r.time,r.type,r.cents,r.merchant,r.note].join('∣')
  const orderKey=(r:Bill)=>[r.app,r.type,r.cents,r.order].join('|')
  const minuteKey=(r:Bill)=>[r.date,r.time,r.type,r.cents].join('|')
  const orders=new Set(previous.filter(r=>r.app&&r.order).map(orderKey))
  const minutes=new Map<string,Bill[]>()
  for(const r of previous){
    const k=minuteKey(r)
    if(!minutes.has(k))minutes.set(k,[])
    minutes.get(k)!.push(r)
  }
  let skipped=0,duplicate=0
  const issues:string[]=[]
  const acc=(name:string)=>s.accounts.find(a=>a.book===s.current&&a.name===name)?.id||''
  for(let i=start+1;i<table.length;i++){
    const row=table[i]
    if(!row.length||row.length<3)continue
    const read=(key:keyof typeof col)=>(row[col[key]]||'').trim().replace(/^'(?=[+=@-])/,'').replace(/^\/$/,'')
    const text=read('type'),state=read('status')
    const skip=(reason:string)=>{skipped++;if(issues.length<4)issues.push('第 '+(i+1)+' 行 · '+reason)}
    if(/失败|关闭|待付款|未付款|已取消|处理中|待支付|等待|交易取消/.test(state)){skip('交易未完成');continue}
    const kind:Kind|null=text==='收入'||text==='收'?'in':text==='支出'||text==='支'?'out':text==='转账'?'move':null
    if(!kind){skip('中性交易或收支方向不明');continue}
    let dt=read('date'),time=read('time')
    if(/^\d{5}(?:\.\d+)?$/.test(dt))dt=new Date(Math.round((Number(dt)-25569)*86400)*1000).toISOString().replace('T',' ')
    const parts=/^(\d{4})[-年/.](\d{1,2})[-月/.](\d{1,2})日?(?:[ T]+(\d{1,2}):(\d\d))?/.exec(dt)
    if(!parts){skip('日期格式错误');continue}
    const date=parts[1]+'-'+parts[2].padStart(2,'0')+'-'+parts[3].padStart(2,'0')
    time=(time||(parts[4]?parts[4]+':'+parts[5]:'12:00')).slice(0,5).padStart(5,'0')
    const n=C.cents(read('amount').replace(/^[+-]/,''))
    if(!n||!C.validDate(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){skip('日期或金额无效');continue}
    const account=acc(read('account')),to=kind==='move'?acc(read('to')):''
    if(kind==='move'&&(!account||!to||account===to)){skip('需要先建立与表格名称一致的转出、转入账户');continue}
    const merchant=read('vendor').slice(0,96),note=[read('desc'),read('note')].filter(Boolean).join(' · ').slice(0,600)
    const cat=read('category'),category=kind==='move'?'账户转账':s.categories.find(c=>c.type===kind&&c.name===cat)?.name||
      C.classify(s,[merchant,cat,note].join(' '),kind,source==='微信'?'wx':source==='支付宝'?'ali':'',+time.slice(0,2),s.current)
    const bill:Bill={...newBill(s,date,kind),time,category,merchant,note,cents:n,discount:C.cents(read('discount'))||0,account,to,tags:read('tags').split('|').map(t=>t.trim().slice(0,60)).filter(Boolean).slice(0,20),source:read('source').slice(0,32)||source,excluded:read('excluded')==='是'}
    const id=read('id').slice(0,100)
    if(source!=='青穗'){
      bill.app=source==='微信'?'wx':'ali'
      if(id)bill.order=C.orderRef(id)
    }
    // Use the same local order token as the background capture worker. A bank's
    // export timestamp can differ by minutes from the notification timestamp.
    const key=source+'#'+(id?[kind,n,C.orderRef(id)].join('|'):signature(bill))
    const legacy=source+'#'+(id||signature(bill))
    if(seen.has(key)||seen.has(legacy)||known.has(id)||(bill.order&&orders.has(orderKey(bill)))){duplicate++;continue}
    bill.importKey=key
    const near=(minutes.get(minuteKey(bill))||[]).filter(r=>!(r.order&&bill.order&&r.app===bill.app&&r.order!==bill.order))
    if(near.some(r=>signature(r)===signature(bill))){duplicate++;continue}
    seen.add(key)
    if(near.length)reviewRows.push(bill)
    else rows.push(bill)
    if(rows.length+reviewRows.length>15000)throw Error('一次最多导入 15000 笔，请分批导入')
  }
  return {rows,skipped,duplicate,review:reviewRows.length,reviewRows,issues,source}
}
