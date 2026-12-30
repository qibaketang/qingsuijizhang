import {C,Bill,Candidate,DB,saveBill} from './domain'

function isCandidate(b:Bill):b is Candidate{return 'status' in b}

export function sameOrder(p:Candidate,q?:Bill){
  return !!(q&&p.app&&p.app===q.app&&p.order&&
    (p.order===q.order||p.order===q.shopOrder||p.shopOrder&&p.shopOrder===q.order))
}

/** Called inside change(), on a fresh revision. A notification can arrive while the sheet is open. */
export function matchReceipt(s:DB,p:Candidate,bill?:Bill) {
  // Check the corrected total as well as the original order. Never match zero
  // or rely on a stale candidate after the user supplies a missing amount.
  const original=p.cents||p.order?C.similar(s,p,p.at):null
  const edited=bill&&(p.cents!==bill.cents||p.book!==bill.book||p.merchant!==bill.merchant||
    p.date!==bill.date||p.time!==bill.time||p.type!==bill.type)
  const similar=bill&&bill.cents&&edited&&!sameOrder(p,original||undefined)
    ?C.similar(s,{...p,cents:bill.cents,book:bill.book,merchant:bill.merchant,date:bill.date,time:bill.time,type:bill.type},p.at)
    :original
  if(similar&&(!isCandidate(similar)||similar.status==='booked'))return {booked:true,existing:similar as Candidate|Bill}
  const active=similar&&isCandidate(similar)&&similar.status==='pending'?similar:undefined
  return {booked:false,pending:active}
}

export function confirmReceipt(s:DB,p:Candidate,bill:Bill,debt?:'lend'|'borrow',confirmedSeparateId=''){
  if(!C.find(s.books,bill.book))throw Error('原账本不存在，请重新选择')
  if(bill.account&&C.find(s.accounts,bill.account)?.book!==bill.book)throw Error('请选择有效账户')
  if(!Number.isSafeInteger(bill.cents)||bill.cents<=0||bill.cents>999999999999)throw Error('请填写有效金额')
  const match=matchReceipt(s,p,bill)
  const separate=!sameOrder(p,match.existing)&&confirmedSeparateId&&confirmedSeparateId===match.existing?.id&&(p.picked||['image','share'].includes(p.channel))
  if((match.booked&&!separate)||C.find(s.inbox,p.id)?.status==='booked')throw Error('该笔交易已入账，无需重复添加')
  if(p.pendingId){
    const waiting=C.find(s.inbox,p.pendingId)
    if(waiting&&waiting.status!=='pending')throw Error('这笔交易已处理，请重新打开账单')
  }
  const pending=match.pending||C.find(s.inbox,p.pendingId||'')
  const item:Candidate=pending||{...p,status:'pending',record:'',reason:''}
  if(!pending)s.inbox.push(item)
  if(item.status!=='pending')throw Error('请重新打开账单核对')
  delete item.choices
  delete item.picked
  delete item.review
  delete item.pendingId
  if(p.order&&!item.order&&item.app===p.app)item.order=p.order
  item.tags=item.tags||[];item.photos=item.photos||[]
  item.book=bill.book
  item.account=bill.account;item.to=bill.to
  if(debt){
    if(!bill.merchant.trim())throw Error('请填写对方姓名')
    const id=C.id('d')
    s.debts.push({id,book:bill.book,name:bill.merchant,kind:debt,cents:bill.cents,date:bill.date,account:bill.account,payments:[],note:bill.note})
    item.status='booked';item.reason='';item.debtId=id
    item.category=debt==='lend'?'我借出':'我借入'
    item.merchant=bill.merchant;item.cents=bill.cents;item.type=bill.type;item.date=bill.date;item.time=bill.time
    return
  }
  saveBill(s,bill,item.id)
}
