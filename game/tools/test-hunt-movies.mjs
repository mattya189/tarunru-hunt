import assert from 'node:assert/strict'

const {chromium,devices}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width:820,height:430},deviceScaleFactor:1})
  const errors=[],rankWrites=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('https://*.supabase.co/**',route=>{
    if(/begin_run|finish_run|save_score/.test(route.request().url()))rankWrites.push(route.request().url())
    return route.fulfill({headers:{'access-control-allow-origin':'*'},json:[]})
  })
  await page.addInitScript(()=>localStorage.setItem('shiosai-quality','high'))
  await page.goto((process.env.HUNT_URL??'http://127.0.0.1:5173')+'/?test')
  await page.getByRole('button',{name:'ムービー',exact:true}).click()
  assert.equal(await page.locator('[data-movie]').count(),4)
  for(const id of ['reaper-fast','reaper-safe','mimic-fast','mimic-safe']) {
    await page.locator(`[data-movie="${id}"]`).click()
    await page.locator('#movie-toolbar').waitFor({timeout:45000})
    for(const action of ['attack','guard','dodge','potion']) await page.locator(`#touch [data-action="${action}"]`).waitFor()
    assert.equal(await page.locator('#numbers').isVisible(),false)
    assert.equal(await page.locator('#boss-name').isVisible(),false)
    assert.equal(await page.locator('#touch [data-action="attack"]').evaluate(e=>getComputedStyle(e).fontSize),'0px')
    await page.waitForFunction(()=>document.querySelector('#movie-progress').value>0)
    await page.locator('#movie-toggle').click()
    assert.equal(await page.locator('#movie-toggle').getAttribute('aria-label'),'再生')
    await page.locator('#movie-restart').click()
    const result=await page.evaluate(()=>{
      const {battle,camera,fx,replay,freeze}=huntMovieTest
      freeze()
      replay.paused=false
      while(!replay.ended) replay.advance(battle,camera,fx)
      const result={outcome:battle.outcome,elapsed:battle.elapsed,hp:battle.hp,hunter:replay.movie.hunter,
        reaper:!!battle.reaper,mimic:!!battle.mimic}
      freeze()
      return result
    })
    assert.equal(result.outcome,'victory',id)
    assert.ok(result.hp>0)
    assert.equal(result.reaper,id.startsWith('reaper'))
    assert.equal(result.mimic,id.startsWith('mimic'))
    console.log(id,result)
    await page.locator('#movie-close').click()
    await page.locator('[data-movie]').first().waitFor()
  }
  assert.deepEqual(rankWrites,[])
  assert.deepEqual(errors,[])
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k!=='shiosai-quality')),[])
} finally{await browser.close()}
