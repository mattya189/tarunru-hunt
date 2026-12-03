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
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword,greatswordCharge},
      {KabamagiaBattle},{kabamagia,attacks,ultimate},W,{FlareModel},{ReaperModel},{loadMeganesama},
      {sniper,sniperChargeTime},{naganotama},{playableHunters},{Vector3}]=await Promise.all(
      [...['monster-model','hunter','world','fields','effects','config','kabamagia/battle','kabamagia/config',
        'kabamagia/earth-waves','flare/model','reaper/model','mimic/meganesama','sniper/combat','naganotama/combat','rankings'].map(load),import('three')])
    const arena=new Arena(fieldFor(W.earthKabaWaves.fieldId))
    assert.equal(arena.data.name,'街中の川')
    await arena.prepare()
    for(const config of W.earthKabaMembers) {
      for(const key of Object.keys(kabamagia).filter(k=>k!=='hp'&&k!=='fieldId'))assert.equal(config[key],kabamagia[key])
    }
    const hunter=new HunterModel(),fx=new Effects()
    const models=await Promise.all(W.earthKabaMembers.map(m=>MonsterModel.load(m)))
    const foes=models.map(m=>new KabamagiaBattle(m,hunter,arena,fx,greatsword))
    const b=new W.EarthKabaWavesBattle(foes,hunter,arena,fx,greatsword)
    const quiet={updateGestures(){},cancelGestures(){},clearCombatBuffer(){},take:()=>false,has:()=>false,held:()=>false,
      movement:v=>{v.x=v.y=0},takeChargeRelease:()=>false,takeChargeCancel:()=>false}
    b.selectHunter(undefined,undefined,false,undefined,true)
    b.hp=67;b.remainingPotions=2;b.sniperChamberEmpty=true
    for(let wave=0;wave<3;wave++) {
      assert.equal(b.reticleTargets.length,wave+1)
      assert.equal(models.filter(m=>m.root.visible).length,wave+1)
      assert.equal(b.targetControlModels.length,wave+1)
      assert.ok(b.reticleTargets.every(m=>Math.hypot(m.root.position.x-b.p.x,m.root.position.z-b.p.z)>=8))
      for(const [i,m] of [...b.reticleTargets].entries()){
        b.strikeWithMagic(p=>p.distanceToSquared(m.parts[0].center)*100,10000)
        assert.equal(b.outcome,wave===2&&i===2?'victory':null)
      }
      if(wave===2)break
      const before=b.elapsed
      b.p.set(wave===0?20:-20,0,wave===0?20:-20);arena.resolve(b.p,.44)
      for(let i=0;i<58;i++)b.update(1/60,quiet,0)
      assert.ok(b.elapsed>before)
      assert.equal(b.hp,67)
      assert.equal(b.remainingPotions,2)
      assert.ok(b.sniperNeedsReload)
    }
    assert.equal(b.callout,'6体討伐完了')
    assert.match(b.statusNotice,/6\/6体討伐/)
    console.log('All wave transitions preserve HP, potions, timer, and independent targets.')
    if(!process.argv.includes('--waves-only')) {
      const [flare,reaper,summons]=await Promise.all([FlareModel.load(),ReaperModel.load(),loadMeganesama()])
      const overrides=JSON.parse(process.env.KABA_TUNE??'{}')
      const roster=process.env.KABA_HUNTER?[process.env.KABA_HUNTER]:playableHunters
      const rows=[]
      let refills=0
      const hit=b.resolvePlayerDamage.bind(b)
      if(!process.env.KABA_LIVE) b.resolvePlayerDamage=(...args)=>{
        const result=hit(...args)
        if(b.outcome==='failure'){b.outcome=null;b.hp=b.weapon.hp;refills++}
        return result
      }

      const hints={...attacks,leap:attacks.press,special:ultimate}
      const distance=(a,c)=>Math.hypot(a.x-c.x,a.z-c.z)
      for(const id of roster){
        if(overrides[id])W.kabaDamage[id]=overrides[id]
        b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined,id==='sniper',id==='naganotama')
        for(const seed of JSON.parse(process.env.KABA_SEEDS??'[123,456,789]')){
          let rnd=seed;Math.random=()=>((rnd=(Math.imul(rnd,1664525)+1013904223)>>>0)/4294967296)
          b.reset();b.p.x+=(seed%7-3)*.45
          let focus=foes[0],threat=focus
          const proxy=new Proxy(b,{get(target,key){
            if(key==='m')return focus.m
            if(key==='id')return threat.attackType==='spit'?'leap':threat.attackType
            if(key==='current')return undefined
            if(key==='rolling')return threat.phase==='active'
            if(key==='bossState'||key==='rage'||key==='bt')return threat[key]
            const value=Reflect.get(target,key,target)
            return typeof value==='function'?value.bind(target):value
          }})
          const bot=driver(proxy,id,{greatswordCharge,sniper,sniperChargeTime,ganmelAttacks:hints,ganmelRoll:{},naganotama},
            {distance:id==='naganotama'?3.0:7,useQuick:true})
          refills=0
          for(let i=0;i<60*190&&!b.outcome;i++) {
            const live=b.activeOpponents.filter(f=>!f.outcome)
            if(live.length) {
              focus=[...live].sort((a,c)=>(distance(b.p,a.m)+a.bossHp*.002)-(distance(b.p,c.m)+c.bossHp*.002))[0]
              b.selectLockTarget(focus.monster)
              threat=[...live].sort((a,c)=>danger(a)-danger(c))[0]
            }
            function danger(foe) {
              const gap=distance(b.p,foe.m)
              return (foe.bossState==='attack'?0:foe.bossState==='windup'?1:4)+(gap<5?gap*.1:gap*.2)
            }
            // Timing benchmark: retain hit reactions and stamina costs, but refill near lethal HP so each build completes.
            if(!process.env.KABA_LIVE&&b.hp<110){b.hp=b.weapon.hp;refills++}
            b.update(1/60,bot.next(0),0)
            fx.update(1/60,v=>v)
          }
          const row={id,seed,seconds:+b.elapsed.toFixed(1),hp:b.hp,outcome:b.outcome,refills,left:foes.filter(f=>f.outcome!=='victory').length}
          rows.push(row)
          console.log(JSON.stringify(row))
        }
      }
      if(!process.env.KABA_TUNE&&!process.env.KABA_LIVE&&!process.env.KABA_HUNTER){
        assert.ok(rows.every(r=>r.outcome==='victory'))
        const medians=roster.map(id=>{const times=rows.filter(r=>r.id===id).map(r=>r.seconds).sort((a,c)=>a-c);return times[Math.floor(times.length/2)]})
        assert.ok(medians.every(t=>Math.abs(t-100)<=13),'each hunter median stays near the 100-second target')
        assert.ok(Math.max(...medians)-Math.min(...medians)<=20,'the range of hunter medians stays bounded')
        console.log('Medians',medians)
      }
    }
} finally {await server.close()}
