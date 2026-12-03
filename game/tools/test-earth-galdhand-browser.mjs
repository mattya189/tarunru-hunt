import assert from 'node:assert/strict'
import {createServer} from 'vite'

const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:4201,strictPort:true},optimizeDeps:{noDiscovery:true,include:[]}})
await server.listen()
let browser
try {
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('https://*.supabase.co/**',route=>route.abort())
  const guild=async()=>{
    await page.goto('http://127.0.0.1:4201/?test',{waitUntil:'domcontentloaded'})
    await page.locator('[data-cmd=quest-menu]').tap({timeout:45000})
    await page.locator('[data-cmd=normal-entry]').tap()
    await page.locator('[data-cmd=story-next]').tap()
    await page.locator('[data-story=earth-invasion]').tap()
  }
  const key='megane-hunt-guild-v1:earth-invasion'
  const save=n=>page.evaluate(({key,n})=>localStorage.setItem(key,JSON.stringify({rank:1,cleared:Array.from({length:n},(_,i)=>'earth_invasion_00'+(i+1))})),{key,n})
  const emergency=page.locator('[data-guild-quest=earth_invasion_008]')
  await guild()
  assert.equal(await emergency.count(),0)
  assert.match(await page.locator('.guild-progress').innerText(),/どれか4件で緊急解放/)
  await save(3);await guild()
  assert.equal(await emergency.count(),0)
  assert.match(await page.locator('.guild-progress').innerText(),/キー 3\/4/)
  await save(4);await guild()
  assert.match(await emergency.innerText(),/魔の手が迫る/)
  assert.match(await page.locator('.guild-progress').innerText(),/緊急クエスト解放/)
  await emergency.tap()
  assert.match(await page.locator('#guild-info').innerText(),/街中の川/)
  await page.getByRole('button',{name:'依頼文',exact:true}).tap()
  assert.deepEqual(await page.locator('#guild-brief p').allTextContents(),[
    'いつもより強大な反応を検知した','このままだととても恐ろしいことが起きそうから倒しに行きます'
  ])
  await page.locator('[data-cmd=start]').tap()
  await page.locator('[data-cmd=deploy]').tap()
  await page.locator('#hud').waitFor({state:'visible',timeout:90000})
  assert.equal(await page.locator('#boss-name').innerText(),'ガルドハンド')
  assert.equal(await page.locator('#target-controls button').count(),1)
  const ready=await page.evaluate(()=>{
    const b=window.huntTest.battle
    return b.questData.id==='earth-galdhand'&&b.constructor.name==='GaldhandBattle'&&!!b.monster.hand
  })
  assert.ok(ready)
  assert.deepEqual(errors,[])
  console.log('Browser: locked at 3, unlocked at 4, briefing, original boss rig, and city river verified.')
}finally{await browser?.close();await server.close()}
