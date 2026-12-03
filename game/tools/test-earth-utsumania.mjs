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
      {UtsumaniaBattle},U,{FlareModel},{ReaperModel},{loadMeganesama},
      {sniper,sniperChargeTime},{naganotama},{playableHunters},{Vector3}]=await Promise.all(
      [...['monster-model','hunter','world','fields','effects','config','utsumania/battle',
        'utsumania/config','flare/model','reaper/model','mimic/meganesama','sniper/combat','naganotama/combat','rankings'].map(load),import('three')])
    const {utsumania,earthUtsumania,dollData,earthCurseTuning,moves}=U
    const arena=new Arena(fieldFor(earthUtsumania.fieldId))
    assert.equal(arena.data.name,'街中の川')
    await arena.prepare()
    assert.equal(utsumania.hp,1500)
    for(const key of Object.keys(utsumania).filter(k=>k!=='id'&&k!=='hp'))assert.equal(utsumania[key],earthUtsumania[key])
    const make=async spec=>{
      const [boss,...dolls]=await Promise.all([MonsterModel.load(spec),MonsterModel.load(dollData),MonsterModel.load(dollData)])
      const fx=new Effects(),b=new UtsumaniaBattle(boss,new HunterModel(),arena,fx,greatsword)
      b.attach(dolls)
      return {b,boss,fx}
    }
    const {b,boss,fx}=await make(earthUtsumania)
    const event=(await make(utsumania)).b
    const prepareThread=(battle,withDoll)=>{
      battle.reset()
      if(withDoll){
        const doll=battle.dolls[0]
        doll.hp=100;doll.end=20;doll.shot=20
        doll.model.root.position.set(2,0,1)
      }
      battle.start('thread')
      battle.elapsed=.3
      battle.advance(battle.active,1/60)
      assert.equal(battle.attackDamageMultiplier,1,'no buff during the windup')
      battle.elapsed=1.01
      battle.advance(battle.active,1/60)
    }
    prepareThread(event,true);assert.equal(event.attackDamageMultiplier,1)
    prepareThread(b,false);assert.equal(b.attackDamageMultiplier,1)
    prepareThread(b,true);assert.equal(b.attackDamageMultiplier,1.25)
    assert.match(b.statusNotice,/8秒/)
    b.rage=true;assert.equal(b.attackDamageMultiplier,1.15*1.25)
    b.elapsed=9.02;assert.equal(b.attackDamageMultiplier,1.15)
    prepareThread(b,true);b.reset();assert.equal(b.attackDamageMultiplier,1)
    console.log('Verified thread buff activation, duration, reset, and isolation from event.')
    if(!process.argv.includes('--buff-only')){
      const [flare,reaper,summons]=await Promise.all([FlareModel.load(),ReaperModel.load(),loadMeganesama()])
      const roster=process.env.UTSU_HUNTER?[process.env.UTSU_HUNTER]:playableHunters
      Object.assign(earthCurseTuning.hunterDamage,JSON.parse(process.env.UTSU_TUNE??'{}'))
      const results=[]
      let refills=0
      const hit=b.resolvePlayerDamage.bind(b)
      if(!process.env.UTSU_LIVE)b.resolvePlayerDamage=(...args)=>{
        const result=hit(...args)
        if(b.outcome==='failure'){b.outcome=null;b.hp=b.weapon.hp;refills++}
        return result
      }
      for(const id of roster){
        b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined,id==='sniper',id==='naganotama')
        for(const seed of JSON.parse(process.env.UTSU_SEEDS??'[123,456,789]')){
          let rnd=seed;Math.random=()=>((rnd=(Math.imul(rnd,1664525)+1013904223)>>>0)/4294967296)
          b.reset();b.p.x+=(seed%7-3)*.15;refills=0
          let focus=boss
          const proxy=new Proxy(b,{get(target,key){
            if(key==='m')return focus.root.position
            if(key==='id')return !target.active?.opened?target.active?.id:undefined
            if(key==='bt')return target.active?target.elapsed-target.active.start:target.bt
            if(key==='current')return undefined
            const value=Reflect.get(target,key,target)
            return typeof value==='function'?value.bind(target):value
          }})
          const hints=Object.fromEntries(Object.entries(moves).map(([key,def])=>[key,{...def,windup:def.wind}]))
          const bot=driver(proxy,id,{greatswordCharge,sniper,sniperChargeTime,ganmelAttacks:hints,ganmelRoll:{},naganotama},{distance:id==='naganotama'?3:7,useQuick:true})
          for(let i=0;i<60*165&&!b.outcome;i++){
            const doll=b.dolls.filter(d=>d.hp).sort((a,c)=>b.p.distanceToSquared(a.model.root.position)-b.p.distanceToSquared(c.model.root.position))[0]
            focus=doll?.model??boss
            b.selectLockTarget(focus)
            const input=bot.next(0),a=b.active
            let goal
            if(a?.id==='surge'&&!a.opened){
              goal=[...b.safe].sort((u,v)=>b.p.distanceToSquared(u)-b.p.distanceToSquared(v))[0]
            } else if(a?.id==='leave'&&!a.opened&&b.p.distanceTo(b.m)<(b.rage?8.8:7.8)){
              goal=b.p.clone().sub(b.m).setY(0).normalize().multiplyScalar(12).add(b.m)
            }
            if(goal&&b.p.distanceTo(goal)>1.45){
              const direction=goal.clone().sub(b.p).setY(0).normalize()
              if(!b.field.blocksGround(b.p.x+direction.x*.5,b.p.z+direction.z*.5,.45)){
                input.clearCombatBuffer()
                // Walk into a safe circle rather than launching another attack.
                b.update(1/60,{...input,held:k=>k==='guard'&&input.held(k),movement:v=>{v.x=-direction.x;v.y=-direction.z}},0)
              }else b.update(1/60,input,0)
            }else b.update(1/60,input,0)
            fx.update(1/60,v=>v)
          }
          const row={id,seed,seconds:+b.elapsed.toFixed(1),hp:b.hp,outcome:b.outcome,refills,left:b.bossHp}
          results.push(row);console.log(JSON.stringify(row))
        }
      }
      if(!process.env.UTSU_TUNE&&!process.env.UTSU_LIVE&&!process.env.UTSU_HUNTER){
        assert.ok(results.every(r=>r.outcome==='victory'))
        const values=roster.map(id=>{const t=results.filter(r=>r.id===id).map(r=>r.seconds).sort((a,c)=>a-c);return t[Math.floor(t.length/2)]})
        assert.ok(values.every(t=>Math.abs(t-earthCurseTuning.targetClearSeconds)<=8))
        assert.ok(Math.max(...values)-Math.min(...values)<=10)
        console.log('Controlled timing medians:',values)
      }
    }
} finally {await server.close()}
