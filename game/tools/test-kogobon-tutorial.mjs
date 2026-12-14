import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
await server.listen()
const origin=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  for(const touch of [true,false]) {
    const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1280,height:720},hasTouch:touch,isMobile:touch})
    const errors=[]
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    await page.route('https://*.supabase.co/**',r=>r.abort())
    await page.addInitScript(()=>{
      localStorage.setItem('shiosai-quality','minimum')
      localStorage.setItem('megane-hunt-event-clears','["moonlit-tarunru"]')
      localStorage.setItem('shiosai-clear-time:utsumania','1200')
    })
    await page.goto(origin+'?test')
    const cmd=name=>page.locator('#panel [data-cmd="'+name+'"]')
    const press=target=>touch?target.tap():target.click()
    const screen=name=>page.waitForFunction(n=>document.body.dataset.screen===n,name)
    await screen('title')
    await page.evaluate(()=>{huntTest.renderer.render=()=>{}})
    const catalog=await page.evaluate(async()=>{
      const {quests,isRankedQuest,tutorialQuest}=await import('/src/quests.ts')
      return [quests.filter(q=>q.event&&q!==tutorialQuest).length,quests.some(q=>q.monster.id==='kogobon'&&!q.event),isRankedQuest(tutorialQuest)]
    })
    assert.deepEqual(catalog,[8,true,false])
    await press(cmd('quest-menu'));await press(cmd('event'))
    const rows=page.locator('[data-event-quest]')
    assert.equal(await rows.count(),2)
    const row=rows.first()
    assert.equal(await row.getAttribute('data-event-quest'),'event-kogobon-tutorial')
    await press(row)
    assert.equal(await page.locator('.practice-list li').count(),5)
    assert.equal(await page.locator('.practice-list kbd').nth(1).textContent(),touch?'斬撃など':'J')
    for(const [width,height] of touch?[[568,260],[667,300],[844,390]]:[[1280,720]]) {
      await page.setViewportSize({width,height})
      const overflow=await page.locator('#panel,.practice-list').evaluateAll(nodes=>nodes.map(n=>[n.scrollWidth-n.clientWidth,n.scrollHeight-n.clientHeight]))
      if(process.env.HUNT_GUIDE_SCREENSHOTS)await page.screenshot({path:process.env.HUNT_GUIDE_SCREENSHOTS+'/tutorial-'+width+'.png'})
      assert.ok(overflow.flat().every(n=>n<=1),width+' '+JSON.stringify(overflow))
    }
    await press(cmd('event'));await press(row)
    if(touch){
      await press(cmd('event'));await press(cmd('quest-menu'));await press(cmd('normal-entry'))
      await press(page.locator('[data-story="emperor-rule"]'))
      const first=page.locator('.guild-list button').first()
      assert.equal(await first.getAttribute('data-event-quest'),'event-kogobon-tutorial')
      await press(page.locator('[data-guild-quest]').first())
      await press(first);await screen('quest')
      await press(cmd('guild'));await screen('guild')
      await press(first)
    }
    await press(cmd('start'));await screen('hunters')
    await press(cmd('deploy'));await screen('battle')
    assert.equal(await page.locator('#touch').getAttribute('data-practice'),'move')
    if(touch){
      await page.locator('#pause').tap();await screen('paused')
      await press(cmd('retry'));await screen('battle')
    }
    const result=await page.evaluate(touch=>{
      const {battle:b,input,fx}=huntTest
      const stages=[]
      function check(step) {
        stages.push([b.practice.step,b.bossState,b.hp,b.bossHp])
        if(step!==b.practice.step)throw Error(step+' expected '+JSON.stringify(stages))
      }
      const key=(code,down)=>{
        const action={KeyJ:'attack',Space:'dodge',KeyL:'guard'}[code]
        if(touch && action){
          const target=document.querySelector('[data-action="'+action+'"]')
          target.dispatchEvent(new PointerEvent(down?'pointerdown':'pointerup',{pointerType:'touch',pointerId:8,bubbles:true}))
        }else window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
      }
      const tick=()=>{b.update(1/60,input,Math.PI);input.endFrame();fx.hitstop=0}
      function until(test) {
        for(let i=0;i<900;i++){if(test())return;tick()}
        throw Error(JSON.stringify({stages,p:b.p,m:b.m,step:b.practice.step,state:b.bossState,player:b.playerState,feedback:b.practice.feedback}))
      }
      check('move')
      key('KeyW',true);until(()=>b.p.z<.1);key('KeyW',false)
      check('attack')
      key('KeyJ',true);tick();key('KeyJ',false)
      until(()=>b.bossState==='windup')
      check('dodge')
      key('KeyD',true);key('Space',true);tick();key('Space',false)
      for(let i=0;i<32;i++)tick()
      key('KeyD',false)
      until(()=>b.bossState==='recovery');check('guard')
      until(()=>b.bossState==='windup')
      key('KeyL',true);until(()=>b.bossState==='recovery');key('KeyL',false)
      check('just')
      if(b.practice.control || b.practice.drill)throw Error('Unexpected guard drill')
      until(()=>b.practice.prompt(touch).includes('説明のみ'))
      until(()=>b.practice.step==='hunt')
      check('hunt')
      // Finish with real attacks and check the event save path.
      b.selectLockTarget(b.monster,true)
      for(let i=0;i<2400&&!b.outcome;i++){
        if(i%12===0)key('KeyJ',true)
        if(i%12===1)key('KeyJ',false)
        const yaw=Math.atan2(b.m.x-b.p.x,b.m.z-b.p.z)
        key('KeyW',b.m.distanceTo(b.p)>1.8)
        b.update(1/60,input,yaw);input.endFrame();fx.hitstop=0
      }
      if(b.outcome!=='victory')throw Error('Hunt failed '+JSON.stringify([b.hp,b.bossHp,b.p,b.m]))
      return stages
    },touch)
    await screen('victory')
    assert.deepEqual(await page.evaluate(()=>[
      JSON.parse(localStorage.getItem('megane-hunt-event-clears')),
      localStorage.getItem('shiosai-clear-time:utsumania'),
      localStorage.getItem('shiosai-clear-time-v2:greatsword:event-kogobon-tutorial')
    ]),[['moonlit-tarunru','event-kogobon-tutorial'],'1200',null])
    console.log(touch?'mobile':'desktop',result)
    assert.deepEqual(errors,[])
    await page.close()
  }
} finally {await browser.close();await server.close()}
