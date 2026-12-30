import {browser,view} from './browser.mjs'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'

function sheet() {
  const header=['交易时间','交易类型','交易对方','商品','收/支','金额(元)','支付方式','当前状态','交易单号','商户单号','备注']
  const data=[
    [46026.5,'商户消费','测试便利店','文具','支出','¥13.50','零钱','支付成功','WXTEST0001','','/'],
    ['2026-01-04 14:15:13','微信红包','示例朋友','新年红包','收入',7.06,'零钱','已存入零钱','WXTEST0002','', '测试红封'],
    ['2026-01-04 14:15:13','微信红包','示例朋友','新年红包','收入',7.06,'零钱','已存入零钱','WXTEST0002','', '测试红封'],
    ['2026-02-30 11:00:00','商户消费','不存在','错误日期','支出','55','零钱','支付成功','WXTEST0003','',''],
    ['2026-01-02 11:00:00','转账','朋友','测试','支出','99.00','零钱','交易关闭','WXTEST0004','',''],
    ['2026-01-04 15:18:19','零钱提现','零钱','提现','中性交易','25.00','零钱','已到账','WXTEST0005','','']
  ]
  const row=(i,arr)=>'<row r="'+i+'">'+arr.map((v,j)=>{
    const ref=String.fromCharCode(65+j)+i
    if(i===3)return '<c r="'+ref+'" t="s"><v>'+j+'</v></c>'
    if(typeof v==='number')return '<c r="'+ref+'" t="n"><v>'+v+'</v></c>'
    return '<c r="'+ref+'" t="inlineStr"><is><t>'+v+'</t></is></c>'
  }).join('')+'</row>'
  const xmlns='xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
  const xml='<worksheet '+xmlns+'><sheetData>'+row(1,['微信支付账单明细列表'])+row(3,header)+data.map((r,i)=>row(i+4,r)).join('')+'</sheetData></worksheet>'
  const strings='<sst '+xmlns+'>'+header.map(h=>'<si><t>'+h+'</t></si>').join('')+'</sst>'
  return Buffer.from(zipSync({'xl/sharedStrings.xml':strToU8(strings),'xl/worksheets/sheet1.xml':strToU8(xml)}))
}
const gbk=Buffer.from('d6a7b8b6b1a6bdbbd2d7d5cbb5a50d0abdbbd2d7cab1bce42cbdbbd2d7b7d6c0e02cbdbbd2d7b6d4b7bd2cc9ccc6b7cbb5c3f72ccad52fd6a72cbdf0b6ee28d4aa292ccad52fb8b6bfeeb7bdcabd2cbdbbd2d7d7b4ccac2cbdbbd2d7b6a9b5a5bac52cb1b8d7a20d0a323032362d30352d303120393a33353a30352cb2cdd2fb2cbdadc4cfd4e7b5e32cb6b9bdac2cd6a7b3f62c362e32352cd3e0b6ee2cbdbbd2d7b3c9b9a62c47424b54455354303030312c2f0d0a','hex')
const b=await browser()
const {page,errors}=await view(b)
try{
 const label=name=>page.getByText(name,{exact:true}).filter({visible:true}).first()
 const click=async name=>await label(name).click()
 const dialogOk=async name=>page.locator('.dialog').getByRole('button',{name,exact:true}).click()
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('qs.v1.local')).state)
 async function pick(title,name,buffer){
   const c=page.waitForEvent('filechooser')
   await click(title)
   await (await c).setFiles({name,mimeType:'application/octet-stream',buffer})
 }
 async function enter(){
   await click('我的');await click('导入导出')
 }
 async function add(){await click('确认导入');await dialogOk('确认导入');await label('首页').waitFor()}
 await page.getByText('正在体验示例账本',{exact:false}).click()
 await label('从第一笔收支开始').waitFor()
 await enter()
 await pick('选择账单文件','微信明细.xlsx',sheet())
 await label('微信 · 可导入 2 笔').waitFor()
 await page.getByText(/已去重 1 笔.*疑似重复 0 笔.*跳过 3 笔/).waitFor()
 await add()
 let s=await state()
 assert.deepEqual(s.records.map(r=>[r.type,r.cents,r.time,r.source]),[['out',1350,'12:00','微信'],['in',706,'14:15','微信']])
 await enter();await pick('选择账单文件','微信明细.xlsx',sheet())
 await label('微信 · 可导入 0 笔').waitFor()
 await pick('选择账单文件','支付宝明细.csv',gbk)
 await label('支付宝 · 可导入 1 笔').waitFor()
 await add()
 s=await state()
 assert.equal(s.records.length,3)
 assert.equal(s.records[2].merchant,'江南早点')
 assert.equal(s.records[2].cents,625)
 assert.equal(s.records[2].time,'09:35')
 console.log('PASS WeChat XLSX, shared strings, inline text, Excel serial time, duplicates and invalid rows, GB18030 Alipay CSV')
 const input='test-results/sample-android.qsbackup'
 const android=existsSync(input)
 const bytes=await readFile(android?input:'test-results/sample.qsbackup')
 await click('我的');await click('数据备份')
 async function restore(data,password){
   await pick('从备份文件恢复','小样.qsbackup',data)
   await page.locator('.dialog input').fill(password)
   await dialogOk('确定')
 }
 const pass=android?'QingSuiDemo8':'test-pass-1234'
 await restore(bytes,'wrong test key')
 await label('密码不正确或文件已损坏').waitFor()
 assert.deepEqual(await state(),s)
 await label('密码不正确或文件已损坏').waitFor({state:'hidden'})
 const damaged=Buffer.from(bytes)
 damaged[damaged.length-7]^=1
 await restore(damaged,pass)
 await label('密码不正确或文件已损坏').waitFor()
 assert.deepEqual(await state(),s)
 await restore(bytes,pass);await dialogOk('恢复并替换')
 const restored=await state()
 assert.equal(restored.auto.enabled,false)
 assert.equal(restored.auto.watch,false)
 assert.equal(restored.auto.access,false)
 assert.equal(restored.auto.removeShot,false)
 assert.equal(restored.settings.reminder,false)
 if(android){
   assert.deepEqual(restored.records.map(r=>[r.type,r.cents]),[['out',1680],['out',2540],['in',520],['out',3650],['out',5730]])
   assert.ok(restored.inbox.some(r=>r.status==='duplicate'))
   assert.ok(restored.inbox.some(r=>r.status==='pending'))
 }
 if(android){
   await enter()
   const date=restored.records.find(r=>r.cents===1680).date
   const minute=restored.records.find(r=>r.cents===2540).time
   const text='交易时间,交易分类,交易对方,商品说明,收/支,金额(元),交易状态,交易订单号\n'+
     date+' 03:18:10,食品餐饮,时差测试,午餐,支出,16.80,支付成功,TEST202612250001\n'+
     date+' '+minute+':00,购物消费,小满商行,日用杂货,支出,25.40,支付成功,UNRELATEDTEST1111\n'+
     date+' '+minute+':30,食品餐饮,核对商户,同一分钟,支出,25.40,支付成功,\n'
   await pick('选择账单文件','混合交易.csv',Buffer.from(text))
   await label('支付宝 · 可导入 1 笔').waitFor()
   await page.getByText(/已去重 1 笔.*疑似重复 1 笔.*跳过 0 笔/).waitFor()
   await page.locator('.review-import input').check()
   await label('支付宝 · 可导入 2 笔').waitFor()
   await page.locator('.review-import input').uncheck()
   await add()
   const changed=await state()
   assert.equal(changed.records.length,6)
   assert.equal(changed.records.at(-1).merchant,'小满商行')
   assert.equal(JSON.stringify(changed).includes('UNRELATEDTEST1111'),false)
   console.log('PASS dedup across capture and payment export, differing times, distinct order IDs, review opt-in')
 }
 console.log('PASS '+(android?'Android → desktop ':'')+'backup, wrong password and damaged archive rejected, records and review queue preserved')
 assert.deepEqual(errors,[])
} catch(e){
 console.error((await page.locator('body').innerText()).slice(-500))
 await page.screenshot({path:'test-results/compat-failure.png'})
 throw e
}finally{await b.close()}
