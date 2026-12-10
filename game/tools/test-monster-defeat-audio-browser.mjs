// Run from game/: HUNT_PLAYWRIGHT=... HUNT_CHROMIUM=... node tools/test-monster-defeat-audio-browser.mjs
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({cacheDir:'/tmp/hunt-defeat-roster-vite', logLevel:'error',plugins:[{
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
  await page.route('https://*.supabase.co/**',route=>route.abort())
  await page.addInitScript(()=>localStorage.setItem('shiosai-quality','minimum'))
  // A pending defeat recording must not hold the opening of the next hunt.
  await page.addInitScript(()=>{
    const fetchClip=window.fetch.bind(window)
    let release
    const gate=new Promise(resolve=>{release=resolve})
    window.fetch=async (url,...args)=>{
      const response=await fetchClip(url,...args)
      if(String(url).endsWith('makua-voice-penguin-defeat.m4a')){
        window.releaseDefeat=release
        await gate
      }
      return response
    }
  })
  await page.goto(server.resolvedUrls.local[0]+'?test&opponent=emperor-mr4-makua')
  await page.locator('[data-hunter=flare]').tap({timeout:35000})
  await page.locator('[data-cmd=deploy]').tap()
  await page.waitForFunction(()=>document.body.dataset.screen==='battle'&&window.huntTest?.battle?.flare,null,{timeout:40000})
  await page.waitForFunction(()=>typeof window.releaseDefeat==='function')
  await page.evaluate(()=>window.releaseDefeat())
  const cases=await page.evaluate(()=>{
    const sample=['dokudoku','dos-pou-voice-boss','galdhand','ganmel','kouencho','kouper','makua','mascute',
      'momimomi','raven','raven-emperor','revotenshi','utsu','wraith']
    const available=guardFixture.entries()
    return sample.map(group=>{
      const wanted=available.find(monster=>{
        const id=monster.id
        return group==='raven'?id==='terracular-raven':
          group==='raven-emperor'?id.includes('raven-emperor')||id==='emperor-mr4-raven':
          group==='dos-pou-voice-boss'?id.includes('dos-pou')||id.includes('temple-paper'):
          group==='utsu'?id==='earth-utsumania':
          group==='revotenshi'?id==='revotenshi':
          group==='kouper'?id==='kouper-toiper':
          id.includes(group)
      })
      return [group,wanted?.id]
    })
  })
  const results=[]
  for(const [group,id] of cases) {
    assert.ok(id,group)
    const data=await page.evaluate(async({id,group})=>{
      const c=guardFixture.entries().find(m=>m.id===id)
      await guardFixture.start('flare',c)
      const {battle:b,fx}=huntTest
      const a=fx.audio, prefix=group+'-voice-'
      const match=cue=>cue.endsWith('-defeat')&&(group==='dos-pou-voice-boss'?cue.startsWith(group+'-'):cue.startsWith(prefix))
      const testFrame=()=>new Promise(r=>setTimeout(r,20))
      if(group!=='galdhand')a.stopEffects()
      const originals=new Map([...a.buffers].filter(([cue])=>match(cue)))
      // Bypass scripted HP floors only in the fixture, then use the actual lethal-hit path.
      b.preserveBossHealth=damage=>damage
      b.bossHp=1
      const damage=b.hitOpponent(b.monster.parts[0],10000,true)
      if(b.outcome!=='victory')return {damage,state:b.outcome,boss:b.constructor.name,available:[...originals.keys()]}
      let v
      const until=performance.now()+6500
      while(!v&&performance.now()<until) {
        v=[...a.voices].find(v=>match(v.cue))
        if(!v)await testFrame()
      }
      if(!v)return {damage,state:b.outcome,boss:b.constructor.name,available:[...originals.keys()]}
      const result={cue:v.cue,duration:v.source.buffer.duration,exact:v.source.buffer===a.buffers.get(v.cue),rate:v.source.playbackRate.value}
      return result
    },{id,group})
    assert.ok(data.exact&&data.rate===1,JSON.stringify({group,id,data}))
    results.push([id,data.cue,+data.duration.toFixed(2)])
  }
  const late=await page.evaluate(async()=>{
    const {fx}=huntTest, a=fx.audio
    a.stopEffects()
    const cue='kouencho-voice-defeat'
    const wait=ms=>new Promise(r=>setTimeout(r,ms))
    const actor=(await guardFixture.load(guardFixture.entries().find(m=>m.id==='earth-dark-flare'))).opponents
      .find(b=>b.constructor.name==='KouenchoBattle')
    a.buffers.delete(cue)
    const realFetch=window.fetch.bind(window)
    window.fetch=async(url,...args)=>{
      if(String(url).endsWith(cue+'.mp3'))await wait(1500)
      return realFetch(url,...args)
    }
    try{
      actor.preserveBossHealth=damage=>damage
      actor.bossHp=1
      actor.hitOpponent(actor.monster.parts[0],10000,true)
      if(actor.outcome!=='victory')throw Error('summoned bird did not reach the lethal-hit path')
      // Preserve a requested line despite an interruption such as a visibility change.
      const {fullMonsterVoices}=await import('/src/battle-audio.ts')
      a.stopEffects(...fullMonsterVoices)
      await wait(1100)
      if(!a.hasUnfinishedMonsterVoice())throw Error('defeat recording was discarded at one second')
      let source
      const end=performance.now()+5000
      while(!source&&performance.now()<end){
        source=[...a.voices].find(v=>v.cue===cue)?.source
        if(!source)await wait(20)
      }
      if(!source||source.buffer!==a.buffers.get(cue))throw Error('missing original summoned bird defeat audio')
      const finished=await Promise.race([
        new Promise(resolve=>source.addEventListener('ended',()=>resolve(true),{once:true})),
        wait((source.buffer.duration+1)*1000).then(()=>false),
      ])
      return {cue,finished}
    }finally{window.fetch=realFetch}
  })
  assert.ok(late.finished)
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({results,late}))
}finally{await browser?.close();await server.close()}
