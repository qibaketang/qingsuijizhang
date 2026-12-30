import {chromium} from 'playwright-core'
import {existsSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
export async function browser(){
  const exe=[process.env.EDGE_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/chromium'].find(p=>p&&existsSync(p))
  return chromium.launch({headless:true,executablePath:exe,args:['--disable-background-networking','--disable-sync','--no-first-run','--disable-features=msEdgeShoppingAssistant,msEdgeSidebarV2']})
}
export const preview=pathToFileURL(resolve('dist/青穗记账-电脑体验版.html')).href
export async function view(b,width=390,height=844) {
  mkdirSync('test-results',{recursive:true})
  const context=await b.newContext({viewport:{width,height},locale:'zh-CN',timezoneId:'Asia/Shanghai',hasTouch:true,isMobile:true})
  const page=await context.newPage()
  const errors=[]
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.setDefaultTimeout(5000)
  await page.goto(preview)
  await page.locator('.dock').waitFor({state:'attached'})
  return {context,page,errors}
}
