import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {mkdir} from 'node:fs/promises'
const server=await createServer({plugins:[{name:'skin-original-comparison',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/hunter.ts'))return code.replace('skin.compactModel?HunterCostume.load',
    "skin.compactModel&&!location.search.includes('full-asset')?HunterCostume.load")
}}],server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'})
await server.listen()
let browser
try{
 const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
 browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 const results={}
 for(const full of [false,true]){
   const context=await browser.newContext({viewport:{width:760,height:350},isMobile:true,hasTouch:true})
   const page=await context.newPage()
   const errors=[],requests=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('request',r=>{if(r.url().includes('moss_knight'))requests.push(new URL(r.url()).pathname)})
   await page.addInitScript(()=>{
     localStorage.setItem('megane-hunt-event-clears',JSON.stringify(['cactus-revenge']))
     localStorage.setItem('shiosai-quality','minimum')
   })
   await page.goto(server.resolvedUrls.local[0]+'?test'+(full?'&full-asset':''))
   await page.locator('[data-cmd="skins"]').tap()
   const skin=page.locator('[data-skin="moss_knight"]'),standard=page.locator('[data-skin="default"]')
   assert.deepEqual(requests,[],'Opening wardrobe does not download an unworn skin.')
   const start=Date.now()
   await skin.tap()
   await page.waitForFunction(()=>document.querySelector('[data-skin="moss_knight"]')?.getAttribute('aria-pressed')==='true',null,{timeout:60000})
   const firstMs=Date.now()-start
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
   const before=await page.evaluate(()=>{
     const r=huntTest.renderer,h=huntTest.battle.hunter
     const storage=performance.getEntriesByType('resource').filter(r=>r.name.includes('moss_knight'))
     return {triangles:r.info.render.triangles,drawCalls:r.info.render.calls,bytes:storage.reduce((n,r)=>n+r.encodedBodySize,0),
      hasCostume:!!h.costume,textures:r.info.memory.textures,material:h.costume?.body.children[0].name}
   })
   assert.ok(before.hasCostume)
   assert.equal(await page.evaluate(()=>localStorage.getItem('megane-hunt-hunter-skin')),'moss_knight')
   if(process.env.SKIN_CAPTURE){
     await mkdir(process.env.SKIN_CAPTURE,{recursive:true})
     await page.screenshot({path:process.env.SKIN_CAPTURE+'/'+(full?'original':'light')+'.png'})
   }
   const counts=requests.length,warm=[]
   for(let i=0;i<4;i++){
     await standard.tap()
     await page.waitForFunction(()=>document.querySelector('[data-skin="default"]')?.getAttribute('aria-pressed')==='true')
     assert.equal(await page.evaluate(()=>localStorage.getItem('megane-hunt-hunter-skin')),null)
     const t=Date.now()
     await skin.tap()
     await page.waitForFunction(()=>document.querySelector('[data-skin="moss_knight"]')?.getAttribute('aria-pressed')==='true')
     warm.push(Date.now()-t)
   }
   assert.equal(requests.length,counts,'Switching back reuses the already loaded model.')
   assert.deepEqual(errors,[])
   results[full?'original':'light']={...before,firstMs,warm,requests}
   await context.close()
 }
 assert.equal(results.light.requests.length,1)
 assert.match(results.light.requests[0],/moss_knight_mobile\.glb$/)
 assert.equal(results.original.requests.length,4)
 assert.ok(results.light.bytes<results.original.bytes*.23)
 assert.ok(results.light.triangles<results.original.triangles*.66)
 console.log(JSON.stringify(results,null,2))
}finally{await browser?.close();await server.close()}
