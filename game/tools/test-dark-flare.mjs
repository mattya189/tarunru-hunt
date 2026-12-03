import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'vite'
import { driver } from './naganotama-driver.mjs'

const server=await createServer({server:{middlewareMode:true},optimizeDeps:{noDiscovery:true,include:[]}})
const origin='http://127.0.0.1:4199'
try {
    // Run the same game code and GLB rigs in Node. Stub only rendering and audio-facing DOM.
    const noop=()=>{}
    const gradient={addColorStop:noop}
    const context=new Proxy({}, {get:(o,k)=>o[k]??(String(k).startsWith('create')?()=>gradient:noop)})
    const node=()=>({style:{},classList:{add:noop,remove:noop},append:noop,appendChild:noop,remove:noop,getContext:()=>context,addEventListener:noop,removeEventListener:noop})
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
    const load=name=>server.ssrLoadModule('/src/'+name+'.ts')
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword,greatswordCharge},{Battle},
      D,C,{KabamagiaBattle},{VariantBattle},{KouenchoBattle},{StarfellBattle},{FlareModel},{ReaperModel},{loadMeganesama},
      {sniper,sniperChargeTime},{naganotama},{playableHunters},{guildStories,guildQuestAvailable},{Group}]=await Promise.all([
      ...['monster-model','hunter','world','fields','effects','config','battle','dark-flare/battle','dark-flare/config','kabamagia/battle',
        'revotenshi/variant-battle','kouencho/battle','starfell/battle','flare/model','reaper/model','mimic/meganesama','sniper/combat','naganotama/combat','rankings','guild'].map(load),import('three')])
    const arena=new Arena(fieldFor(C.darkFlare.fieldId))
    await arena.prepare()
    const models=await Promise.all([C.darkFlare,...C.darkFlareSummons].map(config=>MonsterModel.load(config)))
    const fx=new Effects(),hunter=new HunterModel()
    const args=[hunter,arena,fx,greatsword]
    const types=[D.DarkFlareBoss,KabamagiaBattle,D.SummonedPouBattle,VariantBattle,KouenchoBattle,StarfellBattle,Battle]
    const units=models.map((model,i)=>new types[i](model,...args))
    const [core,...foes]=units
    const effects=units.map(u=>u.effects??u.visuals?.root??u.warning??new Group())
    const b=new D.DarkFlareBattle(core,foes,effects,...args)
    const quiet={take:()=>false,has:()=>false,held:()=>false,updateGestures(){},cancelGestures(){},clearCombatBuffer(){},movement:v=>{v.x=v.y=0},takeChargeCancel:()=>false,takeChargeRelease:()=>false}
    const hit=(m,damage)=>b.strikeWithMagic(p=>p.distanceToSquared(m.parts[0].center)*100,damage)
    const story=guildStories[1],extra=story.quests.find(q=>q.id==='earth_invasion_009')
    assert.equal(guildQuestAvailable(extra,{rank:1,cleared:[]},story),false)
    assert.equal(guildQuestAvailable(extra,{rank:2,cleared:['earth_invasion_008']},story),true)
    for(let phase=1;phase<=3;phase++){
      hit(core.monster,10000)
      assert.equal(core.bossHp,C.darkFlare.hp*(1-phase*.25))
      b.update(1/60,quiet,0)
      assert.ok(core.barrier)
      assert.equal(b.reticleTargets.length,3)
      assert.deepEqual(b.reticleTargets.slice(1).map(m=>m.data.name),foes.slice((phase-1)*2,phase*2).map(m=>m.monster.data.name))
      hit(core.monster,500)
      assert.equal(core.bossHp,C.darkFlare.hp*(1-phase*.25))
      const [a,c]=b.reticleTargets.slice(1)
      hit(a,10000);b.update(1/60,quiet,0);assert.ok(core.barrier)
      hit(c,10000);b.update(1/60,quiet,0);assert.equal(core.barrier,false)
      assert.equal(core.rage,phase===3)
    }
    hit(core.monster,10000)
    assert.equal(b.outcome,'victory')
    console.log('Three exact HP gates, six summons, shield immunity, rage, and final victory verified.')
    if(!process.argv.includes('--phases-only')){
      const [flare,reaper,summons]=await Promise.all([FlareModel.load(),ReaperModel.load(),loadMeganesama()])
      Object.assign(C.darkFlareTuning.hunterDamage,JSON.parse(process.env.DARK_TUNE??'{}'))
      const roster=process.env.DARK_HUNTER?process.env.DARK_HUNTER.split(','):playableHunters
      const results=[]
      let refills=0
      const original=b.resolvePlayerDamage.bind(b)
      if(!process.env.DARK_LIVE)b.resolvePlayerDamage=(...args)=>{
        const result=original(...args)
        if(b.outcome==='failure'){b.outcome=null;b.hp=b.weapon.hp;refills++}
        return result
      }
      for(const id of roster){
        b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined,id==='sniper',id==='naganotama')
        for(const seed of JSON.parse(process.env.DARK_SEEDS??'[123,456,789]')){
          let rnd=seed;Math.random=()=>((rnd=(Math.imul(rnd,1664525)+1013904223)>>>0)/4294967296)
          b.reset();b.p.x+=(seed%7-3)*.35;refills=0
          let focus=core,threat=core
          const proxy=new Proxy(b,{get(target,key){
            if(key==='m')return id==='reaper'&&focus.monster.data.id==='pou-minion'?target.p.clone().lerp(focus.m,1.48):focus.m
            if(key==='bossState'||key==='bt'||key==='rage')return threat[key]
            if(key==='id')return threat===core&&core.active?.id==='flare'?'tremor':undefined
            if(key==='current')return undefined
            const value=Reflect.get(target,key,target)
            return typeof value==='function'?value.bind(target):value
          }})
          const bot=driver(proxy,id,{greatswordCharge,sniper,sniperChargeTime,ganmelAttacks:{tremor:{windup:1.5}},ganmelRoll:{},naganotama},
            {distance:id==='naganotama'?3:7,partial:id==='sniper'?.70:undefined,useQuick:true})
          for(let i=0;i<60*Number(process.env.DARK_LIMIT??250)&&!b.outcome;i++){
            const distance=m=>Math.hypot(m.m.x-b.p.x,m.m.z-b.p.z)
            const alive=b.activeOpponents.filter(m=>!m.outcome)
            const targets=alive.filter(m=>m!==core||!core.barrier)
            focus=[...targets].sort((a,c)=>distance(a)-distance(c))[0]??core
            threat=[...alive].filter(m=>['windup','attack'].includes(m.bossState)).sort((a,c)=>distance(a)-distance(c))[0]??focus
            b.selectLockTarget(focus.monster)
            const input=bot.next(0)
            if(id==='reaper'&&focus.monster.data.id==='pou-minion'&&b.playerState==='free'&&distance(focus)<3.1){
              const angle=Math.atan2(focus.m.x-b.p.x,focus.m.z-b.p.z)-b.playerYaw
              const aligned=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<.30
              let mark=!!b.activeReaperMark||b.elapsed>=b.reaper.markReadyAt
              b.update(1/60,{...input,take:k=>{
                if(k==='mark'&&mark){mark=false;return true}
                return (aligned||k!=='deathline')&&input.take(k)
              },has:k=>(aligned||k!=='attack')&&input.has(k)},0)
            }else b.update(1/60,input,0)
            fx.update(1/60,v=>v)
          }
          const row={id,seed,seconds:+b.elapsed.toFixed(1),hp:b.hp,outcome:b.outcome,refills,left:core.bossHp,summons:foes.filter(m=>m.outcome==='victory').length,remain:b.activeOpponents.filter(m=>!m.outcome).map(m=>[m.monster.data.name,m.bossHp,Math.round(m.m.distanceTo(b.p)*10)/10]),state:b.playerState}
          results.push(row);console.log(JSON.stringify(row))
        }
      }
      if(!process.env.DARK_TUNE&&!process.env.DARK_LIVE&&!process.env.DARK_HUNTER){
        assert.ok(results.every(r=>r.outcome==='victory'))
        const medians=roster.map(id=>{const t=results.filter(r=>r.id===id).map(r=>r.seconds).sort((a,c)=>a-c);return t[Math.floor(t.length/2)]})
        console.log('Medians:',medians)
      }
    }
}finally{await server.close()}
