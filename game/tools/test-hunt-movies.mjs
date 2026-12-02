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
  assert.deepEqual(await page.locator('[data-movie]').evaluateAll(items=>items.map(el=>el.dataset.movie)),['reaper-safe','mimic-safe'])
  assert.equal(await page.getByText('収録最速', {exact:false}).count(),0)
  for(const id of ['reaper-safe','mimic-safe']) {
    await page.locator(`[data-movie="${id}"]`).click()
    await page.locator('#movie-toolbar').waitFor({timeout:45000})
    for(const action of ['attack','guard','dodge','potion']) await page.locator(`#touch [data-action="${action}"]`).waitFor()
    assert.equal(await page.locator('#numbers').isVisible(),true)
    assert.equal(await page.locator('#boss-name').innerText(),'ワンダ・バタフ・キング')
    assert.equal(await page.locator('#touch [data-action="attack"]').textContent().then(x=>x.trim().split('長押し')[0]),
      id.startsWith('reaper')?'大鎌':'噛みつき')
    assert.ok(await page.locator('#touch [data-action="attack"]').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>0))
    await page.locator('#potion small').waitFor()
    await page.waitForFunction(()=>document.querySelector('#movie-progress').value>0)
    await page.locator('#movie-toggle').click()
    assert.equal(await page.locator('#movie-toggle').getAttribute('aria-label'),'再生')
    await page.locator('#movie-restart').click()
    const result=await page.evaluate(()=>{
      const {battle,camera,fx,replay,freeze,present}=huntMovieTest
      freeze()
      replay.paused=false
      const meters=['hp','boss-hp','second-boss-hp','third-boss-hp'].map(id=>document.getElementById(id))
      const seen={hurt:false, healed:false, hit:false,playerDown:false,playerUp:false,
        bossDown:[false,false,false], synchronized:true}
      let previous=meters.map(el=>Number(el.getAttribute('aria-valuenow')))
      while(!replay.ended) {
        replay.advance(battle,camera,fx)
        if(replay.tick%5!==0 && !replay.ended) continue
        present()
        const current=meters.map(el=>Number(el.getAttribute('aria-valuenow')))
        const expected=[battle.hp,battle.primaryBossHealth.hp,battle.secondaryBossHealth.hp,battle.tertiaryBossHealth.hp]
        if(current.some((hp,i)=>hp!==expected[i])) seen.synchronized=false
        seen.playerDown||=current[0]<previous[0]
        seen.playerUp||=current[0]>previous[0]
        for(let i=0;i<3;i++) seen.bossDown[i]||=current[i+1]<previous[i+1]
        previous=current
        seen.hurt||=!!document.querySelector('#numbers .hurt-number:not([hidden])')
        seen.healed||=!!document.querySelector('#numbers .heal-number:not([hidden])')
        seen.hit||=!!document.querySelector('#numbers > span:not(.hurt-number,.heal-number,[hidden])')
      }
      const result={outcome:battle.outcome,elapsed:battle.elapsed,hp:battle.hp,hunter:replay.movie.hunter,
        reaper:!!battle.reaper,mimic:!!battle.mimic,seen}
      freeze()
      return result
    })
    assert.equal(result.outcome,'victory',id)
    assert.deepEqual(result.seen,{hurt:true,healed:true,hit:true,playerDown:true,playerUp:true,
      bossDown:[true,true,true],synchronized:true},id+' real battle graphics')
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
