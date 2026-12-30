import {browser,view} from './browser.mjs'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const C=createRequire(import.meta.url)('../core/ledger.js')
const b=await browser()
const errors=[],checks=[]
let page
const d=C.initial()
Object.assign(d.auto,{enabled:true,access:true})
d.accounts=[{id:'wallet',name:'微信钱包',kind:'电子钱包',book:'daily',initial:100000,note:''},{id:'cash',name:'现金',kind:'现金',book:'daily',initial:30000,note:''}]
d.books.push({id:'work',name:'工作账本',budget:0,budgets:{}})
const now=Date.now()
const p=C.ingest(d,'清泉自来水有限公司\n-29.80\n当前状态\n支付成功\n商品\n自来水水费缴纳，清泉城市服务有限公司\n交易单号 TESTWX1234567890','wx','screen',now)
assert(p.review)
async function sheet(width=390,height=844,db=d,proposal=p){
  const ctx=await b.newContext({viewport:{width,height},hasTouch:true,isMobile:true,locale:'zh-CN',timezoneId:'Asia/Shanghai'})
  page=await ctx.newPage()
  page.setDefaultTimeout(4000)
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(({db,proposal})=>{
    window.envelope={rev:1,state:db};window.closedSheet=null
    window.ReviewHost={call(op,raw){
      const args=JSON.parse(raw)
      let value=true
      if(op==='review')value=proposal
      else if(op==='read')value=window.envelope
      else if(op==='write'){
        if(args.rev!==window.envelope.rev)return JSON.stringify({error:'版本冲突'})
        window.envelope={rev:args.rev+1,state:args.state}
        value=window.envelope.rev
      }else if(op==='closeReview'){window.closedSheet=args.saved||false}
      else if(op!=='ready')throw Error(op)
      return JSON.stringify({value})
    }}
  },{db,proposal})
  await page.goto(pathToFileURL('app/src/main/assets/receipt.html').href)
  await page.locator('.rs-sheet').waitFor()
  assert.deepEqual(await page.evaluate(()=>Array.from(document.scripts,s=>s.getAttribute('src'))),['ledger.js','receipt.js'])
  await page.waitForTimeout(270)
  return ctx
}
const text=s=>page.getByText(s,{exact:true}).filter({visible:true}).first()
const tap=async s=>{
  const option=page.locator('.dialog.menu .menu-list button').filter({hasText:s})
  if(await option.count())await option.first().click();else await text(s).click()
}
const frame=()=>page.evaluate(()=>({rev:window.envelope.rev,state:window.envelope.state,saved:window.closedSheet}))
const shot=async name=>{await page.waitForTimeout(210);await page.screenshot({path:'test-results/'+name+'.png'})}
try{
  for(const [w,h] of [[320,640],[360,740],[390,844],[430,932],[780,350]]){
    const ctx=await sheet(w,h)
    const layout=await page.locator('.rs-sheet').evaluate(el=>{
      const box=el.getBoundingClientRect(),a=el.querySelector('.rs-actions').getBoundingClientRect()
      return {width:box.width,top:Math.round(box.top),height:Math.round(box.height),bottom:a.bottom,over:el.scrollWidth-el.clientWidth,
        hidden:Array.from(el.querySelectorAll('button,small')).filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.textContent)}
    })
    await shot('review-'+w)
    assert(layout.over<=1&&layout.top>=0&&layout.bottom<=h,JSON.stringify(layout))
    assert.equal(await text('水费').locator('..').getAttribute('aria-pressed'),'true')
    assert.equal(await text('居家生活').locator('..').getAttribute('aria-pressed'),'true')
    assert.equal(await page.getByLabel('修改商家').inputValue(),'清泉自来水有限公司')
    await tap('取消')
    assert.deepEqual(await frame(),{rev:1,state:d,saved:false})
    checks.push({w,h,...layout})
    await ctx.close()
  }
  {
    const ctx=await sheet()
    await tap('无账户');await tap('微信钱包')
    await tap('不计预算')
    await tap('优惠')
    await page.getByRole('textbox',{name:'优惠金额（元）'}).fill('1.50')
    await page.locator('.dialog').getByText('确定').click()
    await tap('标签')
    await page.locator('.dialog input').fill('生活，家庭')
    await page.locator('.dialog').getByText('确定').click()
    await page.getByLabel('修改备注').fill('水费账单复核')
    await page.locator('.rs-date').click()
    await page.locator('.rs-days').getByText('13',{exact:true}).click()
    await page.getByLabel('时',{exact:true}).fill('10')
    await page.getByLabel('分',{exact:true}).fill('24')
    await tap('确定时间')
    await page.locator('.rs-actions button:last-child').evaluate(e=>{e.click();e.click()})
    const {rev,state:s,saved}=await frame()
    assert.equal(rev,2);assert(saved);assert.equal(s.inbox.length,1);assert.equal(s.records.length,1)
    const r=s.records[0]
    assert.equal(r.cents,2980);assert.equal(r.discount,150);assert.equal(r.account,'wallet')
    assert.equal(r.note,'水费账单复核');assert(r.noBudget&&!r.excluded);assert.equal(r.time,'10:24');assert(r.date.endsWith('-13'))
    assert.deepEqual(r.tags,['生活','家庭']);assert.equal(s.inbox[0].record,r.id)
    assert.equal(C.total(s.records).expense,2980)
    assert.equal(C.accountBalances(s,'daily').wallet,97020)
    checks.push('edited amount options, tags, budget exclusion, date/time and double submit')
    await ctx.close()
  }
  for(const type of ['收入','退款','报销','债务','转账']){
    const ctx=await sheet()
    await tap(type)
    if(type==='转账'){
      await tap('转出账户');await tap('微信钱包')
      await tap('转入账户');await tap('现金')
    }
    if(type==='债务')await tap('我借入')
    await tap('新增')
    const {state:s,saved}=await frame()
    assert(saved,type);assert.equal(s.inbox.length,1)
    if(type==='债务'){assert.equal(s.debts[0].kind,'borrow');assert.equal(s.records.length,0)}
    if(type==='退款')assert.equal(s.records[0].category,'其他收入-退款')
    if(type==='收入')assert.equal(s.records[0].type,'in')
    if(type==='报销')assert.equal(C.positions(s,'daily').claimable,2980)
    if(type==='转账'){assert.equal(C.total(s.records).expense,0);assert.equal(C.accountBalances(s,'daily').cash,32980)}
    await ctx.close();checks.push(type)
  }
  {
    const ctx=await sheet()
    const concurrent=C.copy(d)
    C.ingest(concurrent,'微信支付\n支付成功 ￥29.80\n交易单号 TESTWX1234567890','wx','notification',now+1000)
    await page.evaluate(s=>{window.envelope={rev:2,state:s}},concurrent)
    await tap('新增')
    const f=await frame()
    assert.equal(f.state.records.length,1);assert.equal(f.state.inbox.length,1);assert.equal(f.rev,2)
    await text('已入账').waitFor()
    await ctx.close();checks.push('notification race while confirming')
  }
  {
    const ctx=await sheet()
    await tap('日常账本');await tap('工作账本');await tap('食品餐饮');await tap('晚餐')
    await page.getByLabel('修改金额').click()
    await page.locator('.dialog input').fill('24.60')
    await page.locator('.dialog').getByText('确定').click()
    await tap('新增')
    const s=(await frame()).state
    assert.equal(s.records[0].book,'work');assert.equal(s.records[0].category,'食品餐饮-晚餐');assert.equal(s.records[0].cents,2460)
    await ctx.close();checks.push('book, amount and category change')
  }
  {
    const empty=C.ingest(d,'-','wx','screen',now,false,{hint:'empty'})
    const ctx=await sheet(360,740,d,empty)
    const submit=page.locator('.rs-actions button').last()
    assert.equal(await submit.innerText(),'填写金额')
    await submit.click()
    await page.locator('.dialog input').fill('27.16')
    await page.locator('.dialog').getByText('确定').click()
    await tap('收入')
    await page.getByLabel('修改商家').fill('补填测试')
    await submit.click()
    const {state:s,saved}=await frame()
    assert(saved)
    assert.equal(s.inbox.length,1)
    for(const item of [s.records[0],s.inbox[0]]){
      assert.equal(item.cents,2716)
      assert.equal(item.merchant,'补填测试')
      assert.equal(item.type,'in')
      assert(Array.isArray(item.tags)&&Array.isArray(item.photos))
    }
    assert.equal(s.records[0].autoId,s.inbox[0].id)
    assert.equal(s.inbox[0].record,s.records[0].id)
    assert.equal(s.inbox[0].reason,'')
    await ctx.close();checks.push('missing amount corrected in ledger and history')
  }
  {
    const exact=C.ingest(d,'账单详情\n清泉自来水有限公司\n-29.80\n当前状态 支付成功\n交易单号 TESTWX1234567890','wx','screen',now,false,{hint:'picked'})
    const s=C.copy(d)
    C.ingest(s,'微信支付\n支付成功 ￥29.80\n交易单号 TESTWX1234567890','wx','notification',now+1000)
    const ctx=await sheet(390,844,s,exact)
    await text('已入账').waitFor()
    assert(await page.locator('.rs-actions button').last().isDisabled())
    assert.equal((await frame()).state.records.length,1)
    await ctx.close();checks.push('exact order stays locked')
  }
  {
    const s=C.copy(d)
    C.ingest(s,'微信支付\n支付成功 ￥27.16','wx','notification',now+1000)
    const empty=C.ingest(s,'-','wx','screen',now,false,{hint:'empty'})
    const ctx=await sheet(390,844,s,empty)
    const submit=page.locator('.rs-actions button').last()
    await submit.click()
    await page.locator('.dialog input').fill('27.16')
    await page.locator('.dialog').getByText('确定').click()
    await submit.click()
    assert.equal((await frame()).state.records.length,1)
    await tap('另记一笔')
    assert.equal((await frame()).state.records.length,2)
    await ctx.close();checks.push('corrected amount conflict requires explicit approval')
  }
  {
    const db=C.copy(d)
    const detail='账单详情 全部账单\n清溪超市湖畔店\n-40.47\n交易成功\n支付时间 2026-12-29 18:07:59\n付款方式 花呗\n商品说明 12345678901234567890123456\n推荐服务\n利息7.2折，立减25.12元\n去分期'
    const open=()=>C.ingest(db,detail,'ali','screen',now,false,{hint:'detail',interactive:true})
    const first=open()
    assert.equal(first.cents,4047)
    assert.equal(first.discount,0)
    assert.equal(first.note,'')
    const saved={...first,id:'similar'}
    delete saved.status
    db.records.push(saved)
    const proposal=open()
    assert(proposal.picked&&proposal.review)
    const ctx=await sheet(390,844,db,proposal)
    assert.equal(await page.getByLabel('修改商家').inputValue(),'清溪超市湖畔店')
    assert.equal(await page.getByLabel('修改金额').textContent(),'−40.47')
    await text('有相近账单，请核实是否为另一笔交易').waitFor()
    await shot('review-ali-similar')
    await tap('核对重复')
    await text('另记一笔').waitFor()
    await page.locator('.dialog').getByText('取消',{exact:true}).click()
    await page.locator('.dialog').waitFor({state:'hidden'})
    assert.equal((await frame()).state.records.length,1)
    await tap('取消')
    assert.deepEqual(await frame(),{rev:1,state:db,saved:false})
    await ctx.close();checks.push('historical Alipay near-match, ad ignored and both cancellations leave the ledger unchanged')
  }
  {
    const selected=C.ingest(d,'账单详情\n春天超市\n-36.70\n当前状态 支付成功\n商品说明 日用品\n支付时间 2026-12-20 14:39\n付款方式 零钱\n交易单号 STORE2026122901\n账单服务\n全部账单\n本月支出 987.65','wx','screen',now,false,{hint:'picked'})
    assert.equal(selected.cents,3670)
    const ctx=await sheet(390,844,d,selected)
    assert.equal(await page.getByLabel('修改商家').inputValue(),'春天超市')
    assert.equal(await page.getByLabel('修改备注').inputValue(),'日用品')
    assert.equal(await page.getByLabel('修改金额').textContent(),'−36.70')
    await shot('review-detail-links')
    await page.locator('.rs-actions button').last().click()
    const {state:s,saved}=await frame()
    assert.equal(saved,true)
    assert.equal(s.records.length,1)
    assert.equal(s.inbox.length,1)
    assert.equal(s.records[0].date,'2026-12-20')
    assert.equal(s.records[0].time,'14:39')
    assert.equal(s.records[0].cents,3670)
    assert.equal(s.inbox[0].cents,3670)
    assert.equal(s.records[0].autoId,s.inbox[0].id)
    assert.equal(s.inbox[0].record,s.records[0].id)
    assert(!JSON.stringify(s).includes('987.65'))
    await ctx.close();checks.push('a detail with a monthly total and list link saves the reviewed amount only')
  }
  {
    const v=await view(b);page=v.page
    await tap('我的');await tap('自动记账');await tap('测试识别规则')
    await tap('微信详情');await tap('预览详情确认页')
    await shot('review-lab')
    await tap('完成预览')
    await text('测试识别规则').waitFor()
    await v.context.close();checks.push('offline preview')
  }
  assert.deepEqual(errors,[])
  await fs.writeFile('test-results/review-report.json',JSON.stringify(checks,null,2))
  console.log('Review checks passed',checks)
}catch(e){if(page&&!page.isClosed())await shot('review-error');console.error(errors);throw e}
finally{await b.close()}
