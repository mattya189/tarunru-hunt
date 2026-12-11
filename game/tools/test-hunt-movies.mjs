import assert from 'node:assert/strict'
import { createServer } from 'vite'

const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:4228,strictPort:true},optimizeDeps:{noDiscovery:true,include:[]}})
await server.listen()
let browser
try {
  const {monsterGallery}=await server.ssrLoadModule('/src/movies/monster-gallery.ts')
  const {premieres,premiereForBoss}=await server.ssrLoadModule('/src/movies/premiere.ts')
  assert.equal(monsterGallery.length,19)
  assert.equal(new Set(monsterGallery.map(movie=>movie.id)).size,19)
  for(const entry of monsterGallery) {
    assert.equal(premiereForBoss(entry.monster.id),undefined,'existing automatic openings are separate')
    if(entry.profile) assert.ok(entry.profile.motion==='idle'||entry.monster.motions[entry.profile.motion],entry.id)
  }

  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  await page.addInitScript(()=>localStorage.setItem('shiosai-quality','low'))
  await page.route('https://*.supabase.co/**',route=>route.fulfill({json:[]}))
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const tap=selector=>page.locator(selector).tap({timeout:30000})
  const overlay=page.locator('#monster-intro[data-gallery]')
  const start=async()=>{
    await page.goto('http://127.0.0.1:4228/',{waitUntil:'domcontentloaded'})
    await tap('[data-cmd=movies]')
  }
  const open=async id=>{
    await tap(`[data-movie="${id}"]`)
    await overlay.waitFor({state:'visible'})
  }
  const close=async()=>{
    await tap('#gallery-intro-close')
    await overlay.waitFor({state:'hidden'})
  }
  const playing=()=>page.waitForFunction(()=>{
    const element=document.querySelector('#monster-intro[data-gallery]:not([hidden])')
    return element&&Number(element.style.getPropertyValue('--intro-dark'))<.85
  },null,{timeout:30000})

  await start()
  const introList=page.locator('.movie-list[aria-label="登場ムービー"]')
  assert.equal(await introList.locator('.movie-card').count(),28)
  assert.equal(await page.locator('[data-movie="reaper-safe"],[data-movie="mimic-safe"]').count(),0)
  assert.equal(await page.locator('[data-movie="intro-earth-dark-flare"],[data-movie="dark-flare-demo"]').count(),0)
  assert.equal(await page.locator('[data-movie="abunai-kikai"],[data-movie="ochita-megane"]').count(),2)

  for(const {id,title,hiddenUntilDarkFlare} of monsterGallery) {
    if(hiddenUntilDarkFlare)continue
    await open(id)
    assert.equal(await overlay.getAttribute('aria-label'),title)
    await playing()
    assert.equal(await page.locator('#monster-intro-name').isVisible(),false)
    await close()
    assert.equal(await page.locator('[data-movie="'+id+'"]').evaluate(el=>el===document.activeElement),true)
    console.log('3D opening',title)
  }
  await open('intro-monster001')
  await playing()
  await overlay.waitFor({state:'hidden',timeout:45000})
  assert.equal(await introList.isVisible(),true)

  // A failed model request must not trap the gallery or replace the game with a fatal error screen.
  await page.route('**/models/kabamagia/**',route=>route.abort())
  await open('intro-kabamagia')
  await page.waitForFunction(()=>document.querySelector('#gallery-intro-status').textContent.includes('読み込めなかった'))
  await close()
  await page.unroute('**/models/kabamagia/**')
  await open('intro-kabamagia')
  await playing()
  await close()

  for(const id of ['raven','abunai-kikai','ochita-megane']) {
    await tap(`[data-movie="${id}"]`)
    await page.waitForFunction(()=>document.querySelector('#premiere-video').currentTime>.12,null,{timeout:15000})
    await tap('#premiere-close')
  }
  assert.equal(premieres.length,13)

  await page.evaluate(()=>localStorage.setItem('megane-hunt-event-clears',JSON.stringify(['earth-dark-flare'])))
  await page.setViewportSize({width:390,height:844})
  await start()
  assert.equal(await introList.locator('.movie-card').count(),29)
  assert.equal(await page.locator('[data-movie="dark-flare-demo"]').count(),1)
  await open('intro-earth-dark-flare')
  await playing()
  await close()
  assert.deepEqual(errors,[])
  console.log('29 introductions, unlock gating, end, back, recovery and MP4 playback verified.')
} finally {
  await browser?.close()
  await server.close()
}
