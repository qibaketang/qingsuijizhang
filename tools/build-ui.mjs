import {build} from 'esbuild'
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises'
import path from 'node:path'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
process.chdir(root)
const out='app/src/main/assets'
await mkdir(out,{recursive:true})
await mkdir('ui/assets',{recursive:true})
let notices='青穗记账 · 组件许可\n\n'
for(const name of ['react','react-dom','scheduler','lucide-react','lunar-typescript','fflate']){
  const folder=path.join('node_modules',name)
  const info=JSON.parse(await readFile(path.join(folder,'package.json'),'utf8'))
  notices+=name+' '+info.version+'\n'
  for(const f of ['LICENSE','LICENSE.txt','LICENSE.md','LICENSE.md.txt']){
    try{notices+=await readFile(path.join(folder,f),'utf8');break}catch{}
  }
  notices+='\n\n'
}
notices+='Mozilla Rhino 1.7.15.1 · MPL 2.0\nhttps://github.com/mozilla/rhino/tree/Rhino1_7_15_1_Release\nhttps://www.mozilla.org/MPL/2.0/\n\nAndroidX · Apache License 2.0\nhttps://www.apache.org/licenses/LICENSE-2.0\n\nGoogle ML Kit 中文文字识别\nhttps://developers.google.com/ml-kit/terms\n'
await writeFile('ui/assets/licenses.txt',notices)
const result=await build({
  entryPoints:['ui/src/index.tsx','ui/src/receiptWindow.tsx'],loader:{'.txt':'text'},minify:true,charset:'utf8',bundle:true,treeShaking:true,
  format:'iife',target:['chrome86','safari15'],outdir:out,write:false,legalComments:'none',
  define:{'process.env.NODE_ENV':'"production"'}
})
const output=name=>result.outputFiles.find(x=>path.basename(x.path)===name).text
const js=output('index.js')
const css=output('index.css')
const receipt=output('receiptWindow.js')
const core=await readFile('core/ledger.js','utf8')
const engine=createRequire(import.meta.url)('../core/ledger.js')
await writeFile(out+'/sources.json',JSON.stringify(engine.apps))
await mkdir('app/src/debug/assets',{recursive:true})
await mkdir('app/src/test/resources',{recursive:true})
await writeFile('app/src/debug/assets/sources.json',JSON.stringify([...engine.apps,['ali','Fixture','cn.qingsui.ledger.test','only for emulator checks'],['wx','WechatFixture','cn.qingsui.ledger.wxtest','only for emulator checks']]))
const fixture=engine.initial()
fixture.categories.forEach((c,i)=>{c.id='cat'+i})
fixture.lineage='test'
fixture.auto.enabled=true
fixture.auto.access=true
await writeFile('app/src/test/resources/test-ledger.json',JSON.stringify(fixture))
const begin='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#f6f6f6"><title>青穗记账</title>'
const body='</head><body><div id="root"></div>'
const end='</body></html>'
const csp='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; img-src data: blob:; style-src \'self\' \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">'
const html=begin+csp+'<link rel="stylesheet" href="app.css">'+body+'<script src="ledger.js"></script><script src="app.js"></script>'+end
await Promise.all([writeFile(out+'/index.html',html),writeFile(out+'/app.js',js),writeFile(out+'/app.css',css),copyFile('core/ledger.js',out+'/ledger.js')])
await writeFile(out+'/receipt.html',html.replace('src="app.js"','src="receipt.js"'))
await writeFile(out+'/receipt.js',receipt)
const inline=x=>x.replace(/<\/script/gi,'<\\/script')
await mkdir('dist',{recursive:true})
await writeFile('dist/青穗记账-电脑体验版.html',begin+'<style>'+css+'</style>'+body+'<script>'+inline(core)+'</script><script>'+inline(js)+'</script>'+end)
console.log('Built offline Android UI and desktop preview.',Buffer.byteLength(js),'bytes JS, receipt window',Buffer.byteLength(receipt),'bytes JS')
