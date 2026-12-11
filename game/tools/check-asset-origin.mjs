// Read real files through a second HTTP origin. Simulate one transient WAV failure without an external service.
import assert from 'node:assert/strict'
import {createServer as createHttpServer} from 'node:http'
import {Readable} from 'node:stream'
import {createServer} from 'vite'
const cdnRequests=[]
let origin
const cdn=createHttpServer(async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*')
  if(!req.url.startsWith('/release-A/')){res.writeHead(404);res.end();return}
  const path=req.url.slice('/release-A'.length)
  cdnRequests.push(path)
  if(path==='/audio/sfx/hit-armor.wav'&&cdnRequests.filter(p=>p===path).length===1){
    res.writeHead(503);res.end();return
  }
  try{
    const response=await fetch(new URL(path,origin),{headers:req.headers.range?{range:req.headers.range}:{}})
    for(const name of ['content-type','content-length','content-range','accept-ranges']){
      const value=response.headers.get(name)
      if(value)res.setHeader(name,value)
    }
    res.writeHead(response.status)
    if(response.body)Readable.fromWeb(response.body).pipe(res)
    else res.end()
  }catch(error){console.error(req.url,error);res.destroy()}
})
await new Promise(resolve=>cdn.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+cdn.address().port+'/release-A/'
const server=await createServer({plugins:[{name:'cdn-test-page',configureServer(server){
  server.middlewares.use('/asset-test',(_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<title>Asset origin fixture</title>')})
}}],define:{'import.meta.env.VITE_ASSET_BASE_URL':JSON.stringify(base)},server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'})
let browser
try{
  await server.listen();origin=server.resolvedUrls.local[0]
  const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox']})
  const page=await browser.newPage(),errors=[]
  page.on('requestfailed',r=>console.error(r.url(),r.failure()))
  if(process.env.HUNT_DEBUG)page.on('console',m=>console.error(m.type(),m.text()))
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'asset-test')
  const result=await page.evaluate(async()=>{
    const {fetchAsset}=await import('/src/content/asset-url.ts')
    const {listSkinPages,readAppearance}=await import('/src/skins/catalog.ts')
    const {premiereUrl}=await import('/src/movies/premiere.ts')
    const {loadGameModel}=await import('/src/battle-assets.ts')
    const {acquireSkinTexture}=await import('/src/skins/texture.ts')
    const [list,skin,model,audio,texture,video]=await Promise.all([
      listSkinPages('hunter/greatsword'),readAppearance('hunter/greatsword','moss_knight'),
      loadGameModel('models/hunter/moss_knight_greatsword.glb'),
      fetchAsset('audio/sfx/hit-armor.wav').then(r=>r.arrayBuffer()),acquireSkinTexture('hunters/greatsword.webp'),
      fetch(premiereUrl('galdhand'),{headers:{Range:'bytes=0-31'}})
    ])
    const size=(await video.arrayBuffer()).byteLength
    texture.release()
    return {skins:list.count,skin:skin.legacy,rig:!!model.scene.getObjectByName('Helmet'),audioBytes:audio.byteLength,videoStatus:video.status,videoBytes:size}
  })
  assert.equal(result.skins,1);assert.equal(result.skin,'moss_knight');assert.equal(result.rig,true)
  assert.ok(result.audioBytes>44);assert.equal(result.videoStatus,206);assert.equal(result.videoBytes,32)
  assert.equal(cdnRequests.filter(p=>p.endsWith('hit-armor.wav')).length,2)
  assert.equal(cdnRequests.filter(p=>p.endsWith('.bin')).length,3)
  assert.deepEqual(errors,[])
  console.log(JSON.stringify(result))
}finally{await browser?.close();await server.close();cdn.closeAllConnections();await new Promise(resolve=>cdn.close(resolve))}
