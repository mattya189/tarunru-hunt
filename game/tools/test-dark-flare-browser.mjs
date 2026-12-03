import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:4204,strictPort:true},optimizeDeps:{noDiscovery:true,include:[]}})
await server.listen()
let browser
try{
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const failures=[]
  page.on('pageerror',e=>failures.push(e.message))
  await page.addInitScript(()=>localStorage.setItem('megane-hunt-guild-v1:earth-invasion',
    JSON.stringify({rank:1,cleared:['earth_invasion_001','earth_invasion_002','earth_invasion_003','earth_invasion_004','earth_invasion_008']})))
  await page.route('https://*.supabase.co/**',r=>r.abort())
  const tap=selector=>page.locator(selector).tap({timeout:90000})
  await page.goto('http://127.0.0.1:4204/?test',{waitUntil:'domcontentloaded'})
  for(const selector of ['[data-cmd=quest-menu]','[data-cmd=normal-entry]','[data-cmd=story-next]','[data-story=earth-invasion]','[data-guild-quest=earth_invasion_009]']){
    await tap(selector)
  }
  assert.match(await page.locator('#guild-info').innerText(),/街中の川/)
  await tap('[data-cmd=start]')
  await tap('[data-hunter=flare]')
  assert.equal(await page.locator('[data-skin=dark-flare]').getAttribute('aria-disabled'),'true')
  await tap('[data-hunter=greatsword]')
  await tap('[data-cmd=deploy]')
  await page.waitForFunction(()=>window.huntTest?.battle.questData.id==='earth-dark-flare',{},{timeout:90000})
  assert.equal(await page.evaluate(()=>window.huntTest.battle.arena.data.name),'街中の川')
  assert.equal(await page.locator('#boss-name').innerText(),'闇堕ちフレア')
  for(let phase=1;phase<=3;phase++){
    await page.evaluate(()=>{
      const b=window.huntTest.battle,m=b.monster
      b.strikeWithMagic(p=>p.distanceToSquared(m.parts[0].center)*100,20000)
    })
    await page.waitForFunction(()=>window.huntTest.battle.reticleTargets.length===3)
    assert.equal(await page.evaluate(()=>window.huntTest.battle.opponents[0].barrier),true)
    await page.evaluate(()=>{
      const b=window.huntTest.battle
      for(const m of [...b.reticleTargets.slice(1)])b.strikeWithMagic(p=>p.distanceToSquared(m.parts[0].center)*100,20000)
    })
    await page.waitForFunction(()=>!window.huntTest.battle.opponents[0].barrier)
  }
  await page.evaluate(()=>{
    const b=window.huntTest.battle,m=b.monster
    b.strikeWithMagic(p=>p.distanceToSquared(m.parts[0].center)*100,20000)
  })
  await page.getByText(/闇堕ちフレアのスキン獲得/).waitFor({timeout:90000})
  await tap('[data-cmd=guild]')
  await tap('[data-guild-quest=earth_invasion_009]')
  await tap('[data-cmd=start]')
  await tap('[data-hunter=flare]')
  const skin=page.locator('[data-skin=dark-flare]')
  assert.equal(await skin.getAttribute('aria-disabled'),'false')
  await skin.tap()
  assert.equal(await skin.getAttribute('aria-pressed'),'true')
  await tap('[data-cmd=deploy]')
  await page.waitForFunction(()=>window.huntTest?.battle.flare)
  assert.equal(await page.evaluate(()=>window.huntTest.battle.flareModel.skinMaterials.every(e=>e.dark===e.mesh.material)),true)
  assert.deepEqual(failures,[])
  console.log('Browser verified all waves, first-clear skin unlock, equipping, and dark materials in play.')
}finally{await browser?.close();await server.close()}
