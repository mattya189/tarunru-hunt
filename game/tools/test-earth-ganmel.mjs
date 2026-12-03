import assert from 'node:assert/strict'
import { createServer } from 'vite'

const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({
  server:{host:'127.0.0.1',port:4196,strictPort:true},
  optimizeDeps:{noDiscovery:true,include:[]},
})
await server.listen()
let browser
try {
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:[
    '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server',
  ]})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('https://*.supabase.co/**',route=>route.abort())
  await page.route('**/src/main.ts',async route=>{
    const response=await route.fetch()
    // Only reduce rendering costs for the software-rendered test browser.
    const body=(await response.text()).replace('renderer.shadowMap.enabled = true','renderer.shadowMap.enabled = false')
    await route.fulfill({response,body})
  })
  await page.goto('http://127.0.0.1:4196/?test',{waitUntil:'domcontentloaded'})
  await page.locator('[data-cmd=quest-menu]').tap({timeout:45000})
  await page.locator('[data-cmd=normal-entry]').tap()
  await page.locator('[data-cmd=story-next]').tap()
  await page.locator('[data-story=earth-invasion]').tap()
  const quest=page.locator('[data-guild-quest=earth_invasion_004]')
  assert.match(await quest.innerText(),/憎いハンマー達/)
  await quest.tap()
  const detail=await page.locator('#guild-info').innerText()
  assert.match(detail,/大都会の真ん中/)
  assert.match(detail,/ガンベル3体を討伐/)
  await page.getByRole('button',{name:'依頼文',exact:true}).tap()
  assert.deepEqual(await page.locator('#guild-brief p').allTextContents(),[
    'ハンマーの怪物が沢山暴れているとの情報を耳にした',
    '鈍器は危ない。怖いよ。けど、頑張る',
  ])
  await page.locator('[data-cmd=start]').tap()
  await page.locator('[data-cmd=deploy]').tap()
  await page.locator('#hud').waitFor({state:'visible',timeout:90000})
  for(const id of ['boss-name','second-boss-name','third-boss-name']) {
    assert.equal(await page.locator('#'+id).innerText(),'ガンベル')
  }
  assert.equal(await page.locator('#target-controls button').count(),3)
  const result=await page.evaluate(async()=>{
    const {ganmel}=await import('/src/ganmel/config.ts')
    const b=window.huntTest.battle
    const [first,second,third]=b.sceneModels
    const check=(ok,reason)=>{if(!ok)throw Error(reason)}
    check(b.questData.id==='earth-ganmel-trio' && b.field.data.id==='FIELD_007' && b.field.data.name==='大都会の真ん中','quest uses the city arena')
    check(b.sceneModels.length===3 && b.sceneModels.every(model=>model.data===ganmel),'all three use the unchanged single-monster config')
    check(b.reticleTargets.length===3 && b.sceneModels.every((model,i)=>b.sceneModels.every((other,j)=>
      i===j||model.root.position.distanceTo(other.root.position)>2)),'three distinct live spawns')
    check([b.primaryBossHealth,b.secondaryBossHealth,b.tertiaryBossHealth].every(bar=>bar.hp===1200&&bar.max===1200),'independent full HP')
    const quiet={updateGestures(){},cancelGestures(){},clearCombatBuffer(){},take:()=>false,has:()=>false,held:()=>false,
      movement:v=>{v.x=v.y=0},takeChargeRelease:()=>false,takeChargeCancel:()=>false}
    for(let i=0;i<120;i++) b.update(1/60,quiet,0)
    check(b.opponents.every(foe=>foe.history.length>0),'each monster runs the original attack AI')
    const hit=(model,damage)=>b.strikeWithMagic(part=>part.distanceToSquared(model.parts[0].center)*25,damage)
    hit(second,100)
    check(b.primaryBossHealth.hp===1200 && b.secondaryBossHealth.hp<1200 && b.tertiaryBossHealth.hp===1200,'damage is tracked per target')
    hit(second,5000)
    check(!b.outcome && b.reticleTargets.length===2 && !b.reticleTargets.includes(second),'one kill keeps hunt active')
    hit(first,5000)
    check(!b.outcome && b.reticleTargets.length===1 && b.reticleTargets[0]===third,'two kills keep hunt active')
    hit(third,5000)
    check(b.outcome==='victory' && b.reticleTargets.length===0,'all three needed for victory')
    return b.callout
  })
  assert.equal(result,'3体討伐完了')
  assert.deepEqual(errors,[])
  console.log('憎いハンマー達: briefing, city, 3 original Ganmel AI and HP bars, independent hits, and 3-target victory verified.')
} finally {
  await browser?.close()
  await server.close()
}
