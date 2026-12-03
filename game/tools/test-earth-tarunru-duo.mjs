import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

const headlessSimulation=process.argv.includes('--simulation-only')
const server=await createServer({server:{host:'127.0.0.1',port:4198,strictPort:true},optimizeDeps:{noDiscovery:true,include:[]}})
const origin='http://127.0.0.1:4198'
if(!headlessSimulation) await server.listen()
let browser
try {
  const simulation=async load=>{
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword,tidebeast},{Battle},T,{FlareModel},{ReaperModel},{loadMeganesama},G,{guildStories}]=await Promise.all(
      ['monster-model','hunter','world','fields','effects','config','battle','earth-tarunru-duo','flare/model','reaper/model','mimic/meganesama','wraith/geometry','guild'].map(n=>load('/src/'+n+'.ts')))
    const {earthTarunruMember,earthTarunruDuo,EarthTarunruDuoBattle,earthTarunruTuning}=T
    const check=(ok,message)=>{if(!ok)throw Error(message)}
    const story=guildStories.find(s=>s.id==='earth-invasion')
    const quest=story.quests.find(q=>q.id==='earth_invasion_001')
    check(quest.title==='かわいいプロレス'&&quest.hunt.monster===earthTarunruDuo,'keeps the existing quest slot')
    check(tidebeast.hp===1160&&Object.keys(tidebeast).every(key=>key==='hp'||earthTarunruMember[key]===tidebeast[key]),'original single-monster stats and motions unchanged')
    const arena=new Arena(fieldFor(earthTarunruDuo.fieldId))
    check(arena.data.name==='シネマワールド','reuses the existing cinema field')
    await arena.prepare()
    const [first,second,flare,reaper,summons]=await Promise.all([MonsterModel.load(earthTarunruMember),MonsterModel.load(earthTarunruMember),FlareModel.load(),ReaperModel.load(),loadMeganesama()])
    const hunter=new HunterModel(),fx=new Effects()
    const foes=[first,second].map(model=>new Battle(model,hunter,arena,fx,greatsword))
    const b=new EarthTarunruDuoBattle(foes,hunter,arena,fx,greatsword)
    const results=[],rng=Math.random
    for(const id of ['greatsword','flare','reaper','prankster','mimic']) {
      b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined)
      for(const seed of [123,456,789]) {
        let s=seed;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
        b.reset();b.p.x+=(seed%7-3)*.18
        b.selectLockTarget(first)
        let guard=false,oldGuard=false,hold=false,cancel=false,x=0,z=0
        const keys=new Set(),input={updateGestures(){},cancelGestures(){},clearCombatBuffer(){keys.clear()},take:k=>keys.delete(k),has:k=>keys.has(k),
          held:k=>k==='guard'?guard:k==='charge'?hold:k==='attack'&&keys.has(k),movement:v=>{v.x=-x;v.y=-z},takeChargeCancel:()=>cancel,takeChargeRelease:()=>false}
        for(let i=0;i<60*170&&!b.outcome;i++) {
          keys.clear();guard=false;hold=false;cancel=false
          const focus=id==='prankster'
            ? foes.filter(foe=>!foe.outcome).sort((a,c)=>(G.distance(a.m,b.p)+a.bossHp*.002)-(G.distance(c.m,b.p)+c.bossHp*.002))[0]
            : foes[0].outcome?foes[1]:foes[0]
          if(b.selectedLockTarget!==focus.monster)b.selectLockTarget(focus.monster)
          const d=G.distance(b.p,focus.m),far=id==='flare'?5.6:id==='prankster'?3.9:1.9
          let dir=G.facing(b.p,focus.m),moving=d>far,soon=Infinity,activeDanger=false,avoid=undefined
          const nearest=foes.filter(foe=>!foe.outcome).sort((a,c)=>G.distance(a.m,b.p)-G.distance(c.m,b.p))[0]
          for(const foe of foes) {
            if(foe.outcome)continue
            const state=foe.bossState,bt=foe.bt,a=foe.attack,range=G.distance(b.p,foe.m)
            const tempo=foe.rage?foe.monster.data.rage.tempo:1
            if(state==='windup'||state==='attack') {
              if(state==='attack'&&foe.attackHit) {soon=Math.min(soon,(a.active/tempo-bt)+a.recovery/tempo+.55);continue}
              const delay=state==='windup'?a.windup/tempo-bt:-bt
              if(range<9||a.id==='special')activeDanger=true
              if(id!=='mimic'&&delay<.45) {
                if((a.id==='swipe'||a.id==='spin')&&range<a.range+.55)
                  avoid=G.facing(foe.m,b.p)
                else if(a.id==='leap'&&foe.attackLocked&&G.distance(foe.target,b.p)<a.range+.45)
                  avoid=G.facing(foe.target,b.p)
                else if(a.id==='rush'&&foe.attackLocked&&range<10)
                  avoid=G.turn(foe.attackAim,Math.PI/2*(G.turn(foe.attackAim,Math.PI/2).dot(b.p.clone().sub(foe.m))>=0?1:-1))
              }
              if(a.id==='rush') {
                const arrival=Math.max(.024,(range-a.range+.08)/(14*tempo))
                if(range<13.5)soon=Math.min(soon,(state==='windup'?delay:0)+arrival)
              } else if(a.id==='leap') {
                const landing=foe.attackLocked?foe.target:b.p
                if(G.distance(b.p,landing)<a.range+.25)soon=Math.min(soon,delay+a.active/tempo*.94)
              } else if(a.id==='special') {
                const r=foe.rage?a.range:a.range-2,gap=foe.rage?.31:.48,count=foe.rage?3:2,total=a.active/tempo
                const speed=r/(total-gap*(count-1)-.105)
                const radial=G.distance(b.p,foe.attackLocked?foe.attackOrigin:foe.m)
                if(radial<r+.4) for(let j=0;j<count;j++){
                  const arrival=delay+.065+gap*j+Math.max(0,radial-.60)/speed
                  if(arrival>-.105)soon=Math.min(soon,arrival)
                }
              } else if(range<a.range+.35) soon=Math.min(soon,delay+a.active/tempo*(a.id==='spin'?.12:.22))
              else soon=Math.min(soon,Math.max(0,delay)+a.active/tempo+a.recovery/tempo+.55)
            } else if(state==='recovery')soon=Math.min(soon,Math.max(0,foe.recoveryDuration-bt)+.56/tempo)
            else if(state==='rage'||state==='search'||state==='fall'||state==='stagger'||state==='hit') {
              const length={rage:1.42,search:1.28,fall:2.8,stagger:1,hit:.24}[state]
              soon=Math.min(soon,Math.max(0,length-bt)+.55/tempo)
            } else soon=Math.min(soon,range>11?.98:.60/tempo)
          }
          guard=soon<(id==='mimic'?.18:.135)&&soon>-.20
          const commit=id==='flare'?.77:id==='prankster'?.81:id==='reaper'?.88:id==='mimic'?.86:.85
          if(id==='prankster'&&d<3&&soon<.55){
            avoid=G.turn(G.facing(focus.m,b.p),.72)
          }
          if(avoid){dir=avoid;moving=true}
          const retreat=b.stamina<25&&G.distance(nearest.m,b.p)<6.6
          if(retreat&&!avoid){dir=G.turn(G.facing(nearest.m,b.p),.64);moving=true}
          const safe=soon>(id==='prankster'?.64:commit)&&!retreat
          if(avoid&&id!=='mimic'&&soon<.105&&soon>.026&&b.stamina>27){
            keys.add('dodge')
            guard=false
          }
          if(oldGuard&&b.justGuardUntil===-Infinity&&b.immune>.17&&soon>.045)guard=false
          cancel=!safe&&b.playerState==='charge'&&soon<.26
          if(b.hp<72&&b.canDrinkPotion&&soon>1.30&&!activeDanger) keys.add('potion')
          else if(safe&&!guard&&(d<far+1.0||b.playerState==='charge')) {
            const canCharge=soon>(id==='greatsword'?2.12:1.60)
            hold=b.pt<(id==='greatsword'?1.16:id==='mimic'?.8:.94)
            if(id==='mimic'&&b.mimic.canSummon(b.elapsed)&&soon>.88)keys.add('skill')
            else if(id==='prankster'&&!b.prankster.mark&&soon>.94)keys.add('skill')
            if(id==='flare') keys.add(b.flare.energy>=75?'charge':'attack')
            else if(id==='reaper') keys.add(b.reaper.ready&&soon>1.35?'deathline':'attack')
            else keys.add(canCharge?'charge':'attack')
          }
          if(guard&&!oldGuard)keys.add('guard')
          if(guard)moving=false
          
          x=moving?dir.x:0;z=moving?dir.z:0
          oldGuard=guard
          // Keep the comparison running after lethal chip damage without removing reactions or stamina costs.
          if(b.hp<(id==='prankster'?58:46))b.hp=b.weapon.hp
          b.update(1/60,input,0)
        }
        results.push({id,seed,result:b.outcome,seconds:+b.elapsed.toFixed(1),boss:foes.reduce((n,f)=>n+f.bossHp,0),hp:b.hp})
      }
    }
    Math.random=rng
    return {runs:results,targetSeconds:earthTarunruTuning.targetClearSeconds}
  }
  let results
  if(headlessSimulation) {
    // Run the same game code and GLB rigs in Node. Stub only rendering and audio-facing DOM.
    const noop=()=>{}
    const gradient={addColorStop:noop}
    const context=new Proxy({}, {get:(o,k)=>o[k]??(String(k).startsWith('create')?()=>gradient:noop)})
    const node=()=>({style:{},classList:{add:noop,remove:noop},append:noop,appendChild:noop,remove:noop,getContext:()=>context})
    globalThis.document={querySelector:node,createElement:node,createElementNS:node}
    globalThis.self=globalThis
    globalThis.Worker=class {
      postMessage(message) {if(!Array.isArray(message))return;const [data]=message;queueMicrotask(()=>this.onmessage({data:Uint8Array.from(gunzipSync(data))}))}
      terminate() {}
    }
    globalThis.ProgressEvent=class ProgressEvent extends Event { constructor(type,detail){super(type);Object.assign(this,detail)} }
    globalThis.createImageBitmap=async()=>({width:1,height:1,close:noop})
    const fetchNative=globalThis.fetch
    globalThis.Request=class extends Request {constructor(url,...rest){super(typeof url==='string'&&url.startsWith('/')?new URL(url,origin):url,...rest)}}
    globalThis.fetch=async(resource,options)=>{
      const url=new URL(resource.url??resource,origin)
      if(url.origin!==origin) return fetchNative(resource,options)
      try {return new Response(await readFile(resolve('public','.'+url.pathname)))}
      catch {return new Response('',{status:404})}
    }
    results=await simulation(url=>server.ssrLoadModule(url))
  } else {
    const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
    browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']})
    const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('https://*.supabase.co/**',route=>route.abort())
    await page.goto(origin+'/?test',{waitUntil:'domcontentloaded'})
    await page.locator('[data-cmd=quest-menu]').tap({timeout:45000})
    await page.locator('[data-cmd=normal-entry]').tap()
    await page.locator('[data-cmd=story-next]').tap()
    await page.locator('[data-story=earth-invasion]').tap()
    await page.locator('[data-guild-quest=earth_invasion_001]').tap()
    assert.match(await page.locator('#guild-info').innerText(),/シネマワールド/)
    await page.getByRole('button',{name:'依頼文',exact:true}).tap()
    assert.deepEqual(await page.locator('#guild-brief p').allTextContents(),[
      'ゆるキャラっぽいキャラ同士がプロレスしてるとの情報を耳にした',
      'このままだと、うるさいので倒す',
    ])
    await page.locator('[data-cmd=start]').tap()
    await page.locator('[data-cmd=deploy]').tap()
    await page.locator('#hud').waitFor({state:'visible',timeout:90000})
    assert.equal(await page.locator('#boss-name').innerText(),'タルンルソルク')
    assert.equal(await page.locator('#target-controls button').count(),2)
    assert.equal(await page.evaluate(()=>window.huntTest.battle.constructor.name),'EarthTarunruDuoBattle')
    const ending=await page.evaluate(async()=>{
      const {tidebeast}=await import('/src/config.ts')
      const b=window.huntTest.battle
      const [left,right]=b.sceneModels
      const check=(ok,message)=>{if(!ok)throw Error(message)}
      check(b.field.data.id==='FIELD_006','original cinema field ID')
      check(b.opponents.every(foe=>foe.monster.data.attacks===tidebeast.attacks&&foe.monster.data.motions===tidebeast.motions),'original timings and motions')
      check(b.primaryBossHealth.hp===b.secondaryBossHealth.hp,'both targets have equal full HP at deploy')
      const kill=model=>b.strikeWithMagic(part=>part.distanceToSquared(model.parts[0].center)*25,10000)
      kill(left)
      check(!b.outcome&&b.reticleTargets.length===1&&b.reticleTargets[0]===right,'the first kill does not clear the hunt')
      kill(right)
      return b.outcome
    })
    assert.equal(ending,'victory')
    assert.deepEqual(errors,[])
    console.log('Browser verified the updated briefing, original Cinema World field, and two independent targets.')
  }
  if(results) {
    const {runs,targetSeconds}=results
    console.table(runs)
    assert.ok(runs.every(run=>run.result==='victory'),'each controlled run clears both enemies')
    const medians=Object.fromEntries([...new Set(runs.map(run=>run.id))].map(id=>{
      const times=runs.filter(run=>run.id===id).map(run=>run.seconds).sort((a,b)=>a-b)
      return [id,times[Math.floor(times.length/2)]]
    }))
    const values=Object.values(medians)
    assert.ok(values.every(t=>Math.abs(t-targetSeconds)<=8),'all hunter medians are close to the target')
    assert.ok(Math.max(...values)-Math.min(...values)<=10,'hunter medians are close to each other')
    console.log('Controlled simulation medians:',medians)
  }
} finally {
  await browser?.close()
  await server.close()
}
