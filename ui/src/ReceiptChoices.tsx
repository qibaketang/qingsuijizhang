import React from 'react'
import {Bill,C,DB,money,ReceiptChoice} from './domain'

export function choosePrice(db:DB,r:Bill,price:ReceiptChoice,initial:Bill):Partial<Bill>{
  const type=price.type||initial.type,merchant=price.merchant||initial.merchant
  const category=type===r.type&&merchant===r.merchant?r.category:
    C.classify(db,merchant+' '+r.note,type,r.app||'',Number(r.time.slice(0,2)),r.book)
  return {type,merchant,category,cents:price.cents}
}

export function ReceiptChoices({items,pick}:{items?:ReceiptChoice[],pick:(choice:ReceiptChoice)=>void}){
  if(!items?.length)return null
  return <div className="receipt-options"><small>点选本笔金额，也可手动输入</small>
    <div>{items.map((a,index)=><button key={index} type="button" onClick={()=>pick(a)}>
      {a.label&&<span>{a.label}</span>}<b>{a.type==='in'?'+':a.type==='out'?'−':''}¥{money(a.cents)}</b>
    </button>)}</div>
  </div>
}
