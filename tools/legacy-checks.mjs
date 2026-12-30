import {browser,view} from './browser.mjs'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const C=createRequire(import.meta.url)('../core/ledger.js')
const browserInstance=await browser()
const {page,errors}=await view(browserInstance)
const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('qs.v1.preview')).state)
const find=s=>page.getByText(s,{exact:true}).filter({visible:true}).first()
const tap=s=>find(s).click()
const dialog=s=>page.locator('.dialog').getByText(s,{exact:true}).click()
try{
  const original=C.initial()
  delete original.receiptVersion;delete original.auto.details;delete original.auto.wxOcr
  original.auto.enabled=true;original.auto.access=true
  original.categories=original.categories.filter(c=>c.name!=='居家生活-水费')
  for(let i=0;i<3;i++){
    const p={...C.draft(original,'支付成功\n付款金额 55.00元\n商户名称 青禾面馆','ali','screen',Date.now()),id:'i'+i,status:'booked',reason:'',record:'r'+i,at:Date.now(),order:i===2?'otherid':'repeatedid'}
    const r={...C.toRecord(p),autoId:p.id,id:p.record}
    if(i!==1)original.inbox.push(p)
    original.records.push(r)
    if(i===0)for(let j=1;j<8;j++)original.inbox.push({...p,id:'dup'+j,status:'duplicate',record:'',reason:'疑似重复，请核对后再入账'})
  }
  original.inbox.push({...original.inbox[0],order:'',id:'pending',cents:3700,status:'pending',record:'',note:'需要核对'})
  await page.evaluate(s=>localStorage.setItem('qs.v1.preview',JSON.stringify({rev:8,state:s})),original)
  await page.reload()
  await find('我的').waitFor()
  let s=await read()
  assert.equal(s.receiptVersion,2);assert(s.auto.details);assert(!s.auto.wxOcr)
  assert(s.auto.enabled&&s.auto.access);assert.equal(s.categories.filter(c=>c.name==='居家生活-水费').length,1)
  assert.deepEqual(s.records,original.records);assert.deepEqual(s.inbox,original.inbox)
  await tap('我的');await tap('自动记账');await tap('已识别的账单')
  await find('旧版重复提示已折叠 · 7 条').waitFor()
  assert.equal(await page.locator('.inbox-row').count(),3)
  await page.screenshot({path:'test-results/legacy-check.png'})
  await tap('清理旧版重复提示');await dialog('清理提示')
  s=await read();assert.equal(s.inbox.length,3);assert.equal(s.inbox.filter(i=>i.status==='pending').length,1)
  assert.deepEqual(s.records,original.records)
  await tap('核对重复入账')
  assert.equal(await page.getByText('移除这一笔',{exact:true}).count(),2)
  await page.getByText('移除这一笔',{exact:true}).first().click();await dialog('移除这一笔')
  assert.equal((await read()).records.length,2)
  await tap('撤销刚才的移除')
  assert.deepEqual((await read()).records,original.records)
  await page.reload()
  await find('我的').waitFor()
  assert.deepEqual((await read()).records,original.records)
  assert.equal((await read()).inbox.length,3)
  assert.deepEqual(errors,[])
  console.log('PASS legacy v1 upgrade, settings and categories, 7 folded/cleared warnings, ordinary pending stays, only known duplicates grouped, user removal and undo.')
}catch(e){await page.screenshot({path:'test-results/legacy-error.png'});throw e}
finally{await browserInstance.close()}
