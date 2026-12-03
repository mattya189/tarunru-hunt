import assert from 'node:assert/strict'
import { createServer } from 'vite'

const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:4228,strictPort:true},optimizeDeps:{noDiscovery:true,include:[]}})
await server.listen()
let browser
try{
  const {naganotama}=await server.ssrLoadModule('/src/naganotama/combat.ts')
  assert.equal(naganotama.poisonDamage,70)
  assert.equal(naganotama.tick,.5)
  assert.equal(naganotama.blastDamage,165)
  const {premieres,premiereForBoss}=await server.ssrLoadModule('/src/movies/premiere.ts')
  assert.equal(premieres.length,8)
  assert.equal(premieres.filter(movie=>/^(sniper|naganotama)-/.test(movie.id)).length,0)
  for(const id of ['wraith','earth-wraith','galdhand','earth-galdhand','dos-pou','earth-dos-pou','utsumania','earth-utsumania','tarunru-variant','earth-tarunru-variant'])assert.ok(premiereForBoss(id),id)
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server','--autoplay-policy=no-user-gesture-required']})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  await page.addInitScript(()=>localStorage.setItem('megane-hunt-guild-v1:earth-invasion',JSON.stringify({
    rank:1,cleared:['earth_invasion_001','earth_invasion_002','earth_invasion_003','earth_invasion_004'],
  })))
  await page.route('https://*.supabase.co/**',route=>route.fulfill({json:[]}))
  const errors=[],requests=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',request=>requests.push(request.url()))
  const tap=selector=>page.locator(selector).tap({timeout:90000})
  const cmd=id=>tap('[data-cmd='+id+']')
  const overlay=page.locator('#premiere')
  await page.goto('http://127.0.0.1:4228/?test',{waitUntil:'domcontentloaded'})
  await cmd('movies')
  assert.equal(await page.locator('[data-movie="dark-flare-demo"]').count(),0)
  for(const id of ['ochimegane','galdhand','dos-pou','utsumania','tarunru-variant']){
    await tap('[data-movie="'+id+'"]')
    await overlay.waitFor({state:'visible'})
    assert.equal(await overlay.locator('h2').count(),0)
    assert.ok((await page.locator('#premiere-video').getAttribute('src')).endsWith('/'+id+'.mp4'))
    await page.waitForFunction(()=>document.querySelector('#premiere-video').currentTime>.12,{},{timeout:15000})
    assert.equal(await page.locator('#premiere-video').evaluate(v=>v.muted),false)
    await tap('#premiere-close')
  }
  await cmd('title')
  await cmd('quest-menu')
  await cmd('normal-entry')
  await cmd('story-next')
  await tap('[data-story=earth-invasion]')
  await tap('[data-guild-quest=earth_invasion_008]')
  await cmd('start')
  await cmd('deploy')
  await overlay.waitFor({state:'visible',timeout:90000})
  assert.equal(await overlay.getAttribute('aria-label'),'ガルドハンド')
  assert.equal(await overlay.locator('h2').count(),0)
  await tap('#premiere-close')
  await page.waitForFunction(()=>window.huntTest?.battle.questData.id==='earth-galdhand' && window.huntTest.battle.elapsed>.1,{},{timeout:90000})
  for(const voice of ['charge','combo','defeat','intro','quick','slam','ultimate'])
    assert.ok(requests.some(url=>url.endsWith('/galdhand-voice-'+voice+'.mp3')),voice)
  assert.deepEqual(errors,[])
  console.log('Poison 70 per 0.5 seconds, unchanged blast, all introduction bindings, inline sound-enabled playback and battle voice preloading verified.')
}finally{await browser?.close();await server.close()}
