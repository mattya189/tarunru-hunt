// Browser-level checks using the real pause, retry, deploy, intro and movie UI.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const server=await createServer({plugins:[{name:'retry-fixtures',enforce:'pre',transform(text,id){
  if(!id.endsWith('/src/main.ts'))return
  return text.replace("    const recoverAudio=()=>{",`    if(import.meta.env.DEV && location.search.includes('retry-check')) Object.assign(window,{retryFixture(id:string){
      const q=[...quests,...guildStories.flatMap(story=>story.quests.map(q=>q.hunt))].find(q=>q.monster.id===id)
      if(!q)throw Error('Unknown quest '+id)
      selectedMonster=q.monster;ui.selectMonster(selectedMonster)
      guildQuest=undefined;extraHunt=undefined;extraOffer=undefined
      selectedHunter=previewHunter='greatsword'
      switchTo('hunters')
    }})
    const recoverAudio=()=>{`)
}}],server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'})
await server.listen()
let browser
try{
  const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const result={}
  for(const preset of ['minimum','low','medium','high']){
    const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:750,height:340},deviceScaleFactor:1})
    const page=await context.newPage(),requests=[],errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>requests.push(new URL(r.url()).pathname))
    await page.addInitScript(preset=>{
      localStorage.setItem('shiosai-quality',preset)
      // Observe even an intro that disappears between Playwright polling frames.
      const read=()=>{const shown=document.body?.dataset.screen==='intro'||document.querySelector('#premiere')?.hidden===false;if(shown&&!window.qaIntroVisible)window.introTransitions=(window.introTransitions??0)+1;window.qaIntroVisible=shown}
      const watch=new MutationObserver(read)
      watch.observe(document,{subtree:true,attributes:true,attributeFilter:['data-screen','hidden']})
    },preset)
    await page.goto(server.resolvedUrls.local[0]+'?test&retry-check')
    const button=cmd=>page.locator(`[data-cmd="${cmd}"]`).first()
    const screen=name=>page.waitForFunction(x=>document.body.dataset.screen===x,name,{timeout:50000})
    const start=async(id)=>{
      await page.evaluate(id=>retryFixture(id),id);await button('deploy').tap()
    }
    const prep=async(id)=>{
      await start(id)
      await page.waitForFunction(()=>document.querySelector('#premiere')?.hidden===false||['intro','battle'].includes(document.body.dataset.screen),null,{timeout:55000})
      return page.evaluate(()=>document.querySelector('#premiere')?.hidden===false?'intro':document.body.dataset.screen)
    }
    const title=async()=>{await page.locator('#pause').tap();await button('title').tap();await screen('title')}
    const identical=()=>page.evaluate(()=>huntTest.battle===window.firstBattle && huntTest.battle.field===window.firstArena)
    const record=()=>page.evaluate(()=>{window.firstBattle=huntTest.battle;window.firstArena=huntTest.battle.field})
    const counts=()=>page.evaluate(()=>window.introTransitions??0)
    const subset=()=>requests.filter(p=>/\.(glb|bin|mp4|wav|mp3|m4a)$/.test(p)&&!p.includes('/audio/')).length
    const summary={}
    await screen('title')
    assert.equal(await prep('kogobon'),'intro')
    await page.locator('#monster-intro-skip').tap()
    await screen('battle')
    await record()
    const firstIntro=await counts(),afterLoad=subset()
    await page.locator('#pause').tap();await button('retry').tap();await screen('battle')
    assert.ok(await identical())
    assert.equal(await counts(),firstIntro)
    assert.equal(subset(),afterLoad)
    await title()
    assert.equal(await prep('kogobon'),'battle')
    assert.ok(await identical())
    assert.equal(await counts(),firstIntro)
    assert.equal(subset(),afterLoad)
    await title()
    summary.threeD={firstIntro:true,retryReused:true,reselectReused:true}

    const beforeMp4=requests.filter(x=>x.endsWith('/makua-penguin.mp4')).length
    const first=await prep('emperor-mr4-makua')
    assert.equal(first,preset==='minimum'?'battle':'intro')
    if(first==='intro'){
      await page.waitForFunction(()=>document.querySelector('#premiere-video')?.hasAttribute('src'))
      await page.locator('#premiere-close').tap()
    }
    await screen('battle')
    await record()
    const progression=await page.evaluate(()=>huntTest.diagnostics())
    assert.equal(progression.quality,preset)
    assert.ok(progression.battles<=2&&progression.fields<=2)
    assert.ok(!progression.assets.includes('kogobon'))
    const mp4Count=requests.filter(x=>x.endsWith('/makua-penguin.mp4')).length
    assert.equal(mp4Count>beforeMp4,preset!=='minimum')
    const secondIntro=await counts(),secondLoad=subset()
    await title()
    await start('emperor-mr4-makua');await screen('battle')
    assert.ok(await identical())
    assert.equal(await counts(),secondIntro)
    assert.equal(subset(),secondLoad)
    assert.equal(requests.filter(x=>x.endsWith('/makua-penguin.mp4')).length,mp4Count)
    await title()
    if(preset==='high'){
      await button('movies').tap()
      await page.locator('[data-movie="makua-penguin"]').tap()
      await page.waitForFunction(()=>document.querySelector('#premiere-video')?.hasAttribute('src'))
    }
    assert.deepEqual(errors,[])
    summary.mp4={firstAuto:preset!=='minimum',repeatAuto:false,manual:preset==='high'?'verified':'not sampled here'}
    summary.cache={battles:progression.battles,fields:progression.fields}
    result[preset]=summary
    console.error('passed',preset)
    await context.close()
  }
  console.log(JSON.stringify(result,null,2))
}finally{await browser?.close();await server.close()}
