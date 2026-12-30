const {readFileSync}=require('node:fs')
const {buildSync}=require('esbuild')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const core=require('../core/ledger.js')
const js=buildSync({entryPoints:['ui/src/domain.ts'],bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text
const mod={exports:{}}
vm.runInNewContext(js,{module:mod,LedgerCore:core,require})
const db=JSON.parse(readFileSync('test-results/ocr-115-simulated.json','utf8'))
const recovered=mod.exports.validate(JSON.parse(JSON.stringify(db)))
assert.equal(recovered.records.length,db.records.length)
for(const n of [1782,1870,3650]){
 const r=recovered.records.find(i=>i.cents===n)
 assert(r)
 const i=recovered.inbox.find(c=>c.id===r.autoId)
 assert.equal(i.record,r.id)
 assert.equal(i.cents,n)
 assert.equal(i.merchant,r.merchant)
 assert.equal(i.status,'booked')
}
console.log('PASS backup validation and linked receipt retention after round trip',recovered.records.length)
