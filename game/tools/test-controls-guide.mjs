import assert from 'node:assert/strict'

const playwright=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const {chromium}=playwright.default??playwright
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  const origin=process.env.HUNT_URL??'http://127.0.0.1:5199'
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort())
  await page.goto(origin+'/?test')
  const button=cmd=>page.locator(`#panel [data-cmd="${cmd}"]`)
  const tap=selector=>page.locator(selector).first().tap()
  const screen=state=>page.waitForFunction(state=>document.body.dataset.screen===state,state)
  await screen('title')
  await page.evaluate(()=>huntTest.renderer.render=()=>{})
  await button('help').tap()
  const next=page.getByRole('button',{name:'次のページ'})
  const previous=page.getByRole('button',{name:'前のページ'})
  const sizeChecks=[[568,260],[667,300],[844,390],[1280,720]]
  const ids=await page.locator('[data-guide-category]').evaluateAll(nodes=>nodes.map(node=>node.dataset.guideCategory))
  assert.equal(ids.length,9)
  for(const [width,height] of sizeChecks){
    await page.setViewportSize({width,height})
    assert.equal(await page.locator('[data-guide-category]:visible').count(),9)
    for(const id of ids){
      await tap(`[data-guide-category="${id}"]`)
      assert.equal(await previous.isDisabled(),true)
      const all=await page.locator('.guide-row').count()
      const visited=new Set()
      for(let round=0;round<all;round++){
        const layout=await page.evaluate(()=>{
          const list=document.querySelector('.guide-rows')
          const panel=document.querySelector('#panel')
          const body=document.querySelector('.guide-body')
          const footer=document.querySelector('.guide-footer')
          return {
            fit: panel.scrollHeight<=panel.clientHeight+1 && footer.getBoundingClientRect().bottom<=panel.getBoundingClientRect().bottom+1,
            clipped:[...list.children].filter(el=>!el.hidden && el.getBoundingClientRect().bottom>body.getBoundingClientRect().bottom+1).length,
            visible:[...list.children].filter(el=>!el.hidden).map(el=>el.querySelector('dt').textContent)
          }
        })
        assert.equal(layout.fit,true,`${id} footer clipped at ${width}×${height}`)
        assert.equal(layout.clipped,0,`${id} rows clipped at ${width}×${height}`)
        assert.ok(layout.visible.length)
        for(const row of layout.visible){
          assert.ok(!visited.has(row),`Repeated row ${row}`)
          visited.add(row)
        }
        if(await next.isDisabled()) break
        await next.tap()
      }
      assert.equal(visited.size,all,`Missing rows for ${id} at ${width}×${height}`)
      await previous.tap()
      await tap('.guide-index')
    }
    console.log(`${width}×${height} all guide pages fit`)
  }
  await page.setViewportSize({width:844,height:390})
  await tap('.guide-preview')
  await page.locator('dialog[open]').waitFor()
  const thumb=await page.locator('.guide-preview img').boundingBox()
  const full=await page.locator('dialog img').boundingBox()
  assert.ok(full && thumb && full.width>thumb.width*3)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog[open]').count(),0)
  await tap('.guide-preview')
  await tap('dialog button')
  assert.equal(await page.locator('dialog[open]').count(),0)
  await button('back').tap()
  await screen('title')
  await button('quest-menu').tap()
  await button('event').tap()
  await tap('[data-event-quest="event-kogobon-tutorial"]')
  await button('start').tap()
  await screen('hunters')
  await tap('[data-hunter="tachi"]')
  await button('help').tap()
  assert.equal(await page.locator('.guide-title').textContent(),'太刀')
  await page.keyboard.press('ArrowRight')
  assert.match(await page.locator('.guide-pager span').textContent(),/^2 \/ /)
  await page.keyboard.press('ArrowLeft')
  assert.match(await page.locator('.guide-pager span').textContent(),/^1 \/ /)
  await button('back').tap()
  await screen('hunters')
  assert.equal(await page.locator('[data-hunter="tachi"]').getAttribute('aria-pressed'),'true')
  await page.evaluate(()=>window.huntTestStart('greatsword'))
  await screen('battle')
  await tap('#pause')
  await screen('paused')
  const elapsed=await page.evaluate(()=>huntTest.battle.elapsed)
  await button('help').tap()
  assert.equal(await page.locator('.guide-title').textContent(),'大剣')
  await next.tap()
  assert.equal(await page.evaluate(()=>huntTest.battle.elapsed),elapsed)
  await button('back').tap()
  await screen('paused')
  await button('resume').tap()
  await screen('battle')
  assert.deepEqual(errors,[])
  console.log('Title, character selection, paused combat, photo zoom and keyboard paging OK')
}finally{await browser.close()}
