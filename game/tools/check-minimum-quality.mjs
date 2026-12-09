// Desktop Chromium, software WebGL and a landscape touch viewport. No physical phone is implied.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const server=await createServer({plugins:[{name:'minimum-quality-fixtures',enforce:'pre',transform(text,id){
  if(!id.endsWith('/src/main.ts'))return
  return text.replace('if(!investigation && !guildQuest && selectedOnslaught() && !onslaughtReady()) return',
    "if(!location.search.includes('minimum-check') && !investigation && !guildQuest && selectedOnslaught() && !onslaughtReady()) return")
    .replace('    const recoverAudio=()=>{',`    if(import.meta.env.DEV && location.search.includes('minimum-check')) Object.assign(window,{qualityFixture(id:string){
      const quest=[...quests,...onslaughtQuests,...guildStories.flatMap(story=>story.quests.map(q=>q.hunt))].find(q=>q.monster.id===id)
      if(!quest)throw Error('Test quest not found: '+id)
      selectedMonster=quest.monster; ui.selectMonster(selectedMonster)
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
  const page=await browser.newPage({viewport:{width:760,height:350},deviceScaleFactor:2,isMobile:true,hasTouch:true})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  const requests=[];page.on('request',r=>requests.push(new URL(r.url()).pathname))
  await page.route(/https:\/\/[^/]+supabase\.co\//,route=>route.abort())
  await page.goto(server.resolvedUrls.local[0]+'?test&perf&minimum-check')
  const button=cmd=>page.locator(`[data-cmd="${cmd}"]`).first()
  const settings=()=>button('settings').tap()
  const metrics=()=>page.evaluate(()=>{
    const {renderer:r,diagnostics,fx,battle:b}=huntTest
    return {...diagnostics(),renderWidth:r.domElement.width,renderHeight:r.domElement.height,
      css:[r.domElement.clientWidth,r.domElement.clientHeight],renderCalls:r.info.render.calls,triangles:r.info.render.triangles,
      geometries:r.info.memory.geometries,textures:r.info.memory.textures,particles:fx.limit,boss:b.questData.id,
      contextLost:r.getContext().isContextLost()}
  })
  const setQuality=async(q)=>{
    await settings()
    assert.deepEqual(await page.locator('[data-quality]').allTextContents(),['最低','低','中','高'])
    await page.locator(`[data-quality="${q}"]`).tap()
    assert.equal(await page.locator(`[data-quality="${q}"]`).getAttribute('aria-pressed'),'true')
    await button('back').tap()
  }
  const hunt=async(id)=>{
    console.error('deploy',id)
    await page.evaluate(id=>qualityFixture(id),id)
    await button('deploy').tap()
    if(id==='kogobon'){
      await page.waitForFunction(()=>['battle','intro'].includes(document.body.dataset.screen))
      const skip=page.locator('#monster-intro-skip')
      if(await skip.isVisible())await skip.tap()
    }
    await page.waitForFunction(id=>document.body.dataset.screen==='battle'&&huntTest.battle.questData.id===id,id,{timeout:75000})
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  }
  const title=async()=>{
    await page.locator('#pause').tap()
    await button('title').tap()
    await page.waitForFunction(()=>document.body.dataset.screen==='title')
  }
  await page.waitForFunction(()=>document.body.dataset.screen==='title')
  const coldStart={clips:requests.filter(p=>p.includes('/audio/sfx/')).length,movies:requests.filter(p=>p.includes('/movies/')&&p.endsWith('.mp4')).length}
  assert.deepEqual(coldStart,{clips:0,movies:0})
  await setQuality('low')
  const modes={}
  const summitOnly=process.env.HUNT_SUMMIT_ONLY==='1'
  for(const q of ['low','minimum']){
    modes[q]=[]
    for(const id of summitOnly?['summit-trio']:['kogobon','revotenshi-variant','summit-trio']){
      await hunt(id)
      // Use the app's existing requestAnimationFrame meter instead of a synthetic FPS estimate.
      await page.waitForFunction(()=>document.querySelector('.frame-meter')?.textContent?.includes('P95'),null,{timeout:25000})
      const row={...(await metrics()),display:await page.locator('.frame-meter').textContent()}
      console.error(q,id,row.display,row.renderWidth,row.renderHeight)
      modes[q].push(row)
      if(id==='revotenshi-variant'){
        const proof=await page.evaluate(()=>{
          const {battle:b,input,fx}=huntTest
          const starting=b.p.clone()
          b.reset();b.m.set(0,b.field.height(0,0),0);b.p.set(0,b.field.height(0,3.45),3.45)
          b.bossYaw=0;b.monster.root.rotation.y=0
          b.begin('wind',0)
          let warn=false,dive=false,diveFloor=false,atImpact=0,position=null
          for(let n=0;n<300&&b.activeMove;n++){
            if(b.clinchStage==='wind')warn||=b.markers[0].mesh.visible
            if(b.clinchStage==='dive'){
              dive=true;diveFloor||=b.markers[0].mesh.visible
              position??=[b.divePlan.point.x,b.divePlan.point.z,b.divePlan.r]
            }
            input.atStep(performance.now());b.update(1/60,input,0);input.endFrame()
            if(b.clinchStage==='landing'&&!atImpact)atImpact=n+1
          }
          const out={warn,dive,diveFloor,atImpact,position,hp:b.hp}
          b.reset();b.p.copy(starting)
          return out
        })
        row.attack=proof
      }
      if(q==='minimum'&&id==='kogobon'){
        const proof=await page.evaluate(()=>{
          const {battle:b,input}=huntTest
          b.reset()
          b.p.set(0,b.field.height(0,6.3),6.3)
          b.m.set(0,b.field.height(0,0),0)
          const movement=input.movement
          input.movement=o=>{o.x=-1;o.y=0}
          const x=b.p.x
          for(let n=0;n<5;n++){input.atStep(performance.now());b.update(1/60,input,0);input.endFrame()}
          // Dispatch the real mobile Dodge button while the stick remains held.
          const button=document.querySelector('[data-action="dodge"]')
          const r=button.getBoundingClientRect()
          button.dispatchEvent(new PointerEvent('pointerdown',{pointerId:41,pointerType:'touch',button:0,bubbles:true,clientX:r.x+4,clientY:r.y+4}))
          for(let n=0;n<3;n++){input.atStep(performance.now());b.update(1/60,input,0);input.endFrame()}
          const out={moved:Math.hypot(b.p.x-x,b.p.z-6.3)>.1,dodge:b.playerState==='dodge'}
          button.dispatchEvent(new PointerEvent('pointerup',{pointerId:41,pointerType:'touch',button:0,bubbles:true}))
          input.movement=movement
          return out
        })
        assert.deepEqual(proof,{moved:true,dodge:true})
      }
      await title()
    }
    if(q==='low')await setQuality('minimum')
  }
  if(summitOnly){
    const [low]=modes.low,[minimum]=modes.minimum
    assert.ok(minimum.triangles<low.triangles*.60,JSON.stringify(modes))
    assert.ok(!minimum.shadow && minimum.css.join()===low.css.join())
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({coldStart,modes},null,2))
  }else{
  assert.deepEqual(modes.low[1].attack,modes.minimum[1].attack)
  assert.ok(modes.minimum[1].attack.warn&&modes.minimum[1].attack.diveFloor&&modes.minimum[1].attack.hp===96)
  for(let n=0;n<3;n++){
    const a=modes.low[n],b=modes.minimum[n]
    assert.deepEqual(b.css,a.css)
    assert.ok(b.renderWidth*b.renderHeight<=a.renderWidth*a.renderHeight*.61)
    assert.ok(a.shadow&&!b.shadow&&b.particles===4&&!b.contextLost)
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('shiosai-quality')),'minimum')
  await page.reload()
  await settings()
  assert.equal(await page.locator('[data-quality="minimum"]').getAttribute('aria-pressed'),'true')
  await page.locator('[data-quality="high"]').tap()
  assert.ok((await metrics()).shadow)
  await page.locator('[data-quality="minimum"]').tap()
  await button('back').tap()
  const rotation=[]
  for(const id of ['kogobon','revotenshi-variant','summit-trio','kogobon','revotenshi-variant','summit-trio','kogobon','revotenshi-variant','summit-trio','kogobon']){
    await hunt(id)
    const current=await metrics()
    assert.ok(current.battles<=2&&current.fields<=2)
    if(!rotation.length){
      const same=await page.evaluate(()=>{ window.previousEncounter=huntTest.battle;return true })
      assert.ok(same)
      await page.locator('#pause').tap()
      await button('retry').tap()
      await page.waitForFunction(()=>document.body.dataset.screen==='battle')
      assert.ok(await page.evaluate(()=>huntTest.battle===window.previousEncounter))
      await page.evaluate(()=>delete window.previousEncounter)
    }
    await title()
    const after=await metrics()
    assert.ok(after.battles<=2)
    assert.ok(after.fields<=2)
    rotation.push({id,inBattle:current,atTitle:after})
    console.error('rotation',rotation.length,after.battles,after.fields)
  }
  const beforeMovie=requests.filter(p=>p.endsWith('/makua-penguin.mp4')).length
  await hunt('emperor-mr4-makua')
  await title()
  assert.equal(requests.filter(p=>p.endsWith('/makua-penguin.mp4')).length,beforeMovie)
  await button('movies').tap()
  const gallery=page.locator('[data-movie="makua-penguin"]')
  await Promise.all([page.waitForRequest(r=>new URL(r.url()).pathname.endsWith('/makua-penguin.mp4')),gallery.tap()])
  assert.ok(await page.locator('#premiere-video').evaluate(v=>v.hasAttribute('src')))
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({coldStart,modes,rotation,movies:{automatic:false,manual:true}},null,2))
  }
}finally{await browser?.close();await server.close()}
