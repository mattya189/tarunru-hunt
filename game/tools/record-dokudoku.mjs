import {writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright-core')
const base=process.env.HUNT_URL??'http://127.0.0.1:5173'
const fps=Number(process.env.HUNT_FPS??24)
const out=process.env.HUNT_VIDEO
const hunter=process.env.HUNT_HUNTER??'greatsword'
const width=Number(process.env.HUNT_WIDTH??960),height=Math.round(width*9/16/2)*2
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
let encoder
try {
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true})
  const page=await context.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error' && m.text().includes('THREE.')) errors.push(m.text())})
  await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort())
  await page.addInitScript(({hunter})=>{
    if(hunter==='mimic'){
      localStorage.setItem('megane-hunt-guild-v1',JSON.stringify({rank:2,
        cleared:['temple-variant','heian-emergency','wind-track','shore-overgrowth','terracular-raven']}))
    }
    localStorage.setItem('shiosai-quality','low')
    const native=window.requestAnimationFrame.bind(window), callbacks=[]
    let manual=false, time=0
    window.requestAnimationFrame=cb=>native(now=>manual?callbacks.push(cb):cb(now))
    window.kokkoCapture={
      freeze(){manual=true;time=performance.now()},
      advance(ms){time+=ms;for(const cb of callbacks.splice(0))cb(time)},
    }
  },{hunter})
  await page.goto(base+'/?test')
  const click=selector=>page.locator(selector).first().click({timeout:25000})
  await click('[data-cmd=quest-menu]')
  await click('[data-cmd=event]')
  await click('[data-event-quest=dokudoku-kokko]')
  await click('[data-cmd=start]')
  await click('[data-hunter='+hunter+']')
  await click('[data-cmd=deploy]')
  await page.waitForFunction(()=>document.body.dataset.screen==='battle'&&window.huntTest?.battle.monster.data.id==='dokudoku-kokko',null,{timeout:60000})
  const info=await page.evaluate(async({fps,seed,capture})=>{
    const {kokkoDriver}=await import('/tools/dokudoku-driver.mjs')
    const {battle:b,camera,input,renderer}=window.huntTest
    window.kokkoCapture.freeze()
    const original=b.update.bind(b)
    let aiSeed=seed,last='',lastGold=false,max=0
    const events=[],damage=[],states=[],sounds=[]
    let recordClock=0
    if(capture){
      const realSound=b.fx.sound.bind(b.fx)
      b.fx.sound=(cue,point,intensity=1)=>{
        sounds.push([recordClock,cue,intensity])
        realSound(cue,point,intensity)
      }
    }
    let lastPoints=0,pointsGained=0
    b.reset();b.selectLockTarget(b.monster);camera.reset(b);input.clear()
    const bot=kokkoDriver(b)
    const buttons=Object.fromEntries(['guard','dodge','attack','charge','skill'].map(action=>[action,document.querySelector('#touch [data-action='+action+']')]))
    const hud=(label)=>states.push([+b.elapsed.toFixed(2),label,Math.round(b.hp),b.bossHp])
    b.update=(dt,_input,yaw)=>{
      const rand=Math.random, hp=b.bossHp, self=b.hp
      try {
        Math.random=()=>((aiSeed=(Math.imul(aiSeed,1664525)+1013904223)>>>0)/4294967296)
        const commands=bot.next(yaw)
        if(capture) for(const [action,target] of Object.entries(buttons)) target?.classList.toggle('held',commands.held(action))
        original(dt,commands,yaw)
      } finally {Math.random=rand}
      const phase=b.kokkoPhase
      if(last!==phase){last=phase;events.push([+b.elapsed.toFixed(2),phase]);hud(phase+' '+b.callout)}
      if(b.goldOn!==lastGold){hud(b.goldOn?'金粉付着':'金粉解除');lastGold=b.goldOn}
      if(b.bossHp!==hp||b.hp!==self)damage.push([+b.elapsed.toFixed(2),self-b.hp,hp-b.bossHp,phase])
      max=Math.max(max,b.cameraFlightHeight)
      const points=b.mimic?.points??0
      if(points>lastPoints)pointsGained+=points-lastPoints
      lastPoints=points
    }
    let slate
    if(capture){
      slate=document.createElement('div')
      slate.style.cssText='position:fixed;z-index:500;top:103px;left:12px;padding:5px 10px;border-left:2px solid #ecb64f;background:#0b1718d9;color:#fff2c9;font:600 12px system-ui,sans-serif;pointer-events:none;letter-spacing:.06em'
      document.body.append(slate)
    }
    const result=()=>({elapsed:b.elapsed,after:b.outcomeTime,outcome:b.outcome,sounds,hp:b.hp,boss:b.bossHp,events,states,damage,max,pointsGained,topples:b.topples,field:b.field.data.name,gl:renderer.info.render.triangles})
    window.captureKokkoFrame=()=>{recordClock+=1/fps;window.kokkoCapture.advance(1000/fps);if(slate)slate.textContent='ドクドクコッコー ★3　 /　深緑の密林　 /　実戦・自動操作　 '+b.elapsed.toFixed(1)+' s';return {elapsed:b.elapsed,after:b.outcomeTime,outcome:b.outcome,max}}
    window.simulateKokko=()=>{b.visuals.point=()=>{};for(let i=0;i<60*150&&!b.outcome;i++)b.update(1/60,input,camera.yaw);return result()}
    window.kokkoResult=result
    return {model:b.monster.data.name,field:b.field.data.name,bones:b.monster.details.bones.length}
  },{fps,seed:Number(process.env.HUNT_SEED??123),capture:!!out})
  console.log(info)
  if(process.env.HUNT_CHECK){
    const checks=await page.evaluate(async()=>{
      const {validateDokudoku}=await import('/tools/dokudoku-checks.mjs')
      return validateDokudoku(window.huntTest.battle)
    })
    console.log(JSON.stringify({checks}))
  } else if(process.env.HUNT_ICON){
    const icon=await page.evaluate(async()=>{
      const {Scene,Color,PerspectiveCamera,DirectionalLight,HemisphereLight}=await import('/node_modules/three/build/three.module.js')
      const {battle:b,renderer}=window.huntTest
      const portrait=new Scene()
      portrait.background=new Color(0x232d26)
      b.monster.root.position.set(0,0,0);b.monster.root.rotation.y=0
      portrait.add(b.monster.root,new HemisphereLight(0xfff2d5,0x5b407a,2.55))
      const key=new DirectionalLight(0xffe0a2,3.1),rim=new DirectionalLight(0xd07cff,3.6)
      key.position.set(4,8,6);rim.position.set(-5,4,-3);portrait.add(key,rim)
      b.monster.poseKokko(.33,{spread:.39,bank:.12,head:.19,neck:.13,tailLift:.31,tailSwing:.45},0)
      const lens=new PerspectiveCamera(39,1,.05,35)
      lens.position.set(6.3,4.35,7.5);lens.lookAt(.18,1.85,.33)
      renderer.setPixelRatio(1);renderer.setSize(384,384,false)
      renderer.render(portrait,lens)
      return renderer.domElement.toDataURL('image/webp',.89).split(',')[1]
    })
    writeFileSync(resolve(process.env.HUNT_ICON),Buffer.from(icon,'base64'))
  } else if(process.env.HUNT_STILL){
    for(let i=0;i<86;i++)await page.evaluate(()=>window.captureKokkoFrame())
    await page.screenshot({path:resolve(process.env.HUNT_STILL)})
    console.log('visual errors',errors)
  } else if(out){
    const cdp=await context.newCDPSession(page)
    const args=['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',resolve(out)]
    encoder=spawn('ffmpeg',args,{stdio:['pipe','inherit','inherit']})
    try{
      for(let i=0;i<150*fps;i++){
        const result=await page.evaluate(()=>window.captureKokkoFrame())
        const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:83,optimizeForSpeed:true})
        if(!encoder.stdin.write(Buffer.from(data,'base64')))await once(encoder.stdin,'drain')
        if(i%120===0)console.log('time',result.elapsed.toFixed(2),'peak',result.max.toFixed(2),result.outcome)
        if(result.outcome&&result.after>1.6)break
      }
      const result=await page.evaluate(()=>window.kokkoResult())
      if(process.env.HUNT_STATS)writeFileSync(resolve(process.env.HUNT_STATS),JSON.stringify(result))
      console.log(JSON.stringify(result))
    }finally{
      encoder.stdin.end()
      if((await once(encoder,'close'))[0]!==0)throw Error('Encode failed')
    }
  } else {
    console.log(JSON.stringify(await page.evaluate(()=>window.simulateKokko())))
  }
  if(errors.length) throw Error(errors.join('\n'))
} finally {
  encoder?.kill()
  await browser.close()
}
