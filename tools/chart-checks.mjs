import assert from 'node:assert/strict'
import {view,browser} from './browser.mjs'
const b=await browser()
const {page,errors}=await view(b)
try{
 await page.evaluate(()=>{
   const env=JSON.parse(localStorage.getItem('qs.v1.preview'))
   const anchor=env.state.records.at(-1)
   env.state.records=[
     {...anchor,id:'a1',time:'09:59',cents:2030},
     {...anchor,id:'a2',time:'10:00',cents:2000},
     {...anchor,id:'a3',time:'11:59',cents:807},
     {...anchor,id:'a4',time:'12:00',cents:600},
     {...anchor,id:'a5',time:'11:01',excluded:true,cents:500},
     {...anchor,id:'a6',time:'11:06',type:'in',cents:400}
   ]
   localStorage.setItem('qs.v1.preview',JSON.stringify(env))
 })
 await page.reload()
 const click=t=>page.getByText(t,{exact:true}).filter({visible:true}).first().click()
 await click('统计');await click('日常');await click('收支统计')
 await page.locator('.layer:not([hidden]) button.row').filter({hasText:'10时'}).first().click()
 await page.getByText(/10:00–11:59/).filter({visible:true}).first().waitFor()
 const rows=await page.locator('.layer:not([hidden]) .bill-row').allInnerTexts()
 assert.equal(rows.length,2,JSON.stringify(rows))
 assert.ok(rows.some(r=>r.includes('20.00')))
 assert.ok(rows.some(r=>r.includes('8.07')))
 await click('清空筛选 ×')
 assert.equal(await page.locator('.layer:not([hidden]) .bill-row').count(),6)
 assert.deepEqual(errors,[])
 console.log('PASS chart drilldown boundaries, direction, exclusions and clearing the search filter')
} catch(e){
 console.error((await page.locator('body').innerText()).slice(-600))
 throw e
}finally{await b.close()}
