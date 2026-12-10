import assert from 'node:assert/strict'
import {createServer} from 'vite'

const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
await server.listen()
let browser
try {
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[],calls=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('shiosai-clear-time:monster001','65000')
    localStorage.setItem('shiosai-clear-time:tachi:monster001','62000')
    localStorage.setItem('shiosai-clear-time:utsumania','86000')
    localStorage.setItem('shiosai-clear-time-v2:greatsword:monster001','75000')
  })
  let mode='normal'
  await page.route('https://*.supabase.co/**',async route=>{
    const req=route.request()
    const rpc=new URL(req.url()).pathname.split('/').at(-1)
    const args=req.postDataJSON()
    calls.push({rpc,args})
    const season=rpc.includes('_v2_')?'New':'Legacy'
    if(rpc.endsWith('list_scores')&&mode==='failure') return route.fulfill({status:500,json:{}})
    const json=rpc.endsWith('list_scores')?(mode==='empty'?[]:Array.from({length:20},(_,i)=>({
      nickname:i===18?'最大文字数級のサンプルプレイヤー':`${season}-${args.p_hunter}-${i+1}`,time_ms:81952+i*155,
    }))):rpc.endsWith('monster_player_counts')?[{boss:'monster001',player_count:season==='New'?3:21}]:
      rpc.endsWith('begin_run')?'ticket-123':rpc.endsWith('finish_run')?55000:
      rpc.endsWith('save_score')?[{time_ms:55000,personal_best:true}]:null
    return route.fulfill({json})
  })
  const get=name=>page.getByRole('button',{name,exact:true})
  const next=label=>get(label+'の次のページ')
  const previous=label=>get(label+'の前のページ')
  const quest=id=>page.locator(`[data-ranking-quest="${id}"]`)
  const division=id=>page.locator(`[data-ranking-hunter="${id}"]`)
  const era=id=>page.locator(`[data-ranking-era="${id}"]`)
  const ready=name=>page.getByText(name,{exact:true}).waitFor()
  const board=()=>page.locator('#ranking-heading').innerText()
  const group=page.getByLabel('クエストの分類')
  const backToQuests=()=>get('クエスト選択へ').tap()
  async function openQuest(id) {
    while(!await quest(id).count()) {
      assert(await next('クエスト一覧').isEnabled(),`Unlisted quest: ${id}`)
      await next('クエスト一覧').tap()
    }
    await quest(id).tap()
  }
  async function fit() {
    const result=await page.evaluate(()=>{
      const panel=document.querySelector('.ranking-screen'),menu=document.querySelector('#menu')
      const clipped=[]
      function check(host,items) {
        const a=host.getBoundingClientRect()
        for(const item of items) {
          if(!item.getClientRects().length||getComputedStyle(item).visibility==='hidden') continue
          const b=item.getBoundingClientRect()
          if(b.top<a.top-1||b.left<a.left-1||b.right>a.right+1||b.bottom>a.bottom+1) clipped.push(item.textContent)
        }
      }
      check(panel,panel.querySelectorAll('header button, header select, footer button, .ranking-sidebar button'))
      for(const [host,selector] of [['.ranking-list','tr'],['.ranking-quest-grid','button'],['.ranking-hunters','button']]){
        const area=panel.querySelector(host)
        if(area) check(area,area.querySelectorAll(selector))
      }
      panel.scrollTop=900
      const card=menu.querySelector('.menu-card')
      card.scrollTop=900
      return {clipped,scroll:[panel.scrollTop,card.scrollTop,document.scrollingElement.scrollTop],
        full:menu.clientWidth===innerWidth&&menu.clientHeight===innerHeight}
    })
    assert.deepEqual(result,{clipped:[],scroll:[0,0,0],full:true})
  }
  async function allPages(label,list) {
    while(await previous(label).isEnabled()) await previous(label).tap()
    const all=[]
    for(;;) {
      await fit()
      all.push(...await page.locator(list).allTextContents())
      if(!await next(label).isEnabled()) return all
      await next(label).tap()
    }
  }

  await page.goto(server.resolvedUrls.local[0])
  await get('世界ランキング').tap({timeout:45000})
  assert.equal(await board(),'世界ランキング')
  assert.equal(calls.filter(r=>r.rpc.endsWith('list_scores')).length,0)
  await fit()
  assert(await previous('クエスト一覧').isDisabled())
  await next('クエスト一覧').tap()
  assert(await previous('クエスト一覧').isEnabled())
  await previous('クエスト一覧').tap()
  await group.selectOption('地球侵略編')
  await openQuest('earth-wraith')
  assert.equal(await board(),'落ちたメガネ')
  await ready('New-greatsword-1')
  assert(calls.some(r=>r.rpc==='hunt_v2_list_scores'&&r.args.p_boss==='earth-wraith'))
  await backToQuests()
  assert.equal(await group.inputValue(),'地球侵略編')
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.rankingQuest),'earth-wraith')
  await group.selectOption('')
  await openQuest('monster001')
  await ready('New-greatsword-1')
  assert.match(await page.locator('[data-ranking-local]').innerText(),/01:15\.000/)

  for(const viewport of [{width:844,height:390},{width:667,height:375},{width:568,height:320},{width:480,height:270},{width:1440,height:900}]) {
    await page.setViewportSize(viewport)
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    assert.deepEqual((await allPages('順位','.ranking-table tbody td:first-child')).map(Number),Array.from({length:20},(_,i)=>i+1))
    await previous('順位').tap()
    assert(await next('順位').isEnabled())
  }

  await page.setViewportSize({width:844,height:390})
  await era('legacy').tap()
  await ready('Legacy-greatsword-1')
  assert.match(await page.locator('[data-ranking-local]').innerText(),/01:05\.000/)
  await division('tachi').tap()
  await ready('Legacy-tachi-1')
  assert.match(await page.locator('[data-ranking-local]').innerText(),/01:02\.000/)
  assert.equal(await page.locator('[data-ranking-count]').innerText(),'挑戦者 21人')
  mode='failure'
  await division('greatsword').tap()
  await ready('ランキングに接続できなかった。')
  await fit()
  mode='normal'
  await get('再読み込み').tap()
  await ready('Legacy-greatsword-1')
  mode='empty'
  await era('current').tap()
  await ready('討伐記録はまだない')
  await fit()
  mode='normal'
  await backToQuests()
  await group.selectOption('イベントクエスト')
  await openQuest('utsumania')
  assert.equal(await page.locator('[data-ranking-count]').innerText(),'端末内の記録のみ')
  await era('legacy').tap()
  assert.match(await page.locator('[data-ranking-local]').innerText(),/01:26\.000/)
  await backToQuests()
  await get('タイトルへ').tap()

  await page.locator('[data-cmd=quest-menu]').tap()
  await page.locator('[data-cmd=normal-entry]').tap()
  await page.locator('[data-story]').tap()
  await page.locator('[data-guild-quest=shore-emergency]').tap()
  await page.locator('[data-cmd=boss-rankings]').tap()
  assert.equal(await board(),'閉ざされた渡し場')
  await ready('New-greatsword-1')
  assert(calls.some(r=>r.rpc==='hunt_v2_list_scores'&&r.args.p_boss==='monster001'))
  await fit()
  if(process.env.HUNT_RANKING_SCREENSHOT) await page.screenshot({path:process.env.HUNT_RANKING_SCREENSHOT})
  await get('戻る').tap()
  assert.equal(await page.locator('#menu').getAttribute('data-screen'),'guild')
  assert.equal(await page.locator('[data-guild-quest=shore-emergency]').getAttribute('aria-pressed'),'true')

  await page.setViewportSize({width:480,height:270})
  await page.evaluate(async()=>{
    const {mountRankingScreen}=await import('/src/ranking-screen.ts')
    document.querySelector('#menu').dataset.screen='rankings'
    const demo={id:'future-hunt',name:'追加キャラ用テスト',group:'テスト',level:'★2',icons:[],online:false}
    const expanded=Array.from({length:21},(_,i)=>({id:`future-${i}`,label:`追加キャラ${i+1}`}))
    mountRankingScreen(document.querySelector('#panel'),[demo],expanded,'future-20',()=>{},demo)
  })
  assert.equal(await division('future-20').getAttribute('aria-pressed'),'true')
  assert.equal((await allPages('操作キャラ','[data-ranking-hunter]')).length,21)
  await division('future-20').tap()
  assert.equal(await page.locator('.ranking-division').innerText(),'追加キャラ21')

  const stored=await page.evaluate(async()=>{
    const {bestClearTime,recordClearTime}=await import('/src/clear-times.ts')
    const {beginRun,finishRun,saveScore}=await import('/src/rankings.ts')
    recordClearTime('monster001','greatsword',54000)
    const run=await beginRun('earth-ganmel-trio','tachi')
    await finishRun(run);await saveScore(run,'New entry')
    return [bestClearTime('monster001','greatsword'),bestClearTime('monster001','greatsword','legacy')]
  })
  assert.deepEqual(stored,[54000,65000])
  const writes=calls.filter(r=>/(begin_run|finish_run|save_score)$/.test(r.rpc))
  assert.deepEqual(writes.map(r=>r.rpc),['hunt_v2_begin_run','hunt_v2_finish_run','hunt_v2_save_score'])
  assert(writes.every(r=>r.args.p_boss==='earth-ganmel-trio'&&r.args.p_hunter==='tachi'))
  assert.deepEqual(errors,[])
  console.log('Ranking UI: title/direct quest flows, new/old/empty/error/local boards, 20 ranks across five viewports, 21 hunter filters, and v2-only writes.')
}finally{await browser?.close();await server.close()}
