// Run from game/: HUNT_PLAYWRIGHT=... HUNT_CHROMIUM=... node tools/test-first-quest-controls.mjs
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
await server.listen()
const origin=server.resolvedUrls.local[0]
const seenKey='megane-hunt:first-quest-controls:v1'
let browser
try {
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const open=async touch=>{
    const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1280,height:720},hasTouch:touch,isMobile:touch})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('https://*.supabase.co/**',route=>route.abort())
    await page.addInitScript(()=>localStorage.setItem('shiosai-quality','minimum'))
    const cmd=(name)=>page.locator(`#panel [data-cmd="${name}"]`)
    const press=target=>touch?target.tap():target.click()
    const screen=(name)=>page.waitForFunction(value=>document.body.dataset.screen===value,name,{timeout:45000})
    const title=async()=>{ await page.goto(origin+(touch?'?test&first-quest-controls':'')); await screen('title') }
    const quest=async()=>{
      await press(cmd('quest-menu'));await press(cmd('normal-entry'))
      await press(page.locator('[data-story="emperor-rule"]'))
      await press(page.locator('[data-guild-quest="shore-emergency"]'))
      await press(cmd('start'))
      await screen('hunters')
    }
    const device=name=>page.locator(`[data-device="${name}"]`)
    const assertDevice=async name=>{
      const other=name==='mobile'?'pc':'mobile'
      assert.equal(await device(name).getAttribute('aria-pressed'),'true')
      assert.equal(await device(other).getAttribute('aria-pressed'),'false')
      const image=page.locator('#first-controls-'+name)
      assert.ok(await image.isVisible())
      assert.equal(await page.locator('#first-controls-'+other).isVisible(),false)
      await image.evaluate(img=>img.decode())
      assert.equal(await image.evaluate(img=>img.naturalWidth),1200)
    }
    return {page,errors,cmd,press,screen,title,quest,device,assertDevice}
  }
  const mobile=await open(true)
  const {page,cmd,press,screen,title,quest,device,assertDevice}=mobile
  await title();await quest()
  const before=await page.evaluate(()=>({elapsed:huntTest.battle.elapsed,id:huntTest.battle.questData.id}))
  await press(cmd('deploy'));await screen('basic-controls')
  assert.equal(await page.locator(':focus').getAttribute('id'),'first-controls-title')
  await assertDevice('mobile')
  await press(device('pc'));await assertDevice('pc')
  const sizes=[[568,260],[667,300],[844,390],[932,430],[1280,720]]
  for(const [width,height] of sizes) {
    await page.setViewportSize({width,height})
    const layout=await page.evaluate(()=>{
      const p=document.querySelector('#panel'), i=p.querySelector('img:not([hidden])')
      const boxes=[p.querySelector('header'),i,p.querySelector('footer')].map(n=>n.getBoundingClientRect())
      return p.scrollHeight<=p.clientHeight+1 && p.scrollWidth<=p.clientWidth+1 &&
        boxes.every(b=>b.top>=0 && b.left>=0 && b.bottom<=innerHeight && b.right<=innerWidth && b.height>0) &&
        boxes[0].bottom<=boxes[1].top && boxes[1].bottom<=boxes[2].top
    })
    assert.ok(layout,`Guide must fit without scrolling at ${width}×${height}`)
  }
  await page.setViewportSize({width:844,height:390})
  if(process.env.HUNT_GUIDE_SCREENSHOTS) await page.screenshot({path:process.env.HUNT_GUIDE_SCREENSHOTS+'/pc.png'})
  await press(device('mobile'));await assertDevice('mobile')
  if(process.env.HUNT_GUIDE_SCREENSHOTS) await page.screenshot({path:process.env.HUNT_GUIDE_SCREENSHOTS+'/mobile.png'})
  assert.deepEqual(await page.evaluate(()=>({elapsed:huntTest.battle.elapsed,id:huntTest.battle.questData.id})),before)
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),seenKey),null)
  await press(cmd('basic-controls-back'));await screen('hunters')
  assert.equal(await cmd('deploy').evaluate(el=>el===document.activeElement),true)
  await press(cmd('deploy'));await screen('basic-controls')
  await page.setViewportSize({width:390,height:844})
  await page.locator('#rotate-device').waitFor({state:'visible'})
  await page.setViewportSize({width:844,height:390})
  await assertDevice('mobile')
  await press(cmd('basic-controls-deploy'));await screen('battle')
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),seenKey),'1')
  await page.locator('#pause').tap();await screen('paused')
  const pausedTime=await page.evaluate(()=>huntTest.battle.elapsed)
  await press(cmd('basic-controls'));await screen('basic-controls')
  assert.equal(await cmd('basic-controls-deploy').count(),0)
  await press(device('pc'));await assertDevice('pc')
  await page.keyboard.press('Escape');await screen('paused')
  assert.equal(await page.evaluate(()=>huntTest.battle.elapsed),pausedTime)
  await press(cmd('retry'));await screen('battle')
  await title();await quest();await press(cmd('deploy'));await screen('battle')
  assert.deepEqual(mobile.errors,[])
  await page.close()

  const desktop=await open(false)
  await desktop.title();await desktop.quest()
  await desktop.press(desktop.cmd('deploy'));await desktop.screen('basic-controls')
  await desktop.assertDevice('pc')
  await desktop.press(desktop.device('mobile'));await desktop.assertDevice('mobile')
  await desktop.page.keyboard.press('Escape');await desktop.screen('hunters')
  assert.equal(await desktop.page.evaluate(key=>localStorage.getItem(key),seenKey),null)
  // Existing players with cleared quests can depart without repeating onboarding.
  await desktop.page.evaluate(()=>localStorage.setItem('megane-hunt-guild-v1',JSON.stringify({rank:1,cleared:['shore-emergency']})))
  await desktop.press(desktop.cmd('deploy'));await desktop.screen('battle')
  assert.deepEqual(desktop.errors,[])
  console.log('PASS first departure, device images, no scrolling, rotation, cancel, pause, retry, reload and returning players')
} finally {
  await browser?.close()
  await server.close()
}
