import {browser} from './browser.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
const dest=path.resolve('交付')
const list=await fs.readFile(path.join(dest,'SHA256.txt'),'utf8')
for(const entry of list.trim().split(/\r?\n/)){
  const [expected,file]=entry.split('  ')
  assert.equal(createHash('sha256').update(await fs.readFile(path.join(dest,file))).digest('hex'),expected,file)
}
const b=await browser()
try{
 for(const width of [360,990]){
  const page=await b.newPage({viewport:{width,height:858},locale:'zh-CN'})
  const errors=[]
  let pictures=0
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',req=>{if(!/^(file|data|blob):/.test(req.url()))errors.push(req.url().slice(0,120))})
  for(const name of ['使用说明','验证记录']){
    await page.goto(pathToFileURL(path.join(dest,name+'.html')).href,{waitUntil:'load'})
    const reading=await page.evaluate(()=>({
       links:[...document.links].map(l=>l.href),unavailable:[...document.images].filter(i=>!i.complete||!i.naturalWidth).length,
       count:document.images.length,overflow:document.documentElement.scrollWidth-innerWidth
    }))
    assert.equal(reading.unavailable,0)
    assert.ok(reading.links.some(l=>path.basename(fileURLToPath(l))==='青穗记账-v1.1.13.apk'))
    assert.ok((await page.locator('header').innerText()).includes('1.1.13'))
    assert.equal(reading.count,name==='验证记录'?24:12)
    pictures+=reading.count
    assert.equal(reading.overflow,0)
    for(const link of reading.links){
      const local=fileURLToPath(link)
      assert.equal(path.dirname(local),dest)
      assert.ok((await fs.stat(local)).size>100)
    }
    if(width===990||name==='使用说明')await page.screenshot({path:'test-results/'+name+'-'+width+'.png'})
  }
  await page.getByText('体验示例账本',{exact:true}).click()
  await page.locator('.dock').waitFor({state:'visible'})
  await page.getByText('374.33',{exact:true}).first().waitFor()
  await page.getByText('我的',{exact:true}).first().click()
  await page.getByText('自动记账',{exact:true}).first().click()
  await page.getByText('启用自动记账',{exact:true}).first().waitFor()
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS delivery',width,'px,',pictures,'screenshots, all local links, zero external requests and working preview')
 }
}finally{await b.close()}
