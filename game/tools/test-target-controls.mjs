import assert from 'node:assert/strict'

const {chromium,devices}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const url=(process.env.HUNT_URL??'http://127.0.0.1:5173')+'/?test'
const errors=[]
try {
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width:744,height:390}})
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('https://*.supabase.co/**',route=>route.fulfill({headers:{'access-control-allow-origin':'*'},
    json:route.request().url().endsWith('hunt_begin_run')?'lock-test':[]}))
  await page.addInitScript(()=>{
    localStorage.setItem('megane-hunt-veteran-revotenshi-v1','{"result":"victory"}')
    localStorage.setItem('megane-hunt-guild-v1','{"rank":3,"cleared":[]}')
  })
  const cmd=async name=>page.locator(`[data-cmd="${name}"]`).click()
  const buttons=page.locator('#target-controls button')
  async function begin() {
    await cmd('start')
    await cmd('deploy')
    await buttons.first().waitFor({timeout:45000})
  }
  async function rects() {
    return buttons.evaluateAll(nodes=>nodes.map(node=>{
      const {x,y,width,height}=node.getBoundingClientRect()
      return {x,y,width,height}
    }))
  }
  async function checkRow(count) {
    const boxes=await rects()
    assert.equal(boxes.length,count)
    for(let i=0;i<boxes.length;i++) {
      assert.ok(boxes[i].x>=0 && boxes[i].x+boxes[i].width<=744.1)
      assert.equal(boxes[i].y,boxes[0].y)
      if(i) assert.ok(boxes[i].x>boxes[i-1].x+boxes[i-1].width)
    }
    return boxes
  }

  await page.goto(url)
  await cmd('control-menu')
  await cmd('layout')
  await buttons.nth(2).waitFor()
  const preview=await checkRow(3)
  assert.equal(await buttons.nth(0).getAttribute('aria-pressed'),'true')
  assert.equal(await buttons.nth(2).isVisible(),true)
  await page.locator('#control-item').selectOption('lock')
  await page.locator('#control-size').evaluate(slider=>{
    slider.value='130'; slider.dispatchEvent(new Event('input'))
  })
  assert.ok((await checkRow(3))[0].width>preview[0].width)

  await page.goto(url)
  await cmd('quest-menu')
  await cmd('normal-entry')
  await page.locator('[data-story=emperor-rule]').click()
  await page.locator('[data-boss="kouper-raven-duo"]').click()
  await begin()
  const duo=await checkRow(2)
  await buttons.nth(1).tap()
  await page.waitForFunction(()=>huntTest.battle.selectedLockTarget?.data.id==='terracular-raven')
  await page.evaluate(()=>{
    const b=huntTest.battle, target=b.opponents[1]
    b.hit(target,target.monster.parts[0],10000,false)
  })
  await page.waitForFunction(()=>huntTest.battle.selectedLockTarget?.data.id==='kouper-toiper')
  assert.equal(await buttons.nth(1).isDisabled(),true)
  assert.deepEqual(await rects(),duo)

  await page.goto(url)
  await cmd('quest-menu')
  await cmd('onslaught')
  await page.locator('[data-onslaught-quest="revotenshi-veteran"]').click()
  await begin()
  const lockedSlots=await checkRow(3)
  assert.equal(await buttons.nth(1).isVisible(),false)
  assert.equal(await buttons.nth(2).isVisible(),false)
  await page.evaluate(()=>{
    const b=huntTest.battle
    b.spawnClones()
    b.summoned=true
  })
  await buttons.nth(2).waitFor()
  assert.deepEqual(await rects(),lockedSlots)
  assert.deepEqual(await buttons.evaluateAll(items=>items.map(i=>i.dataset.targetNumber)),[undefined,'1','2'])
  await buttons.nth(1).tap()
  await page.waitForFunction(()=>huntTest.battle.selectedLockTarget===huntTest.battle.clones[0].model)
  await page.evaluate(()=>{
    const b=huntTest.battle, [target,other]=b.clones
    b.m.set(0,0,0); b.p.set(.02,0,.01); other.model.root.position.set(10,0,0)
    const p=target.model.parts[0].center.clone()
    b.strikeSecondary(1000,c=>c.distanceToSquared(p),false,undefined,undefined,{target:target.model,onDamage(){}})
  })
  await page.waitForFunction(()=>huntTest.battle.selectedLockTarget===huntTest.battle.monster)
  assert.equal(await buttons.nth(1).isDisabled(),true)
  assert.equal(await buttons.nth(2).isDisabled(),false)
  assert.deepEqual(await rects(),lockedSlots)

  await page.goto(url)
  await cmd('quest-menu')
  await cmd('event')
  await page.locator('[data-event-quest="dos-pou"]').click()
  await begin()
  await checkRow(1)
  assert.deepEqual(await buttons.evaluateAll(items=>items.map(i=>i.getAttribute('aria-label'))),['ドスπ・na・ポウの照準'])
  assert.deepEqual(errors,[])
  console.log('Target controls keep horizontal slots and stable positions across duo, clones, and non-targetable escorts.')
} finally { await browser.close() }
