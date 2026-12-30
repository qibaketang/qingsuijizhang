import {view,browser} from './browser.mjs'
import assert from 'node:assert/strict'
const b=await browser()
const bad=[]
try{
 for(const [width,height,big] of [[320,640,true],[360,740,false],[393,852,true],[430,932,false],[1024,768,false]]){
   const {context,page,errors}=await view(b,width,height)
   await page.evaluate(big=>{
     const key='qs.v1.preview',packet=JSON.parse(localStorage.getItem(key))
     packet.state.settings.large=big
     packet.state.settings.plus=true
     packet.state.accounts.push({id:'demoaccount',kind:'银行卡',name:'银行卡和备用金测试账户',book:'daily',initial:10987423067,note:''})
     const bill=packet.state.records.at(-1)
     bill.cents=8333456789
     bill.account='demoaccount'
     bill.merchant='小满商行与清泉咖啡的超长商户及备注测试'
     packet.state.records.push({...bill,id:'demoincome',type:'in',category:'职业收入-工资',cents:1999028811})
     localStorage.setItem(key,JSON.stringify(packet))
   },big)
   await page.reload()
   const label=t=>page.getByText(t,{exact:true}).filter({visible:true}).first()
   const inspect=async n=>{
     await page.waitForTimeout(150)
     if(width===320||width===393)await page.screenshot({path:'test-results/layout-'+width+'-'+n+'.png'})
     const result=await page.evaluate(()=>{
       const items=Array.from(document.querySelectorAll('.tab-main,.page-main,.cal-day,.cal-values,.day-heading,.cover,.asset-split,.stat-summary,.stats-cover,.chart-title,.bill-row,.tool-grid,.dock,.rank,.flow-tabs,.page-header,.row,.seg'))
       return items.filter(el=>el.clientWidth>0&&el.scrollWidth-el.clientWidth>3)
        .map(el=>[el.className,el.scrollWidth-el.clientWidth,el.textContent.slice(0,16)])
     })
     if(result.length)bad.push({width,n,result:result.slice(0,6)})
   }
   for(const [tab,n] of [['首页','home'],['日历','cal'],['资产','asset'],['统计','stats'],['我的','me'],['自动记账','auto'],['自动记账支持的应用','apps']]){
      await label(tab).click()
      await inspect(n)
   }
   assert.deepEqual(errors,[])
   await context.close()
 }
 if(bad.length){console.error(JSON.stringify(bad));process.exitCode=1}
 else console.log('PASS 35 responsive views at 320, 360, 393, 430 and 1024 px, including large type and large amounts')
}finally{await b.close()}
