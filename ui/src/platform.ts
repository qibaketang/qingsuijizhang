import {C,DB,validate,demo,today} from './domain'
import {useSyncExternalStore} from 'react'
declare global {
  interface Window {
    Qingsui?:{call(op:string,json:string):string}
    ReviewHost?:{call(op:string,json:string):string}
    nativeEvent?:(e:any)=>void
    goBack?:()=>boolean
  }
}
export const reviewHost=!!window.ReviewHost
if(reviewHost){
  window.Qingsui=window.ReviewHost
  document.documentElement.classList.add('receipt-window')
}
export const android=!!window.Qingsui
export const preview=!android&&localStorage.getItem('qs.environment')!=='local'
const key=preview?'qs.v1.preview':'qs.v1.local'
export function native<T=any>(op:string,arg:any={}):T{
  if(!window.Qingsui)throw Error('此功能需要安卓安装版')
  const ret=JSON.parse(window.Qingsui.call(op,JSON.stringify(arg)))
  if(ret.error)throw Error(ret.error)
  return ret.value as T
}
const requests=new Map<string,{ok:(v:any)=>void,fail:(e:Error)=>void}>()
export function request<T=any>(op:string,arg:any={}):Promise<T>{
  return new Promise((ok,fail)=>{
    const ticket=C.id('t')
    requests.set(ticket,{ok,fail})
    try{native(op,{...arg,ticket})}catch(e){requests.delete(ticket);fail(e)}
  })
}
export const bus=new EventTarget()
export function toast(message:string){bus.dispatchEvent(new CustomEvent('toast',{detail:message}))}
export function problem(e:unknown){
  const msg=e instanceof Error?e.message:String(e)
  if(msg&&msg!=='已取消')toast(msg)
}
export type Status={aliScreen?:string,aliNotification?:string,probeStatus?:string,hasDraft?:boolean,wxNotification?:string,wxScreen?:string,listener:boolean,connected:boolean,access:boolean,screenConnected:boolean,alerts:boolean,power:boolean,folder:string,api:number,cloudUrl:string,cloudUser:string,syncedAt:number,watchAt?:number,issue?:string}
export const status=():Status=>android?native('status'):{listener:false,connected:false,access:false,screenConnected:false,alerts:false,power:false,folder:'',api:0,cloudUrl:'',cloudUser:'',syncedAt:0}
export function system(page:string){if(!android){toast('请在安卓安装版中打开系统设置');return}try{native('settings',{page})}catch(e){problem(e)}}
type Envelope={rev:number,state:DB}
function read():Envelope {
  if(android)return native('read')
  return JSON.parse(localStorage.getItem(key)||'null')||{rev:0,state:null}
}
const listeners=new Set<()=>void>()
let cached:Envelope
function init() {
  const res=read()
  if(!res.state) {
    res.state=preview?demo():C.initial()
    res.state.updated=Date.now()
    write(res)
  }else {
    cached=res
    if(C.upgrade(res.state)&&!reviewHost){
      try{write(res)}catch(e){
        // Another channel may have committed during the upgrade. Re-read rather than overwrite it.
        const latest=read()
        if(latest.rev===res.rev)throw e
        cached=latest
        if(C.upgrade(latest.state))write(latest)
      }
    }
  }
}
function write(res:Envelope) {
  if(android)res.rev=native<number>('write',res)
  else {
    res.rev++
    try{localStorage.setItem(key,JSON.stringify(res))}catch(e){throw Error('本地空间不足，保存失败，请先备份')}
  }
  cached=res
  listeners.forEach(f=>f())
}
export function current(){return cached.state}
export function revision(){return cached.rev}
export function refresh() {
  const res=read()
  if(res.state&&res.rev!==cached.rev){cached=res;listeners.forEach(f=>f())}
}
export function change(fn:(s:DB)=>void,notify='',error?:(message:string)=>void):boolean{
  try{
    refresh()
    const state=C.copy(cached.state)
    fn(state)
    state.updated=Date.now()
    write({rev:cached.rev,state})
    if(notify)toast(notify)
    return true
  }catch(e){
    if(error)error(e instanceof Error?e.message:String(e));else problem(e)
    try{refresh()}catch{ /* keep the original write failure visible */ }
    return false
  }
}
export function replace(data:DB,rev:number){
  refresh()
  if(rev!==cached.rev)throw Error('账本已更新，请重新核对后恢复')
  const state=validate(C.copy(data))
  C.upgrade(state)
  state.auto.wxOcr=false;state.auto.wxBlankOcr=false;state.auto.aliOcr=false;state.auto.enabled=false;state.auto.watch=false;state.auto.access=false;state.auto.removeShot=false
  state.settings.reminder=false
  state.updated=Date.now()
  write({rev,state})
}
export function useDB(){return useSyncExternalStore(cb=>{listeners.add(cb);return ()=>listeners.delete(cb)},current)}
export function switchPreview(){localStorage.setItem('qs.environment',preview?'local':'preview');location.reload()}
export function resetDemo(){if(preview){localStorage.removeItem(key);location.reload()}}
export function runDue(){
  refresh()
  const state=C.copy(current())
  const n=C.runPlans(state,Date.now())
  if(n){write({rev:cached.rev,state});toast('周期记账已补记 '+n+' 笔')}
}
export function boot(){
  init()
  if(!reviewHost)runDue()
  window.nativeEvent=(e:any)=>{
    if(e.ticket&&requests.has(e.ticket)){
      const waiter=requests.get(e.ticket)!
      requests.delete(e.ticket)
      if(e.error)waiter.fail(Error(e.error));else waiter.ok(e.value)
      return
    }
    if(e.type==='state'||e.type==='resume')refresh()
    if(e.type==='error')toast(e.message)
    bus.dispatchEvent(new CustomEvent('native',{detail:e}))
  }
  if(reviewHost)return
  window.addEventListener('storage',e=>{if(e.key===key)refresh()})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)runDue()})
  setInterval(()=>{if(!document.hidden){runDue();bus.dispatchEvent(new Event('tick'))}},60000)
  if(android)setTimeout(()=>native('ready'),50)
}
export const bytesToB64=(arr:Uint8Array)=>{
  let out=''
  for(let i=0;i<arr.length;i+=24000)out+=String.fromCharCode(...arr.subarray(i,i+24000))
  return btoa(out)
}
export const fromB64=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
export async function saveFile(data:Uint8Array,name:string,mime:string){
  if(android){await request('save',{base64:bytesToB64(data),name,mime});return}
  const url=URL.createObjectURL(new Blob([new Uint8Array(data)],{type:mime}))
  const a=document.createElement('a');a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
}
export async function pickFile(accept:string):Promise<{name:string,bytes:Uint8Array}>{
  if(android){
    const res=await request('pick',{accept})
    return {name:res.name,bytes:fromB64(res.base64)}
  }
  return new Promise((resolve,reject)=>{
    const f=document.createElement('input')
    f.type='file';f.accept=accept
    f.oncancel=()=>reject(Error('已取消'))
    f.onchange=async()=>{
      try{
        const src=f.files?.[0]
        if(!src)throw Error('已取消')
        if(src.size>40*1024*1024)throw Error('文件超过 40 MB')
        resolve({name:src.name,bytes:new Uint8Array(await src.arrayBuffer())})
      }catch(e){reject(e)}
    }
    f.click()
  })
}
export function photo(id:string) {
  if(!id||!/^[a-zA-Z0-9_-]{1,90}$/.test(id))return ''
  const b64=android?native<string>('photo',{id}):localStorage.getItem(key+'.img.'+id)
  return b64?'data:image/jpeg;base64,'+b64:''
}
export function storePhoto(id:string,base64:string){
  if(android)native('storePhoto',{id,base64})
  else try{localStorage.setItem(key+'.img.'+id,base64)}catch{throw Error('预览存储空间不足，请减少附件或导出备份')}
}
export async function choosePhoto(avatar=false){
  const {bytes}=await pickFile('image/*')
  const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)]))
  try{
    const image=new Image()
    image.src=url
    await image.decode()
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,(avatar?480:1440)/Math.max(image.width,image.height))
    canvas.width=Math.max(1,Math.round(image.width*scale))
    canvas.height=Math.max(1,Math.round(image.height*scale))
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    const data=canvas.toDataURL('image/jpeg',0.84).split(',')[1]
    const id=C.id('p')
    storePhoto(id,data)
    return id
  }finally{URL.revokeObjectURL(url)}
}
export function memo(k:string,v?:string){
  const name=key+'.'+k
  if(v!==undefined)localStorage.setItem(name,v)
  return localStorage.getItem(name)||''
}
export function dayMemo(k:string){return memo(k)===today()}
