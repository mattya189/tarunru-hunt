import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

const headlessSimulation=process.argv.includes('--simulation-only')
const server=await createServer({server:{host:'127.0.0.1',port:4189,strictPort:true}})
if(!headlessSimulation) await server.listen()
const origin='http://127.0.0.1:4189'
let browser
try {
  if(!headlessSimulation) {
    const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
    browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
    if(!process.env.HUNT_BALANCE_ONLY) {
      const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
      const errors=[]
      page.on('pageerror',error=>errors.push(error.message))
      await page.route('https://*.supabase.co/**',route=>route.abort())
      await page.goto(origin+'/?test',{waitUntil:'domcontentloaded'})
      await page.locator('[data-cmd=quest-menu]').tap({timeout:45000})
      await page.locator('[data-cmd=normal-entry]').tap()
      await page.locator('[data-cmd=story-next]').tap()
      await page.locator('[data-story=earth-invasion]').tap()
      await page.locator('[data-guild-quest=earth_invasion_003]').tap()
      assert.match(await page.locator('#guild-info').innerText(),/オチメガネ1体/)
      await page.getByRole('button',{name:'依頼文',exact:true}).tap()
      assert.deepEqual(await page.locator('#guild-brief p').allTextContents(),['落ち武者的なものが暴れているとの情報を耳にした','なんか臭いから倒しに行く'])
      await page.locator('[data-cmd=start]').tap()
      await page.locator('[data-cmd=deploy]').tap()
      await page.locator('#hud').waitFor({state:'visible',timeout:45000})
      assert.equal(await page.locator('#boss-name').innerText(),'オチメガネ')
      assert.equal(await page.locator('#target-controls button').count(),1)
      assert.deepEqual(errors,[])
      await page.close()
    }
  }
  const simulation=async load=>{
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword},{WraithBattle},{wraith,earthWraith},{FlareModel},{ReaperModel},{loadMeganesama},G,{guildStories,guildQuestAvailable},{quests}]=await Promise.all(
      ['monster-model','hunter','world','fields','effects','config','wraith/battle','wraith/config','flare/model','reaper/model','mimic/meganesama','wraith/geometry','guild','quests'].map(n=>load('/src/'+n+'.ts')))
    const arena=new Arena(fieldFor(earthWraith.fieldId))
    await arena.prepare()
    const [eventBoss,boss,flare,reaper,summons]=await Promise.all([MonsterModel.load(wraith),MonsterModel.load(earthWraith),FlareModel.load(),ReaperModel.load(),loadMeganesama()])
    const battle=model=>new WraithBattle(model,new HunterModel(),arena,new Effects(),greatsword)
    const e=battle(eventBoss),b=battle(boss)
    const check=(ok,msg)=>{if(!ok)throw Error(msg)}
    const story=guildStories.find(s=>s.id==='earth-invasion')
    const quest=story.quests.find(q=>q.id==='earth_invasion_003')
    check(quest.title==='落ちたメガネ'&&quest.rank===1&&!quest.emergency&&quest.hunt.monster===earthWraith,'story quest routes to the tuned boss')
    check(quest.brief.join('\n')==='落ち武者的なものが暴れているとの情報を耳にした\nなんか臭いから倒しに行く','quest briefing')
    check(guildQuestAvailable(quest,{rank:1,cleared:[]},story)&&quest.hunt.targets.join()==='オチメガネ1体','available from the start, one target')
    check(quests.some(q=>q.event&&q.monster===wraith&&q.targets[0]===earthWraith.name),'event uses the new display name and original variant')
    for(const id of ['trail','pull','drop','thrust','ambush','claws','ultimate']) {
      for(const t of [e,b]) {t.reset(); t.addMist(t.m.clone()); t.start(id)}
      check(e.active.impact===b.active.impact,'equal windup: '+id)
      if(id==='thrust'||id==='pull') check(b.active.lanes[0].width>e.active.lanes[0].width,'larger warning and hit lane: '+id)
    }
    check(b.dropRadius===e.dropRadius*1.3&&b.sweepReach===e.sweepReach*1.08&&b.finishRadius===e.finishRadius*1.08,'story-only range')
    const origin=b.m.clone().set(0,0,0), safe=origin.clone().set(0,0,1), point=origin.clone().set(0,0,-12.5)
    check(!G.insideBurst(point,origin,safe,e.finishRadius)&&G.insideBurst(point,origin,safe,b.finishRadius)&&!G.insideBurst(point.negate(),origin,safe,b.finishRadius),'expanded blast preserves gap')
    const rng=Math.random,output=[]
    for(const id of ['greatsword','flare','reaper','prankster','mimic']) {
      b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined)
      for(const seed of [123,456,789]) {
        let seq=seed;Math.random=()=>((seq=(Math.imul(seq,1664525)+1013904223)>>>0)/4294967296)
        b.reset();b.selectLockTarget(boss);b.p.x+=(seed%7-3)*.16
        let oldGuard=false,guard=false,hold=false,x=0,z=0
        const keys=new Set(),input={updateGestures(){},cancelGestures(){},clearCombatBuffer(){keys.clear()},take:k=>keys.delete(k),has:k=>keys.has(k),
          held:k=>k==='guard'?guard:k==='charge'?hold:k==='attack'&&keys.has(k),movement:v=>{v.x=-x;v.y=-z},takeChargeCancel:()=>false,takeChargeRelease:()=>false}
        for(let i=0;i<60*150&&!b.outcome;i++) {
          keys.clear();guard=false;hold=false
          const a=b.active,rem=a?a.impact-(b.elapsed-a.at):Infinity,d=G.distance(b.p,b.m)
          const far=id==='flare'?4.0:id==='prankster'?3.4:id==='reaper'?1.7:1.65
          let goal=b.m.clone(),move=d>far,evade=false
          let danger=false,unblockable=false
          if(a&&a.phase!==99) {
            if(a.id==='drop') {danger=G.distance(b.p,a.anchor)<=b.dropRadius+.3;unblockable=true
              if(danger){goal=b.p.clone().add(G.facing(a.anchor,b.p).multiplyScalar(6));move=true}}
            else if(a.id==='ultimate'&&(a.phase===2||a.phase===3)) {
              danger=G.insideBurst(b.p,a.anchor,a.escape,b.finishRadius)||G.distance(b.p,a.anchor)<1
              if(danger){goal=a.anchor.clone().addScaledVector(a.escape,3);move=true}
            } else if(a.id==='claws'||a.id==='ambush'||a.id==='ultimate'&&a.phase===1) {
              const from=a.id==='claws'?a.origin:a.goal
              danger=G.insideSector(b.p,from,a.dir,b.sweepReach,1.28)
              if(danger&&id!=='mimic'){goal=b.p.clone().add(G.turn(a.dir,1.57*Math.sign(G.turn(a.dir,1.57).dot(b.p.clone().sub(from))||1)).multiplyScalar(4));move=true}
            } else if(a.lanes.length) {
              const l=a.lanes.find(l=>G.insideLane(b.p,l.origin,l.direction,l.length,l.width))
              if(l){danger=true;if(id!=='mimic'){goal=b.p.clone().add(G.turn(l.direction,1.57*Math.sign(G.turn(l.direction,1.57).dot(b.p.clone().sub(l.origin))||1)).multiplyScalar(4));move=true}}
            }
            if(danger) {
              if(id==='mimic'&&!unblockable&&!(a.id==='ultimate'&&a.phase>=2)) guard=rem<.17
              else if(rem<.14&&rem>.012){evade=true;move=true}
            }
          }
          const direction=G.facing(b.p,goal)
          x=move?direction.x:0;z=move?direction.z:0
          if(evade)keys.add('dodge')
          if(guard&&!oldGuard)keys.add('guard')
          if(b.hp<101&&b.canDrinkPotion&&(!a||a.phase===99||a.id==='trail'))keys.add('potion')
          if(!danger&&!guard&&(d<far+.8||b.playerState==='charge')) {
            const canCharge=!a||a.phase===99&&a.after-(b.elapsed-a.at)>(id==='greatsword'?1.22:.83)
            hold=b.pt<(id==='greatsword'?1.16:id==='mimic'?.8:.94)
            if(id==='mimic'&&b.mimic.canSummon(b.elapsed))keys.add('skill')
            else if(id==='prankster'&&!b.prankster.mark)keys.add('skill')
            if(id==='flare')keys.add(b.flare.energy>=75?'charge':'attack')
            else if(id==='reaper')keys.add(b.reaper.ready?'deathline':'attack')
            else keys.add(canCharge?'charge':'attack')
          }
          oldGuard=guard;b.update(1/60,input,0)
        }
        output.push({id,seed,result:b.outcome,seconds:+b.elapsed.toFixed(1),boss:b.bossHp,hp:b.hp})
      }
    }
    Math.random=rng
    return output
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
    const page=await browser.newPage()
    await page.route('**/wraith-qa',route=>route.fulfill({contentType:'text/html',body:'<main></main>'}))
    await page.goto(origin+'/wraith-qa')
    results=await page.evaluate(source=>Function('return ('+source+')')()(url=>import(url)),simulation.toString())
  }
  console.table(results)
  assert.ok(results.every(run=>run.result==='victory'&&run.seconds>=50&&run.seconds<=70),'all simulations finish near 60 seconds')
  const best=[...new Set(results.map(run=>run.id))].map(id=>Math.min(...results.filter(run=>run.id===id).map(run=>run.seconds)))
  assert.ok(Math.max(...best)-Math.min(...best)<=10,'best times are within ten seconds across all five characters')
} finally {
  await browser?.close()
  await server.close()
}
