import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{port:0,host:'127.0.0.1',hmr:false,watch:null},logLevel:'error'})
await server.listen()
let browser
try{
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox']})
  const page=await browser.newPage(),url=server.resolvedUrls.local[0]
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<title>Skin inventory test</title>'}))
  await page.goto(url)
  const result=await page.evaluate(async()=>{
    const {inventoryFor}=await import('/src/skins/inventory.ts')
    const owner='hunter/greatsword',results=[]
    await inventoryFor(owner)
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('megane-hunt-skin-inventory');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
    let stored=0
    for(const count of [100,500,1000,5000,10000,50000,100000]){
      // Generate a fully owned fixture in batches using the production store and index.
      while(stored<count){
        await new Promise((resolve,reject)=>{
          const tx=db.transaction('items','readwrite'),store=tx.objectStore('items')
          const end=Math.min(stored+512,count)
          while(stored<end){
            const i=stored++
            store.put({owner,id:'fixture-skin-'+i,owned:true,favorite:i%7===0,acquired:1800000000000+i})
          }
          tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
        })
      }
      const start=performance.now(),records=await inventoryFor(owner),readMs=performance.now()-start
      const serializedBytes=new Blob([JSON.stringify([...records.values()])]).size
      const usage=(await navigator.storage.estimate()).usageDetails?.indexedDB
      results.push({count,loaded:records.size,readMs,serializedBytes,indexedDBEstimateBytes:usage})
    }
    db.close();return results
  })
  for(const row of result)assert.equal(row.loaded,row.count)
  console.log(JSON.stringify(result))
}finally{await browser?.close();await server.close()}
