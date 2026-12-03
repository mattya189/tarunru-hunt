import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

const headlessSimulation=process.argv.includes('--simulation-only')
const server=await createServer({server:{host:'127.0.0.1',port:4197,strictPort:true},optimizeDeps:{noDiscovery:true,include:[]}})
const origin='http://127.0.0.1:4197'
if(!headlessSimulation) await server.listen()
let browser
try {
  const simulation=async load=>{
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword},{StarfellBattle},S,{FlareModel},{ReaperModel},{loadMeganesama},G,{guildStories},{quests}]=await Promise.all(
      ['monster-model','hunter','world','fields','effects','config','starfell/battle','starfell/config','flare/model','reaper/model','mimic/meganesama','wraith/geometry','guild','quests'].map(n=>load('/src/'+n+'.ts')))
    const {tarunruVariant,earthTarunruVariant,moves}=S
    const check=(ok,message)=>{if(!ok)throw Error(message)}
    const story=guildStories.find(s=>s.id==='earth-invasion')
    check(story.quests.find(q=>q.id==='earth_invasion_005')?.hunt.monster===earthTarunruVariant,'guild routes to the story boss')
    check(quests.some(q=>q.event&&q.monster===tarunruVariant)&&tarunruVariant.hp===3550,'event HP and route stay intact')
    const {id:_storyId,hp:_storyHp,...storyStats}=earthTarunruVariant
    const {id:_eventId,hp:_eventHp,...eventStats}=tarunruVariant
    check(Object.keys(eventStats).every(key=>eventStats[key]===storyStats[key]),'all other monster settings match event')
    const arena=new Arena(fieldFor(earthTarunruVariant.fieldId))
    await arena.prepare()
    const [boss,flare,reaper,summons]=await Promise.all([MonsterModel.load(earthTarunruVariant),FlareModel.load(),ReaperModel.load(),loadMeganesama()])
    const b=new StarfellBattle(boss,new HunterModel(),arena,new Effects(),greatsword)
    const results=[],rng=Math.random
    for(const id of ['greatsword','flare','reaper','prankster','mimic']) {
      b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined)
      for(const seed of [123,456,789]) {
        let s=seed;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
        b.reset();b.selectLockTarget(boss);b.p.x+=(seed%7-3)*.18
        let guard=false,oldGuard=false,hold=false,cancel=false,x=0,z=0
        const keys=new Set(),input={updateGestures(){},cancelGestures(){},clearCombatBuffer(){keys.clear()},take:k=>keys.delete(k),has:k=>keys.has(k),
          held:k=>k==='guard'?guard:k==='charge'?hold:k==='attack'&&keys.has(k),movement:v=>{v.x=-x;v.y=-z},takeChargeCancel:()=>cancel,takeChargeRelease:()=>false}
        for(let i=0;i<60*150&&!b.outcome;i++) {
          keys.clear();guard=false;hold=false;cancel=false
          const move=b.activeMove,state=b.bossState,bt=b.bt,d=G.distance(b.p,b.m)
          const far=id==='flare'?5.2:id==='prankster'?4.2:1.65
          let direction=G.facing(b.p,b.m),moving=d>far,safe=true,escape=false
          let contact=Infinity,danger=false
          const wind=state==='windup',attack=state==='attack'
          if(move==='meteor'&&wind) {
            if(b.cageBroken) {
              direction=G.facing(b.p,b.seam.clone().sub(b.center).multiplyScalar(2.5).add(b.center));moving=true;escape=true
            } else moving=false
          } else if(move==='meteor'&&attack) {
            const radial=G.distance(b.p,b.center)
            contact=S.shockwave.delay+(radial-.3)/15.65-bt
            danger=radial<14&&contact>-.23
          } else if(move==='spin'&&(wind||attack)&&d<4.1) {
            const beat=wind?moves.spin.windup-bt+.09:bt<.30?.09-bt:b.spinCount===2?.73-bt:Infinity
            contact=beat
            danger=contact>-.21
          } else if(move==='rush'&&(wind||attack)) {
            contact=wind?moves.rush.windup-bt+Math.max(0,d-1.1)/18:Math.max(0,d-1.1)/18
            danger=d<12.5&&!b.hitCount
          } else if(move==='beam'&&(wind||attack)) {
            contact=wind?Math.max(0,moves.beam.windup-bt)+.05:.045
            danger=d<18&&!b.hitCount
          } else if((move==='volley'&&(wind||attack))||b.bolts.some(bolt=>bolt.life>0)) {
            const moment=(wind?moves.volley.windup-bt:0)+(wind?0:([0,.26,.72][b.shotsFired]??3)-bt)+d/25
            for(const bolt of b.bolts) {
              if(bolt.life>0) contact=Math.min(contact,G.distance(b.p,bolt.mesh.position)/25)
            }
            contact=Math.min(contact,moment)
            danger=contact<.64||move==='volley'&&wind
          }
          if(danger) {
            guard=contact<(move==='beam'?.20:.16)&&contact>-.25
            safe=false
          }
          if(escape) safe=false
          const room=move
            ? state==='recovery'?moves[move].recovery-bt+(b.rage?.25:.37)+.35:move==='meteor'&&wind?moves.meteor.windup-bt:0
            : Math.max(0,b.nextAttack-b.elapsed)+.35
          const commit=id==='greatsword'?.77:id==='mimic'?.72:id==='prankster'?.71:id==='reaper'?.75:.56
          if(move!=='meteor'||!wind) safe=safe&&room>commit
          cancel=!safe&&b.playerState==='charge'
          if(move==='volley'&&id!=='mimic'&&(wind||attack)&&d>2) {
            direction=G.turn(G.facing(b.p,b.m),Math.PI/2*(seed%2===0?1:-1));moving=true
          }
          x=moving?direction.x:0;z=moving?direction.z:0
          if(guard&&!oldGuard) keys.add('guard')
          if(b.hp<103&&b.canDrinkPotion&&room>1.37&&!danger)keys.add('potion')
          if(safe&&!guard&&(d<far+1||b.playerState==='charge'||move==='meteor'&&wind)) {
            const canCharge=room>(id==='greatsword'?1.95:1.50)&&move!=='meteor'
            hold=b.pt<(id==='greatsword'?1.16:id==='mimic'?.8:.94)
            if(id==='mimic'&&b.mimic.canSummon(b.elapsed)&&move!=='meteor'&&room>1.03)keys.add('skill')
            else if(id==='prankster'&&!b.prankster.mark&&move!=='meteor')keys.add('skill')
            if(id==='flare') keys.add(b.flare.energy>=75?'charge':'attack')
            else if(id==='reaper') keys.add(b.reaper.ready&&move!=='meteor'&&room>1.3?'deathline':'attack')
            else keys.add(canCharge?'charge':'attack')
          }
          oldGuard=guard
          b.update(1/60,input,0)
        }
        results.push({id,seed,result:b.outcome,seconds:+b.elapsed.toFixed(1),boss:b.bossHp,hp:b.hp})
      }
    }
    Math.random=rng
    return results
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
    await page.locator('[data-guild-quest=earth_invasion_005]').tap()
    assert.match(await page.locator('#guild-info').innerText(),/大都会の真ん中/)
    await page.getByRole('button',{name:'依頼文',exact:true}).tap()
    assert.deepEqual(await page.locator('#guild-brief p').allTextContents(),[
      '紫のゆるキャラ的なものが暴れているとの情報を耳にした',
      '短足にしてきて普通に害悪なので倒しに行きます',
    ])
    await page.locator('[data-cmd=start]').tap()
    await page.locator('[data-cmd=deploy]').tap()
    await page.locator('#hud').waitFor({state:'visible',timeout:90000})
    assert.equal(await page.locator('#boss-name').innerText(),'タルンルソルク亜種')
    assert.equal(await page.locator('#target-controls button').count(),1)
    assert.equal(await page.evaluate(()=>window.huntTest.battle.constructor.name),'StarfellBattle')
    assert.deepEqual(errors,[])
    console.log('Story quest can deploy in browser with the original Starfell controller.')
  }
  if(results) {
    console.table(results)
    assert.ok(results.every(run=>run.result==='victory'&&Math.abs(run.seconds-65)<=6),'all runs clear close to 65 seconds')
    const best=[...new Set(results.map(run=>run.id))].map(id=>Math.min(...results.filter(run=>run.id===id).map(run=>run.seconds)))
    assert.ok(Math.max(...best)-Math.min(...best)<=6,'best times across all five hunters stay close')
  }
} finally {
  await browser?.close()
  await server.close()
}
