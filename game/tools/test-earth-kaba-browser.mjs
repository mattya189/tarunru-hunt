import assert from 'node:assert/strict'
import {createServer} from 'vite'

const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:4199,strictPort:true},optimizeDeps:{noDiscovery:true,include:[]}})
await server.listen()
let browser
try {
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('https://*.supabase.co/**',route=>route.abort())
  await page.goto('http://127.0.0.1:4199/?test',{waitUntil:'domcontentloaded'})
  await page.locator('[data-cmd=quest-menu]').tap({timeout:45000})
  await page.locator('[data-cmd=normal-entry]').tap()
  await page.locator('[data-cmd=story-next]').tap()
  await page.locator('[data-story=earth-invasion]').tap()
  await page.locator('[data-guild-quest=earth_invasion_006]').tap()
  assert.match(await page.locator('#guild-info').innerText(),/街中の川/)
  assert.match(await page.locator('#guild-info').innerText(),/カバマジア6体/)
  await page.getByRole('button',{name:'依頼文',exact:true}).tap()
  assert.equal(await page.locator('#guild-brief p').innerText(),'街中の川で、肌色のかばが大量発生してるそうだ。これはカバすぎる、対応に行きます')
  await page.locator('[data-cmd=start]').tap()
  await page.locator('[data-cmd=deploy]').tap()
  await page.locator('#hud').waitFor({state:'visible',timeout:90000})
  for(let wave=1;wave<=3;wave++){
    await page.waitForFunction(count=>document.querySelectorAll('#target-controls button').length===count,wave)
    const visible=await page.evaluate(()=>window.huntTest.battle.sceneModels.filter(m=>m.root.visible).length)
    assert.equal(visible,wave)
    await page.evaluate(()=>{
      const b=window.huntTest.battle
      for(const m of [...b.reticleTargets])b.strikeWithMagic(p=>p.distanceToSquared(m.parts[0].center)*100,10000)
    })
  }
  assert.equal(await page.evaluate(()=>window.huntTest.battle.outcome),'victory')
  assert.deepEqual(errors,[])
  console.log('Browser: briefing, Dotonbori, HUD target slots 1→2→3, and six-target victory passed.')
}finally{await browser?.close();await server.close()}
