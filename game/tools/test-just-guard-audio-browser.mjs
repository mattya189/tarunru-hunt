// Run from game/: HUNT_PLAYWRIGHT=... HUNT_CHROMIUM=... node tools/test-just-guard-audio-browser.mjs
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({cacheDir:'/tmp/hunt-guard-roster-vite', logLevel:'error',plugins:[{
  name:'guard-roster-fixture',enforce:'pre',
  transform(source,id){
    if(!id.endsWith('/src/main.ts'))return
    const marker="    if(testMode) Object.assign(window,{huntTestStart:"
    assert.ok(source.includes(marker))
    return source.replace(marker,`    if(testMode) Object.assign(window,{guardFixture:{
      entries:()=>[...new Map([darkFlare,...[...quests,...onslaughtQuests,...guildStories.flatMap(s=>s.quests.map(q=>q.hunt))]
        .flatMap(q=>sequentialMembers(q.monster)??[q.monster])].map(m=>[m.id,m])).values()],
      relay:()=>earthTarunruDuo,
      load:async m=>loadBattle(m,arenaFor(m.fieldId)),
      start:async (id,m)=>{
        selectedHunter=previewHunter=id;selectedMonster=m
        for(const [i,s] of guildStories.entries())localStorage.setItem('megane-hunt-guild-v1'+(i?':'+s.id:''),JSON.stringify({rank:4,cleared:s.quests.map(q=>q.id)}))
        guildProgress=readGuildProgress(guildStory)
        guildQuest=undefined;extraHunt=undefined;extraOffer=undefined
        ui.selectMonster(m);switchTo('paused');await startHunt('retry')
      }
    }})
`+marker)
  }
}],server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
await server.listen()
let browser
try{
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  let clipRequests=0
  await page.route('**/audio/sfx/just-guard.wav',route=>++clipRequests===1?route.abort():route.continue())
  await page.route('https://*.supabase.co/**',route=>route.abort())
  await page.addInitScript(()=>localStorage.setItem('shiosai-quality','minimum'))
  await page.goto(server.resolvedUrls.local[0]+'?test&opponent=emperor-mr4-makua')
  await page.locator('[data-hunter=flare]').tap({timeout:35000})
  await page.locator('[data-cmd=deploy]').tap()
  await page.waitForFunction(()=>document.body.dataset.screen==='battle'&&window.huntTest?.battle?.flare,null,{timeout:40000})
  const first=await page.evaluate(async()=>{
    const {battle:b,fx}=huntTest, a=fx.audio
    await a.preparing
    const original=b.update.bind(b)
    b.update=()=>{}
    const def=(mode='just',attack={})=>{
      a.stopEffects()
      b.hp=100;b.stamina=80;b.immune=0;b.playerState='free';b.guard=mode!=='none';b.justGuardUntil=mode==='just'?b.elapsed+.1:-Infinity
      return b.resolvePlayerDamage({damage:38,knockdown:false,...attack},b.m,1)
    }
    const guard=()=>[...a.voices].find(x=>x.cue==='just-guard')
    const scheduled=[]
    const duckParam=a.worldSfx.gain, originalSet=duckParam.setValueAtTime.bind(duckParam)
    duckParam.setValueAtTime=(value,time)=>{scheduled.push(value);return originalSet(value,time)}
    a.stopEffects();b.hp=100;b.stamina=80;b.immune=0;b.guard=true;b.justGuardUntil=b.elapsed+.1
    b.start('flash');const cast=b.active
    cast.t=2.3-1/120;cast.done.add(91);cast.done.add(92)
    b.advance(cast,1/60)
    if(cast.result!=='perfect'||!a.isPlaying('crystal-burst')) throw Error('flash orb impact did not coincide with a real guard')
    const v=guard()
    if(!v||v.source.buffer!==a.guardFallback||a.buffers.has('just-guard')) throw Error('expected original fetch failure and live fallback')
    const rate=v.source.playbackRate.value
    // Run synchronously so the fallback's natural end does not race a virtualized audio clock.
    const crowd=[...a.buffers.keys()].filter(cue=>cue!=='just-guard'&&!cue.includes('-voice-'))
    for(const cue of crowd)a.play(cue,b.p)
    const stayed=guard()===v, duck=Math.min(...scheduled), peak=v.source.buffer.getChannelData(0).reduce((x,y)=>Math.max(x,Math.abs(y)),0)
    const normal=def('normal'), normalAudio=a.isPlaying('guard-hit')&&!guard()
    def('just',{unblockable:true})
    const unblockable=a.isPlaying('hit-player')&&!guard()
    a.setVolume('sfx',0);def()
    const muted=!guard()
    a.setVolume('sfx',75)
    a.stopEffects()
    duckParam.setValueAtTime=originalSet
    const reset=a.worldSfx.gain.value===1&&a.worldMusic.gain.value===1
    b.update=original
    return {rate,stayed,duck,peak,normal,normalAudio,unblockable,muted,reset}
  })
  assert.equal(first.rate,1)
  assert.ok(first.peak>.35 && first.duck<.8, JSON.stringify(first))
  for(const key of ['stayed','normalAudio','unblockable','muted','reset'])assert.ok(first[key],key)
  assert.equal(first.normal,'guarded')
  await page.waitForFunction(()=>huntTest.fx.audio.buffers.has('just-guard'))
  assert.equal(clipRequests,2)
  const fast=await page.evaluate(async()=>{
    const {fx}=huntTest, a=fx.audio, ctx=a.context
    a.stopEffects();await ctx.suspend()
    a.play('just-guard')
    // This resolves on supported/unlocked browsers; age bounds prevent a stale event.
    await a.guardResume
    const recovered=a.isPlaying('just-guard')
    a.stopEffects();await ctx.suspend()
    const resume=ctx.resume.bind(ctx)
    ctx.resume=()=>new Promise(resolve=>setTimeout(()=>resume().then(resolve),240))
    a.play('just-guard')
    await a.guardResume
    const stale=a.isPlaying('just-guard')
    ctx.resume=resume
    return {recovered,stale}
  })
  assert.deepEqual(fast,{recovered:true,stale:false})

  const roster=await page.evaluate(async()=>{
    const list=guardFixture.entries(), mk=list.find(m=>m.id==='emperor-mr4-makua')
    const {Vector3}=await import('/node_modules/three/build/three.module.js')
    const hunters=['greatsword','flare','reaper','prankster','sniper','naganotama','mimic','tachi']
    const players=[],monsters=[],summons=[], flags={normal:true,unblockable:true}
    function setup(b,mode='just'){
      b.hp=100;b.stamina=80;b.immune=0;b.playerState='free';b.guard=true
      b.justGuardUntil=mode==='just'?b.elapsed+.1:-Infinity
    }
    function capture(fx,run) {
      const a=fx.audio;a.stopEffects()
      const result=run()
      const voice=[...a.voices].find(x=>x.cue==='just-guard')
      return {result,guard:!!voice,original:voice?.source.buffer===a.buffers.get('just-guard'),normal:a.isPlaying('guard-hit')}
    }
    function check(b,fx,attacker=b){
      const report=(mode,payload={})=>capture(fx,()=>{
        setup(b,mode)
        return attacker.resolvePlayerDamage({damage:38,knockdown:false,...payload},b.m.clone().add(new Vector3(1,0,0)),1)
      })
      const yes=report('just'), ordinary=report('normal'), impossible=report('just',{unblockable:true})
      flags.normal&&=ordinary.result==='guarded'&&ordinary.normal&&!ordinary.guard
      flags.unblockable&&=impossible.result==='hit'&&!impossible.guard
      return yes.result==='guarded'&&yes.guard&&yes.original
    }
    for(const id of hunters){
      await guardFixture.start(id,mk)
      const {battle:b,fx}=huntTest
      if(!({greatsword:b.isGreatsword,flare:b.flare,reaper:b.reaper,prankster:b.prankster,sniper:b.sniper,naganotama:b.naganotama,mimic:b.mimic,tachi:b.tachi})[id])throw Error('wrong hunter '+id)
      players.push([id,check(b,fx)])
    }
    await guardFixture.start('greatsword',mk)
    const {battle:host,fx}=huntTest
    for(const config of list){
      const b=await guardFixture.load(config)
      b.reset()
      monsters.push([config.id,b.constructor.name,check(b,fx)])
      if(config.id==='earth-dark-flare')for(const [i,actor] of b.opponents.entries()){
        b.reset()
        b.stage=i?Math.ceil(i/2):0;b.member=i?(i-1)%2:0
        actor.stepAsOpponent(b,1/60,false)
        summons.push([actor.monster.data.id,check(b,fx,actor)])
      }
    }
    const wing=await guardFixture.load(list.find(m=>m.id==='revotenshi-variant'))
    wing.reset()
    const zero=capture(fx,()=>{setup(wing);return wing.wingPressure(wing.m,10)})
    const guardedWind=zero.result==='precise'&&zero.guard
    // Active summoned opponents forward hit resolution to their player host.
    const summoned=await guardFixture.load(list.find(m=>m.id==='kabamagia'))
    host.reset();summoned.reset();summoned.playerHost=host
    const routed=check(host,fx,summoned)
    await guardFixture.start('flare',guardFixture.relay())
    const relay=huntTest.battle
    relay.bossHp=1
    if(!relay.hitOpponent(relay.monster.parts[0],10000,false)&&!relay.outcome)relay.outcome='victory'
    return {players,monsters,summons,flags,guardedWind,routed}
  })
  assert.ok(roster.players.every(([,ok])=>ok),JSON.stringify(roster.players))
  assert.ok(roster.monsters.every(([, ,ok])=>ok),JSON.stringify(roster.monsters.filter(([, ,ok])=>!ok)))
  assert.ok(roster.flags.normal&&roster.flags.unblockable&&roster.guardedWind&&roster.routed,JSON.stringify(roster))
  assert.equal(roster.summons.length,7)
  assert.ok(roster.summons.every(([,ok])=>ok), JSON.stringify(roster.summons))
  await page.waitForFunction(()=>huntTest.progress()?.index===1&&document.body.dataset.screen==='battle',null,{timeout:20000})
  const relaySecond=await page.evaluate(()=>{
    const {battle:b,fx}=huntTest
    if(!b.flare)return false
    fx.audio.stopEffects()
    b.guard=true;b.justGuardUntil=b.elapsed+.1;b.immune=0;b.playerState='free'
    return b.resolvePlayerDamage({damage:35,knockdown:false},b.m,1)==='guarded'&&fx.audio.isPlaying('just-guard')
  })
  assert.equal(relaySecond,true)
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({first,fast,...roster,relaySecond},null,2))
}finally{await browser?.close();await server.close()}
