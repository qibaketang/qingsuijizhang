import {browser,view} from './browser.mjs'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const baseline=process.argv.includes('--baseline')
const b=await browser()
const fmt=c=>(c<0?'-':'')+Math.floor(Math.abs(c)/100).toLocaleString('en-US')+'.'+String(Math.abs(c)%100).padStart(2,'0')
const results=[]
async function load(page,scenario,big){
 const totals=await page.evaluate(({scenario,big})=>{
   const key='qs.v1.preview',packet=JSON.parse(localStorage.getItem(key)),db=packet.state
   const book=db.books.find(t=>t.id===db.current)
   book.budget=scenario==='unset'?0:200000
   book.budgets={}
   db.settings.large=big;db.settings.plus=true
   const bill={...db.records.at(-1),type:'out',category:'购物消费-服饰鞋包',discount:0,merchant:'南风服装店',time:'10:10',note:'',tags:[],account:'',excluded:false,noBudget:false,book:db.current,date:LedgerCore.date(new Date()),claim:undefined}
   let rows=[{...bill,cents:158569,discount:2416},{...bill,cents:10,merchant:'会员卡',category:'购物消费',time:'09:10'},{...bill,cents:360,merchant:'小满早餐店',category:'食品餐饮-早餐',time:'08:10'}]
   if(scenario==='empty')rows=[]
   if(scenario==='under')rows=[{...bill,cents:99999}]
   if(scenario==='over')rows=[{...bill,cents:100000}]
   if(scenario==='middle')rows=[{...bill,cents:12345678,discount:6030},{...bill,cents:333301,type:'in',category:'职业收入-工资'}]
   if(scenario==='huge')rows=[{...bill,cents:901234567890,discount:783456789012,claim:{received:1,date:bill.date,account:''},excluded:true,note:'很长的备注'.repeat(20)},{...bill,cents:999999999999},{...bill,cents:500999999999,type:'in',category:'职业收入-工资'}]
   if(scenario==='many')rows=Array.from({length:1200},(_,i)=>({...bill,cents:10000001+i,merchant:'测试交易 '+(i+1)}))
   if(scenario==='max')rows=Array.from({length:1200},(_,i)=>({...bill,cents:999999999999-i,type:i%3===1?'in':'out'}))
   db.records=rows.map((r,i)=>({...r,id:'home-test-'+i}))
   localStorage.setItem(key,JSON.stringify(packet))
   const t=LedgerCore.total(db.records)
   return [t.income,t.balance,book.budget?book.budget-t.expense:null,t.expense]
 },{scenario,big})
 await page.reload()
 await page.locator('.home-cover').waitFor()
 await page.evaluate(()=>document.fonts.ready)
 return totals.map(v=>v===null?'设置预算':fmt(v))
}
async function check(page,result,expected,where,scenario){
 const problems=await page.evaluate(expected=>{
   const problems=[]
   const rect=el=>el.getBoundingClientRect()
   const cells=[...document.querySelectorAll('.home-cover .cover-value')]
   const buttons=[...document.querySelectorAll('.cover-row button')]
   const art=rect(document.querySelector('.garden-home'))
   const labels=buttons.map(el=>rect(el.querySelector(':scope>span')))
   if(!labels.every(l=>l.y===labels[0].y))problems.push('columns stacked')
   for(const [i,cell] of cells.entries()){
     const box=rect(cell),ink=rect(cell.firstElementChild)
     if(ink.left<box.left-.5||ink.right>box.right+.5||ink.height>box.height+.5)problems.push('clipped value '+i+' '+cell.textContent+' '+ink.width+'/'+box.width)
     if(ink.right>art.left&&ink.bottom>art.top)problems.push('illustration overlap')
     if(!cell.closest('button').getAttribute('aria-label')?.includes(expected[i]))problems.push('inaccessible amount '+i)
     if(parseFloat(getComputedStyle(cell.firstElementChild).fontSize)<11.7)problems.push('unreadably small '+cell.textContent)
   }
   const row=document.querySelector('.bill-row')
   if(row&&row.querySelector('s')&&rect(row.querySelector('s')).top<rect(row.querySelector('.money')).bottom)problems.push('original price competes with net')
   for(const el of document.querySelectorAll('.cover-row button,.month-spend,.cover-value,.home-cover,.bill-row,.bill-meta,.bill-flags,.bill-main,.day-heading,.summary-line,.home')){
     if(el.scrollWidth>el.clientWidth+1)problems.push(el.className+' overflow '+(el.scrollWidth-el.clientWidth))
   }
   for(const el of document.querySelectorAll('.bill-amount .money,.bill-flags s,.summary-line>span')){
     if(el.getClientRects().length>1||rect(el).height>parseFloat(getComputedStyle(el).fontSize)*2)problems.push('split digits')
   }
   return problems.slice(0,5)
 },expected)
 assert.deepEqual(problems,[],where)
 const compact=result.texts.some(v=>/[万亿]/.test(v))
 assert.equal(result.more,compact,where+' exact amounts control')
 result.texts.forEach((text,i)=>{
   if(!/[万亿]/.test(text))assert.equal(text.replaceAll(',',''),expected[i].replaceAll(',',''),where+' amount '+i)
   else{
     const m=text.match(/^(≈)?(-?[0-9.]+)(万亿|亿|万)$/)
     assert.ok(m,where+' unit')
     const actual=Number(expected[i].replaceAll(',','')),scale={'万亿':1e12,'亿':1e8,'万':1e4}[m[3]]
     const delta=Math.abs(Number(m[2])*scale-actual)
     assert.equal(!!m[1],delta>.005,where+' rounding indicator')
     assert.ok(delta<scale*.51,where+' invalid approximation')
   }
 })
 if(compact){
   await page.locator('.cover-exact').click()
   const detail=page.getByRole('dialog')
   const labels=await detail.locator('.menu-list button').allTextContents()
   assert.equal(labels.length,4)
   for(const [i,v] of expected.entries())assert.ok(labels[i].includes(v),where+' lost cents '+i)
   if(where==='390px default max')await page.screenshot({path:'test-results/cover-390-detail.png'})
   await detail.getByRole('button',{name:'关闭'}).click()
 }
 if(scenario==='sample'){
   assert.deepEqual(result.texts,['0.00','-1,589.39','410.61','1,589.39'],where)
   const top=page.locator('.bill-row').first()
   assert.equal(await top.locator('.money').textContent(),'-1,585.69')
   assert.equal(await top.locator('s').textContent(),'1,609.85')
   assert.equal(await top.locator('em').textContent(),'惠24.16')
   assert.ok(await top.locator('.truncate').evaluate(el=>el.clientWidth>=el.scrollWidth-1),where+' sample category lost')
 }
 if(scenario==='many'){
   assert.equal(await page.locator('.bill-row').count(),80)
   await page.locator('.more-btn').click()
   assert.equal(await page.locator('.bill-row').count(),160)
   await page.locator('.home').evaluate(el=>el.scrollTop=0)
   const after=await inspect(page)
   assert.deepEqual(after,result,where+' changed after paging')
 }
}
async function resizeAndNavigate(page,big){
 const expected=await load(page,'huge',big)
 const before=await inspect(page)
 for(const [width,height] of [[320,680],[844,390],[390,844]]){
   await page.setViewportSize({width,height})
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
   await check(page,await inspect(page),expected,'resized '+width+' '+big,'huge')
 }
 assert.deepEqual(await inspect(page),before)
 await page.locator('.month-spend').click()
 await page.locator('input[type=month]').fill('2001-01')
 await page.getByRole('button',{name:'确定',exact:true}).click()
 const other=await inspect(page)
 assert.equal(other.height,before.height)
 assert.deepEqual(other.texts,['0.00','0.00','2,000.00','0.00'])
 assert.equal(other.more,false)
 await page.getByText('回本月',{exact:true}).click()
 assert.deepEqual(await inspect(page),before)
 await page.locator('.cover-exact').click()
 await page.locator('.menu-list button').last().click()
 await page.locator('.layer:not([hidden]) .bill-row').first().waitFor()
 await page.keyboard.press('Escape')
 await page.locator('.home-cover').waitFor()
 assert.deepEqual(await inspect(page),before)
}
async function inspect(page){
 return page.evaluate(()=>{
   const q=s=>document.querySelector(s)
   const cover=q('.home-cover')
   const rect=el=>{const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height].map(v=>Math.round(v*10)/10)}
   const buttons=[...cover.querySelectorAll('.cover-row button,.month-spend')]
   return {height:rect(cover)[3],buttons:buttons.map(rect),texts:buttons.map(el=>el.querySelector('b,strong').textContent),
     more:!!q('.cover-exact'),row:rect(q('.cover-row')),art:rect(q('.garden-home'))}
 })
}
try{
 for(const [width,height] of [[390,844],[320,680],[360,800],[393,852],[430,932],[1024,768]])for(const big of [false,true]){
   const {context,page,errors}=await view(b,width,height)
   if(baseline)await page.goto(pathToFileURL(resolve('交付/历史版本/1.1.0/青穗记账-电脑体验版.html')).href)
   let initial
   for(const scenario of ['empty','under','over','sample','unset','middle','huge','many','max']){
     const expected=await load(page,scenario,big)
     const result=await inspect(page)
     if(!baseline){
       initial??=result
       const where=width+'px '+(big?'large ':'default ')+scenario
       for(const key of ['height','buttons','row','art'])assert.deepEqual(result[key],initial[key],where+' unstable '+key)
       await check(page,result,expected,where,scenario)
     }
     if(['empty','sample','huge','many'].includes(scenario)&&((320===width&&big)||(390===width&&!big)))
       await page.screenshot({path:'test-results/cover-'+(baseline?'old-':'')+width+'-'+scenario+'.png'})
     results.push({width,big,scenario,...result,expected})
   }
   if(!baseline&&width===390)await resizeAndNavigate(page,big)
   assert.deepEqual(errors,[])
   await context.close()
   console.log('width',width,'heights and sample text',results.slice(-9).map(r=>r.height).join('/'),JSON.stringify(results.at(-6).texts))
 }
 await writeFile('test-results/cover-'+(baseline?'old':'layout')+'.json',JSON.stringify(results,null,2))
}finally{await b.close()}
