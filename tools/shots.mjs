import {view,browser} from './browser.mjs'
const b=await browser()
try{
 const {page,errors}=await view(b,Number(process.argv[2])||390,844)
 const shot=async name=>{await page.waitForTimeout(240);await page.screenshot({path:'test-results/'+name+'.png'})}
 const click=label=>page.getByText(label,{exact:true}).filter({visible:true}).first().click()
 await shot('home')
 await click('日历');await shot('cal')
 await click('资产');await shot('asset')
 await click('统计');await shot('stat')
 await click('我的');await shot('me')
 await click('自动记账');await shot('auto')
 await page.getByText('自动记账支持的应用').click();await shot('sources')
 await page.keyboard.press('Escape');await page.keyboard.press('Escape')
 await click('首页');await click('添加一条新记账');await shot('edit')
 console.log('Screenshots complete',errors)
}finally{await b.close()}
