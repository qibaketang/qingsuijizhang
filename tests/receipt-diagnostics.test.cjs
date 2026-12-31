const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const source=fs.readFileSync(require.resolve('../core/ledger.js'),'utf8')
const now=new Date(2026,11,30,12,3,12).getTime()
const pay='支付成功\n交易对方 青禾茶店\n实付金额 21.50元'
const bill='账单详情\n青禾茶店\n-21.50\n交易成功\n支付时间 2026-12-30 12:03:12\n付款方式 余额'

// Freeze only the sources of generated record IDs. Compare the entire packet,
// including ledger and inbox, with and without the diagnostic request.
function replay(events,trace,options){
  const C=vm.runInNewContext('const RealDate=Date; Date=class extends RealDate{constructor(...a){super(...(a.length?a:['+now+']))}}; let n=0;Math.random=()=>++n/1000;\n'+source+'\nLedgerCore')
  let db=C.initial()
  Object.assign(db.auto,{enabled:true,access:true,details:true,direct:true,aliOcr:true,notifications:true},options)
  return events.map(event=>{
    const input={app:'ali',channel:'screen',text:pay,hint:'result',now,feedback:true,diagnostics:true,interactive:true,...event}
    if(trace)input.trace=true
    const packet=JSON.parse(C.processJSON(JSON.stringify(db),JSON.stringify(input))||'null')
    if(packet?.state)db=packet.state
    return packet
  })
}
function compare(events,options){
  const plain=replay(events,false,options)
  const observed=replay(events,true,options)
  const matches=observed.map(p=>p?.match)
  for(const p of observed)if(p)delete p.match
  assert.deepEqual(observed,plain)
  return {matches,plain}
}

test('diagnostics preserve saved payments, pending, detail, manual and all exits',()=>{
  const typo='账单详情\n青禾茶店\n一21.5O\n当前状态 支付成功\n付款方式 零钱'
  const {plain}=compare([{}])
  assert.equal(plain[0].state.records.length,1)
  assert.equal(plain[0].candidate.status,'booked')
  assert.ok(compare([{text:bill,hint:'detail'}]).plain[0].review)
  for(const seconds of [20,149,151])compare([{}, {text:pay.replace('青禾茶店','松溪书屋'),now:now+seconds*1000}])
  for(const hint of ['detail','picked'])compare([{hint,text:typo}])
  for(const text of [bill,bill+'\n推荐服务\n下次实付 10.00元',bill+'\n使用帮助\n退款金额说明']){
    compare([{text,hint:'detail'}])
    compare([{text,hint:'picked'}])
  }
  for(const options of [{direct:false},{minCents:4000},{ignored:['青禾茶店']},{details:false}])
    compare([{},{text:bill,hint:'detail'},{channel:'notification',hint:'',interactive:false}],options)
})
test('only an actual duplicate match contributes a fixed diagnostic code',()=>{
  for(const [event,code] of [[{},'similar'],[{ref:'test-event'},'event'],[{text:pay+'\n交易单号 88800099112233'},'id']]){
    const {matches}=compare([event,{...event,now:now+1000}])
    assert.deepEqual(matches,[undefined,code])
  }
  assert.equal(compare([{match:'arbitrary'}]).matches[0],undefined)
})
