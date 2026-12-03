import assert from 'node:assert/strict'
import {createServer} from 'vite'

const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:4200,strictPort:true},optimizeDeps:{noDiscovery:true,include:[]}})
await server.listen()
let browser
try {
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('https://*.supabase.co/**',route=>route.abort())
  await page.goto('http://127.0.0.1:4200/?test',{waitUntil:'domcontentloaded'})
  await page.locator('[data-cmd=quest-menu]').tap({timeout:45000})
  await page.locator('[data-cmd=normal-entry]').tap()
  await page.locator('[data-cmd=story-next]').tap()
  await page.locator('[data-story=earth-invasion]').tap()
  await page.locator('[data-guild-quest=earth_invasion_007]').tap()
  assert.match(await page.locator('#guild-info').innerText(),/街中の川/)
  assert.match(await page.locator('#guild-info').innerText(),/ウツマニア1体/)
  await page.getByRole('button',{name:'依頼文',exact:true}).tap()
  assert.deepEqual(await page.locator('#guild-brief p').allTextContents(),['なんか街が鬱気味との情報を耳にした。','行ってみるとやっぱり怪物がいた'])
  await page.locator('[data-cmd=start]').tap()
  await page.locator('[data-cmd=deploy]').tap()
  await page.locator('#hud').waitFor({state:'visible',timeout:90000})
  assert.equal(await page.locator('#boss-name').innerText(),'ウツマニア')
  assert.equal(await page.locator('#target-controls button').count(),1)
  await page.evaluate(()=>{
    const b=window.huntTest.battle
    if(b.questData.id!=='earth-utsumania'||b.field.data.id!=='FIELD_008')throw Error('unexpected quest or field')
    const doll=b.dolls[0]
    doll.hp=100;doll.end=b.elapsed+18;doll.shot=b.elapsed+2.5
    doll.model.root.position.set(1,0,0)
    b.start('thread')
    b.active.start=b.elapsed-b.active.wind+.02
  })
  await page.waitForFunction(()=>document.body.innerText.includes('ウツマニア攻撃力アップ'))
  assert.deepEqual(errors,[])
  console.log('Browser: quest briefing, river map, one boss, and visible thread buff verified.')
}finally{await browser?.close();await server.close()}
