import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{port:0,host:'127.0.0.1',watch:null,hmr:false},logLevel:'error'})
await server.listen()
let browser
try{
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:844,height:390}})
  const origin=server.resolvedUrls.local[0]
  await page.route('https://**/*',r=>r.abort())
  await page.addInitScript(()=>{
    if(!location.protocol.startsWith('http')||localStorage.getItem('qa-seeded'))return
    localStorage.setItem('qa-seeded','1')
    localStorage.setItem('megane-hunt-event-clears','["cactus-revenge","earth-dark-flare"]')
    localStorage.setItem('megane-hunt-hunter-skin','moss_knight')
    localStorage.setItem('megane-hunt-hunter-skin:flare','dark-flare')
    localStorage.setItem('shiosai-clear-time:monster001','65000')
  })
  await page.goto(origin+'?test')
  await page.waitForFunction(()=>window.huntTestStart)
  const result=await page.evaluate(async()=>{
    const save=await import('/src/hunter-skins.ts'),inv=await import('/src/skins/inventory.ts')
    const owner='hunter/greatsword',id='qa-unavailable'
    await Promise.all([inv.grantSkin(owner,id,12345),inv.favoriteSkin(owner,id,true)])
    await inv.grantSkin(owner,id,56789)
    const flags=(await inv.inventoryFor(owner)).get(id)
    const initial=[save.savedSkin()?.id,save.savedSkin('flare')?.id]
    save.equipId('greatsword',id)
    await window.huntTestStart('greatsword')
    const {battle,renderer,camera,scene}=window.huntTest
    if(document.body.dataset.screen!=='battle')throw Error('Fallback did not reach battle')
    const stored=save.equippedId('greatsword')
    const {SkinAppearance}=await import('/src/skins/appearance.ts')
    const actor=battle.hunter
    let mesh
    actor.root.traverse(node=>{if(!mesh&&node.isMesh&&node.material.isMeshStandardMaterial)mesh=node})
    const holder=actor.root.clone(false),one=mesh.clone(false),two=mesh.clone(false),shared=mesh.material.clone()
    shared.color.setHex(0x123456);one.material=shared;two.material=shared;holder.add(one)
    const spec={layers:[{slot:'palette',color:'#abcdef'}]}
    const skin=await SkinAppearance.attach(spec,()=>holder)
    const isolated=one.material!==shared&&one.material.color.getHex()===0xabcdef&&two.material.color.getHex()===0x123456
    skin.dispose()
    const restored=one.material===shared;shared.dispose()
    const gpu=[]
    const moss=save.hunterSkins.find(s=>s.id==='moss_knight')
    for(let i=0;i<10;i++){
      await actor.equipSkin(moss);renderer.render(scene,camera.camera)
      await actor.equipSkin();renderer.render(scene,camera.camera)
      gpu.push({...renderer.info.memory})
    }
    return {initial,flags,stored,isolated,restored,gpu,score:localStorage.getItem('shiosai-clear-time:monster001')}
  })
  assert.deepEqual(result.initial,['moss_knight','dark-flare'])
  assert.equal(result.flags.owned,true);assert.equal(result.flags.favorite,true);assert.equal(result.flags.acquired,12345)
  assert.equal(result.stored,'qa-unavailable');assert.equal(result.score,'65000');assert.ok(result.isolated&&result.restored)
  const late=result.gpu.slice(2)
  for(const item of late)assert.deepEqual(item,late[0],'GPU resource growth during repeated equipping')
  await page.reload()
  const persistent=await page.evaluate(async()=>{
    const inv=await import('/src/skins/inventory.ts')
    return (await inv.inventoryFor('hunter/greatsword')).get('qa-unavailable')
  })
  assert.deepEqual(persistent,result.flags)
  console.log(JSON.stringify(result))
}finally{await browser?.close();await server.close()}
