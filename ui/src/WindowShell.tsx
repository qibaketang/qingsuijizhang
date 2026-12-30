import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Check,X} from 'lucide-react'
import {ReviewSheet} from './ReviewSheet'
import {C,Candidate,today} from './domain'
import {boot,bus,native,reviewHost,useDB} from './platform'
import {IconButton,Nav,NavContext,Option,Route,Tab} from './ui'

type Pages=(tab:Tab,stamp:string,stack:Route[],modal:boolean,book:string)=>React.ReactNode
type Modal={kind:'menu',title:string,items:Option[]}|{kind:'ask',title:string,message:string,label:string,danger:boolean,resolve:(v:boolean)=>void}|{kind:'input',title:string,value:string,placeholder:string,mode:string,resolve:(v:string|null)=>void}
function ModalView({modal:m,dismiss}:{modal:Modal,dismiss:()=>void}){
  const [val,V]=useState(m.kind==='input'?m.value:'')
  const ref=useRef<HTMLInputElement>(null)
  useEffect(()=>{if(ref.current){ref.current.focus();if(['text','password'].includes(ref.current.type))ref.current.select()}},[])
  const cancel=()=>{dismiss();if(m.kind==='ask')m.resolve(false);if(m.kind==='input')m.resolve(null)}
  const ok=()=>{dismiss();if(m.kind==='ask')m.resolve(true);if(m.kind==='input')m.resolve(val)}
  return <div className={'mask '+m.kind} onClick={cancel}><section className={'dialog '+m.kind} role="dialog" aria-modal="true" aria-label={m.title} onClick={e=>e.stopPropagation()}>
    <div className="split"><h2>{m.title}</h2>{m.kind==='menu'&&<IconButton label="关闭" icon={X} onClick={cancel} size={20}/>}</div>
    {m.kind==='menu'?<div className="menu-list scroll">{m.items.map(({label,sub,act,icon:Icon,checked,danger},i)=><button key={i} onClick={()=>{dismiss();act()}} className={danger?'expense':checked?'brand':''}>
      {Icon&&<Icon size={21}/>}<span>{label}{sub&&<small>{sub}</small>}</span>{checked&&<Check size={19}/>}</button>)}</div>:<>
      {m.kind==='ask'?<p>{m.message}</p>:<input ref={ref} aria-label={m.title} type={m.mode==='decimal'?'text':m.mode} inputMode={m.mode==='decimal'?'decimal':undefined} autoComplete="off" maxLength={m.mode==='password'?128:80} value={val} onChange={e=>V(e.target.value)} placeholder={m.placeholder} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)ok()}}/>}
      <div className="dialog-actions"><button onClick={cancel}>取消</button><button className={m.kind==='ask'&&m.danger?'expense':'brand'} onClick={ok}>{m.kind==='ask'?m.label:'确定'}</button></div>
    </>}
  </section></div>
}
function Toast(){
  const [text,T]=useState('')
  useEffect(()=>{
    let id=0
    const show=(e:Event)=>{T((e as CustomEvent).detail);clearTimeout(id);id=window.setTimeout(()=>T(''),2850)}
    bus.addEventListener('toast',show)
    return ()=>{bus.removeEventListener('toast',show);clearTimeout(id)}
  },[])
  return text?<div className="toast" role="status">{text}</div>:null
}
function App({pages}:{pages?:Pages}){
  const db=useDB()
  const [proposal]=useState(()=>reviewHost?native<Candidate>('review'):null)
  const [tab,select]=useState<Tab>('home')
  const [stack,push]=useState<Route[]>([])
  const [modal,M]=useState<Modal|null>(null)
  const [stamp,T]=useState(today)
  const ref=useRef({tab,stack,modal})
  ref.current={tab,stack,modal}
  function cancel(){
    const m=ref.current.modal
    if(!m)return false
    M(null);if(m.kind==='input')m.resolve(null);else if(m.kind==='ask')m.resolve(false)
    return true
  }
  const nav:Nav={
    setTab(t){if(t===ref.current.tab)document.querySelector('.tab-main')?.scrollTo({top:0,behavior:'smooth'});select(t)},
    go(name,p={}){push(prev=>[...prev,{name,p,key:C.id()}])},
    back(depth=1){push(prev=>prev.slice(0,-depth))},
    root(t){push([]);M(null);if(t)select(t)},
    menu(title,items){M({kind:'menu',title,items})},
    ask(title,message,label='确定',danger=false){return new Promise(resolve=>M({kind:'ask',title,message,label,danger,resolve}))},
    input(title,value='',placeholder='',mode='text'){return new Promise(resolve=>M({kind:'input',title,value,placeholder,mode,resolve}))}
  }
  useEffect(()=>{
    const goBack=()=>{
      if(cancel())return true
      if(reviewHost){native('closeReview');return true}
      if(ref.current.stack.length){nav.back();return true}
      if(ref.current.tab!=='home'){select('home');return true}
      return false
    }
    window.goBack=goBack
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')goBack()}
    const update=()=>T(today())
    const handle=(e:Event)=>{
      const event=(e as CustomEvent).detail
      if(event.type==='open'){
        cancel()
        if(event.page==='home')nav.root('home')
        else if(event.page==='auto')nav.go('auto')
        else if(event.page==='inbox')nav.go('inbox',{})
        else if(event.page==='edit')nav.go('edit')
        else if(event.page==='share')nav.go('smart',{mode:event.image?'image':'text',text:event.text||'',shared:true})
      }
      if(event.type==='resume')update()
    }
    window.addEventListener('keydown',key)
    bus.addEventListener('native',handle)
    bus.addEventListener('tick',update)
    return ()=>{window.removeEventListener('keydown',key);bus.removeEventListener('native',handle);bus.removeEventListener('tick',update)}
  },[])
  return <NavContext.Provider value={nav}>
    <div className={'app'+(db.settings.large?' large-text':'')} data-theme={db.settings.theme}>
      {proposal?<ReviewSheet proposal={proposal} trial={!!proposal.diagnostic}/>:pages?.(tab,stamp,stack,!!modal,db.current)}
      {modal&&<ModalView key={modal.kind+modal.title} modal={modal} dismiss={()=>M(null)}/>}
      <Toast/>
    </div>
  </NavContext.Provider>
}
class Guard extends React.Component<{children:React.ReactNode},{failed:boolean}>{
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(e:Error){console.error(e.message)}
  render(){return this.state.failed?<Failure/>:this.props.children}
}
function Failure(){return <div className="startup-error"><h1>账本暂时无法打开</h1><p>请检查本机存储空间或重新打开应用。请勿清除数据。</p><button onClick={()=>location.reload()}>重新加载</button></div>}

// The external confirmation window never needs the dashboard, charts, calendar or file importers.
export function mount(pages?:Pages){
  const root=createRoot(document.getElementById('root')!)
  try{
    if(!pages&&!reviewHost)throw Error('请从账单详情打开核对窗口')
    boot()
    root.render(<Guard><App pages={pages}/></Guard>)
  }catch(e){console.error(e);root.render(<Failure/>)}
}
