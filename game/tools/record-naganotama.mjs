import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'

const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM??'/usr/bin/chromium',
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const base=process.env.HUNT_URL??'http://127.0.0.1:5173'
const target=process.env.HUNT_TARGET??'ganmel'
const output=resolve(process.env.HUNT_VIDEO??'naganotama-battle.mp4')
const seed=Number(process.env.HUNT_SEED??123)
const options=JSON.parse(process.env.HUNT_POLICY??'{}')
const fps=Number(process.env.HUNT_FPS??24)
let encoder
try {
  const context=await browser.newContext({viewport:{width:960,height:540},deviceScaleFactor:1,hasTouch:true,isMobile:true})
  const page=await context.newPage()
  page.on('pageerror',error=>console.error('Game error:',error))
  await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort())
  await page.addInitScript(()=>{
    localStorage.setItem('shiosai-quality','low')
    const native=window.requestAnimationFrame.bind(window)
    const callbacks=[]
    let manual=false, time=0
    window.requestAnimationFrame=cb=>native(now=>{
      if(manual) callbacks.push(cb)
      else cb(now)
    })
    window.testCapture={
      freeze(){manual=true;time=performance.now()},
      advance(ms){
        time+=ms
        for(const cb of callbacks.splice(0)) cb(time)
      },
    }
  })
  await page.goto(base+'/?test')
  const click=selector=>page.locator(selector).click({timeout:25000})
  await click('[data-cmd=quest-menu]')
  await click('[data-cmd=normal-entry]')
  await click('[data-story=emperor-rule]')
  await click('[data-boss='+target+']')
  await click('[data-cmd=start]')
  await click('[data-hunter=naganotama]')
  const brokenIcon=await page.locator('[data-hunter=naganotama] img').evaluate(img=>!img.complete||img.naturalWidth===0)
  if(brokenIcon) await page.locator('[data-hunter=naganotama] img').evaluate(img=>img.decode())
  await click('[data-cmd=deploy]')
  if(target==='ganmel') await click('#monster-intro-skip')
  await page.waitForFunction(()=>document.body.dataset.screen==='battle' && window.huntTest?.battle.naganotama,{},{timeout:30000})
  const fit=await page.locator('#touch button[data-action=attack]').evaluate(button=>button.scrollWidth<=button.clientWidth)
  if(!fit) throw new Error('Beam label overflows the touch button')
  const info=await page.evaluate(async ({seed,options,fps})=>{
    const [{driver},{greatswordCharge},{sniper,sniperChargeTime},{attacks:ganmelAttacks,roll:ganmelRoll},{attacks:ravenAttacks,circle},{naganotama}]=await Promise.all([
      import('/tools/naganotama-driver.mjs'),import('/src/config.ts'),import('/src/sniper/combat.ts'),import('/src/ganmel/config.ts'),import('/src/raven/config.ts'),import('/src/naganotama/combat.ts'),
    ])
    const {battle:b,camera,input}=window.huntTest
    window.testCapture.freeze()
    const original=b.update.bind(b)
    if(!b.naganotama) throw new Error('Wrong character')
    const bot=driver(b,'naganotama',{greatswordCharge,sniper,sniperChargeTime,ganmelAttacks,ganmelRoll,ravenAttacks,circle,naganotama},options)
    let rnd=seed
    b.reset();b.selectLockTarget(b.monster);camera.reset(b)
    const damage=[]
    const events=[]
    let lastLeft=0,lastFollows=false,lastStep=false
    const buttons=Object.fromEntries(['skill','attack','dodge'].map(action=>[action,document.querySelector(`#touch [data-action=${action}]`)]))
    b.update=(dt,_input,yaw)=>{
      const random=Math.random, hp=b.bossHp, last=b.playerState
      try {
        Math.random=()=>((rnd=(Math.imul(rnd,1664525)+1013904223)>>>0)/4294967296)
        const commands=bot.next(yaw)
        for(const [action,button] of Object.entries(buttons)) button.classList.toggle('held',commands.held(action))
        original(dt,commands,yaw)
      } finally {Math.random=random}
      if(b.bossHp<hp) damage.push([+b.elapsed.toFixed(2),hp-b.bossHp,+b.sniperDistance.toFixed(2)])
      const left=b.tamaFieldSeconds, follows=b.tamaFieldFollowing, step=b.tamaCanStep
      if(!lastLeft && left) events.push([+b.elapsed.toFixed(2),'劇毒 展開'])
      if(lastFollows && !follows && left) events.push([+b.elapsed.toFixed(2),'劇毒 固定'])
      if(lastStep && !step && follows) events.push([+b.elapsed.toFixed(2),'毒噴きステップ'])
      if(lastLeft && !left) events.push([+b.elapsed.toFixed(2),'劇毒 爆発'])
      if(last==='charge' && b.playerState==='swing') events.push([+b.elapsed.toFixed(2),'眼鏡光線'])
      lastLeft=left;lastFollows=follows;lastStep=step
    }
    input.clear()
    const slate=document.createElement('div')
    slate.style.cssText='position:fixed;z-index:500;top:107px;left:14px;padding:7px 11px;border:1px solid #81ecff66;border-radius:5px;background:#07161deb;color:#b6f3ff;font:600 13px system-ui,sans-serif;pointer-events:none'
    document.body.append(slate)
    window.captureFrame=()=>{
      window.testCapture.advance(1000/fps)
      const clock=b.elapsed.toFixed(2)
      slate.textContent=b.outcome==='victory'?`討伐完了 · ${clock} 秒`:`長野玉 試作 · 自動操作テスト　|　${clock} 秒`
      return {elapsed:b.elapsed,outcome:b.outcome,after:b.outcomeTime,hp:b.hp,damage,events,steps:bot.telemetry.steps}
    }
    return {monster:b.monster.data.name,model:b.monster.data.id}
  },{seed,options,fps})
  console.log(info)
  const cdp=await context.newCDPSession(page)
  encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),
    '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','19',
    '-pix_fmt','yuv420p','-movflags','+faststart',output],{stdio:['pipe','inherit','inherit']})
  try {
    let result
    for(let i=0;i<120*fps;i++){
      result=await page.evaluate(()=>window.captureFrame())
      const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:86,optimizeForSpeed:true})
      if(!encoder.stdin.write(Buffer.from(data,'base64'))) await once(encoder.stdin,'drain')
      if(i%100===0) console.log('Game time',result.elapsed.toFixed(1))
      if(result.outcome && result.after>1.55) break
    }
    console.log(JSON.stringify(result))
    if(result.outcome!=='victory') throw new Error('Capture did not produce a victory')
  } finally {
    encoder.stdin.end()
    const [status]=await once(encoder,'close')
    if(status!==0) throw new Error('Video encoder failed')
  }
}finally{
  encoder?.kill()
  await browser.close()
}
