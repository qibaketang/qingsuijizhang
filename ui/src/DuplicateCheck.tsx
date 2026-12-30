import React,{useMemo,useState} from 'react'
import {History,Undo2} from 'lucide-react'
import {Bill,C,Candidate,DB,deleteBill} from './domain'
import {change,revision,useDB} from './platform'
import {Card,Empty,Hint,Money,Page,Row,useNav} from './ui'

/** Compare prior automatic entries only. Never infer duplicate manual spending just from a price. */
export function findPairs(s:DB){
  const pairs:{before:Bill,after:Bill,why:string}[]=[]
  const exact=new Map<string,Bill>(),context=new Map<string,Bill>()
  const origins=new Map(s.inbox.filter(p=>!!p.record).map(p=>[p.record,p]))
  for(const r of s.records){
    if(!r.autoId||r.planId||r.claim?.received)continue
    const source=origins.get(r.id)
    const app=r.app||source?.app||r.source
    const prefix=[r.book,r.type,r.cents,app].join('/')
    const id=r.order||source?.order
    const key=id?prefix+'/'+id:''
    const merchant=(r.merchant||source?.merchant||'').replace(/\s+/g,'').toLowerCase()
    const label=merchant?prefix+'/'+r.date+'/'+r.time+'/'+merchant:''
    const first=key&&exact.get(key)
    const other=label&&context.get(label)
    if(first)pairs.push({before:first,after:r,why:'交易号和金额相同'})
    else if(other&&!(id&&other.order&&other.order!==id))pairs.push({before:other,after:r,why:'商家、金额和交易分钟相同'})
    if(key&&!first)exact.set(key,r)
    if(label&&!other)context.set(label,r)
  }
  return pairs.reverse()
}
type Undo={bill:Bill,position:number,logs:Candidate[],rev:number}
export function DuplicateCheck(){
  const s=useDB(),nav=useNav(),pairs=useMemo(()=>findPairs(s),[s])
  const [undo,U]=useState<Undo|null>(null)
  async function remove(row:Bill){
    const position=s.records.findIndex(r=>r.id===row.id),logs=s.inbox.filter(i=>i.record===row.id)
    const rev=revision()
    if(!await nav.ask('移除选中的这一笔？',row.date+' '+row.time+' · '+(row.merchant||row.category)+' · '+(row.cents/100).toFixed(2)+' 元。账户余额和统计会同步更新。请确认另一笔已经保留。','移除这一笔',true))return
    const ok=change(next=>{
      if(revision()!==rev||next.records[position]?.id!==row.id)throw Error('账本已更新，请重新核对')
      deleteBill(next,row.id)
    },'已移除一笔')
    if(ok)U({bill:row,position,logs,rev:revision()})
  }
  function restore(){
    if(!undo)return
    if(change(next=>{
      if(revision()!==undo.rev||C.find(next.records,undo.bill.id))throw Error('账本有新改动，无法撤销这次操作')
      next.records.splice(undo.position,0,undo.bill)
      for(const i of undo.logs){const current=C.find(next.inbox,i.id);if(current)Object.assign(current,i)}
    },'已撤销移除'))U(null)
  }
  return <Page title="核对重复入账">
    <Hint>这里只比对自动记账产生的记录。相同金额可能是两次真实付款，请核对后再移除。最近一次移除可在离开本页或再次改账前撤销。</Hint>
    {undo&&revision()===undo.rev&&<Card><Row label="撤销刚才的移除" icon={Undo2} onClick={restore}/></Card>}
    {pairs.map(({before,after,why})=><Card key={after.id} title={why+' · '+(C.find(s.books,after.book)?.name||'')}>
      {[before,after].map(r=><div key={r.id}>
        <Row label={r.merchant||r.category} sub={r.source+' · '+r.date+' '+r.time+' · '+r.category} aside={<Money row={r}/>} onClick={()=>nav.go('bill',{id:r.id})}/>
        <div className="mini-actions"><button className="expense" onClick={()=>remove(r)}>移除这一笔</button></div>
      </div>)}</Card>)}
    {!pairs.length&&<Empty icon={History} title="没有找到需要核对的重复入账" sub="按相同交易号，或商家、金额和分钟完全相同进行筛选。"/>}
  </Page>
}
