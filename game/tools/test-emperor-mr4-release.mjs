import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:5184,strictPort:true}})
await server.listen()
let browser
try {
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--no-proxy-server','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']})
  const url='http://127.0.0.1:5184/?test&mr4=1'
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[],ranking=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/rest/v1/rpc/hunt_*',async route=>{
    const op=route.request().url().split('/hunt_').at(-1)
    ranking.push([op,route.request().postDataJSON()])
    await route.fulfill({json:op==='begin_run'?'10000000-0000-4000-a000-000000000001':op==='finish_run'?97200:op==='save_score'?[{time_ms:97200,personal_best:true}]:[]})
  })
  await page.addInitScript(()=>{
    window.battleTracks=[]
    const Original=window.Audio
    window.Audio=class extends Original{constructor(...args){super(...args);window.battleTracks.push(this)}}
  })
  const click=selector=>page.locator(selector).click({timeout:35000})
  const cmd=name=>click(`[data-cmd="${name}"]`)
  const enter=async()=>{await cmd('quest-menu');await cmd('normal-entry');await click('[data-story="emperor-rule"]')}
  const rank4=page.locator('[data-guild-rank="4"]')
  const urgent=page.locator('[data-guild-quest="emperor-mr4-emergency-momimomi"]')
  const premiere=page.locator('#premiere')
  const premiereVideo=page.locator('#premiere-video')
  const premiereClose=page.locator('#premiere-close')
  const waitForMomimomiMovie=async()=>{
    await premiere.waitFor({state:'visible',timeout:50000})
    await page.waitForFunction(()=>{
      const v=document.querySelector('#premiere-video')
      return v.currentSrc.endsWith('/movies/premiere/momimomi-g.mp4')&&!v.paused&&!v.muted&&v.currentTime>.2
    })
  }
  await page.goto(url)
  await cmd('movies')
  const momimomiMovie='[data-movie="momimomi-g"]'
  assert.match(await page.locator(momimomiMovie).innerText(),/モミモミG/)
  await click(momimomiMovie)
  await waitForMomimomiMovie()
  assert.equal(await premiereClose.innerText(),'一覧に戻る')
  assert.equal(await premiereVideo.evaluate(v=>v.controls),true)
  await premiereClose.click()
  await page.locator(momimomiMovie).waitFor()
  await cmd('title')
  await enter()
  assert.equal(await rank4.isEnabled(),false,'A URL parameter must not unlock MR4')
  await page.locator("[data-guild-quest]").first().click()
  await cmd('start')
  const tachi='[data-hunter="tachi"]'
  assert.equal(await page.locator(tachi).getAttribute('data-locked'),'false')
  assert.equal(await page.locator('[data-hunter="mimic"]').getAttribute('data-locked'),'true')
  await click(tachi)
  assert.equal(await page.locator('[data-cmd="deploy"]').isEnabled(),true)
  const data=await page.evaluate(async()=>{
    const m=await import('/src/guild.ts')
    const [story,earth]=m.guildStories
    const mr3=story.quests.find(q=>q.rank===3&&q.emergency)
    const quests=story.quests.filter(q=>q.rank===4&&!q.emergency)
    const emergency=story.quests.find(q=>q.rank===4&&q.emergency)
    const ids=quests.slice(0,5).map(q=>q.id)
    const oldSave={rank:3,cleared:[mr3.id]}
    localStorage.setItem('megane-hunt-guild-v1',JSON.stringify(oldSave))
    const rank=m.readGuildProgress(story).rank
    const partial={rank,cleared:[mr3.id,...ids.slice(0,4),ids[0],earth.quests[0].id]}
    const unlocked=m.clearGuildQuest(quests[4],partial,story)
    localStorage.setItem('megane-hunt-guild-v1',JSON.stringify(partial))
    return {rank,ids,quests:quests.length,icons:quests.map(q=>q.hunt.icon),repeated:m.keyCompletion(4,partial,story).cleared,locked:m.guildQuestAvailable(emergency,partial,story),unlocked:m.guildQuestAvailable(emergency,unlocked,story)}
  })
  assert.deepEqual([data.rank,data.quests,data.repeated,data.locked,data.unlocked],[4,10,4,false,true])
  await page.reload();await enter();await rank4.click()
  assert.equal(await urgent.count(),0)
  await page.evaluate(id=>{
    const key='megane-hunt-guild-v1',value=JSON.parse(localStorage.getItem(key))
    value.cleared.push(id); localStorage.setItem(key,JSON.stringify(value))
  },data.ids[4])
  await page.reload();await enter();await rank4.click()
  await urgent.click()
  assert.match(await urgent.innerText(),/終秋の封印/)
  assert.match(await page.locator('#guild-info').innerText(),/深緑の密林/)
  assert.match(await page.locator('#guild-info').innerText(),/モミモミG/)
  const iconURLs=await page.locator('[data-guild-quest] img').evaluateAll(images=>images.map(img=>img.src))
  for(const icon of ['mascute','makua_penguin','dokudoku-kokko','momimomi_g']) {
    const src=iconURLs.find(url=>url.endsWith(`/icons/${icon}.webp`))
    assert.ok(src,icon)
    const response=await page.request.get(src)
    assert.equal(response.status(),200)
    assert.match(response.headers()['content-type'],/image\/webp/)
  }
  await cmd('boss-rankings');await click('[data-ranking-hunter="tachi"]')
  await page.waitForFunction(()=>document.querySelector('#ranking-list')?.textContent?.includes('記録'))
  assert.ok(ranking.some(([op,args])=>op==='list_scores'&&args.p_boss==='emperor-mr4-momimomi'&&args.p_hunter==='tachi'))
  await cmd('ranking-back'); await cmd('start'); await click(tachi); await cmd('deploy')
  await waitForMomimomiMovie()
  assert.equal(await premiereClose.innerText(),'スキップ')
  assert.equal(await premiereVideo.evaluate(v=>v.controls),false)
  assert.ok(!ranking.some(([op,args])=>op==='begin_run'&&args.p_boss==='emperor-mr4-momimomi'))
  assert.equal(await page.evaluate(()=>window.battleTracks.some(a=>a.src.endsWith('/thunder-of-the-final-ritual.m4a')&&!a.paused)),false)
  await premiereVideo.evaluate(v=>{v.currentTime=v.duration-.35})
  await premiere.waitFor({state:'hidden'})
  await page.waitForFunction(()=>window.huntTest?.battle.tachi&&window.battleTracks.some(a=>a.src.endsWith('/thunder-of-the-final-ritual.m4a')&&a.loop&&!a.paused&&a.currentTime>.1),null,{timeout:50000})
  const combat=await page.evaluate(()=>{
    const b=window.huntTest.battle,a=window.battleTracks.find(a=>a.src.endsWith('/thunder-of-the-final-ritual.m4a'))
    a.currentTime=a.duration-.25
    return [b.questData.id,b.field.data.id,b.bossHp,b.fields.length,a.duration]
  })
  assert.deepEqual(combat.slice(0,4),['emperor-mr4-momimomi','FIELD_005',4200,10])
  assert.ok(combat[4]>148 && combat[4]<150)
  await page.waitForFunction(()=>window.battleTracks.some(a=>a.src.endsWith('/thunder-of-the-final-ritual.m4a')&&!a.paused&&a.currentTime<3),null,{timeout:10000})
  assert.ok(ranking.some(([op,args])=>op==='begin_run'&&args.p_boss==='emperor-mr4-momimomi'&&args.p_hunter==='tachi'))
  assert.deepEqual(errors,[])
  console.log('MR4 progression, new-save Tachi, rankings, Momimomi premiere in gallery and quest, transition to jungle combat, and BGM loop verified.')
} finally {await browser?.close();await server.close()}
