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
      {GaldhandBattle},G,{FlareModel},{ReaperModel},{loadMeganesama},
      {sniper,sniperChargeTime},{naganotama},{playableHunters},{guildStories,keyCompletion,guildQuestAvailable}]=await Promise.all(
      ['monster-model','hunter','world','fields','effects','config','galdhand/battle',
        'galdhand/config','flare/model','reaper/model','mimic/meganesama','sniper/combat','naganotama/combat','rankings','guild'].map(load))
    const {galdhand,earthGaldhand,earthGaldhandTuning,moves}=G
    assert.equal(galdhand.hp,1120)
    for(const key of Object.keys(galdhand).filter(k=>k!=='id'&&k!=='hp'))assert.equal(galdhand[key],earthGaldhand[key])
    const story=guildStories[1],normal=story.quests.filter(q=>!q.emergency),quest=story.quests.find(q=>q.id==='earth_invasion_008')
    assert.equal(quest.hunt.monster,earthGaldhand)
    const progress=n=>({rank:1,cleared:normal.slice(0,n).map(q=>q.id)})
    assert.equal(keyCompletion(1,progress(0),story).total,4)
    assert.equal(keyCompletion(1,progress(0),guildStories[0]).total,2)
    assert.equal(guildQuestAvailable(quest,progress(3),story),false)
    assert.equal(guildQuestAvailable(quest,progress(4),story),true)
    assert.equal(guildQuestAvailable(quest,{rank:1,cleared:[...progress(3).cleared,normal[0].id]},story),false)
    const arena=new Arena(fieldFor(earthGaldhand.fieldId))
    assert.equal(arena.data.name,'街中の川')
    await arena.prepare()
    const [boss,flare,reaper,summons]=await Promise.all([MonsterModel.load(earthGaldhand),FlareModel.load(),ReaperModel.load(),loadMeganesama()])
    assert.ok(boss.root.getObjectByName('GaldhandCrystal'))
    const fx=new Effects(),b=new GaldhandBattle(boss,new HunterModel(),arena,fx,greatsword)
    const roster=process.env.GALD_HUNTER?[process.env.GALD_HUNTER]:playableHunters
    Object.assign(earthGaldhandTuning.hunterDamage,JSON.parse(process.env.GALD_TUNE??'{}'))
    const results=[]
    let refills=0
    const resolveDamage=b.resolvePlayerDamage.bind(b)
    if(!process.env.GALD_LIVE)b.resolvePlayerDamage=(...args)=>{
      const result=resolveDamage(...args)
      if(b.outcome==='failure'){b.outcome=null;b.hp=b.weapon.hp;refills++}
      return result
    }
    for(const id of roster){
      b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined,id==='sniper',id==='naganotama')
      for(const seed of JSON.parse(process.env.GALD_SEEDS??'[123,456,789]')){
        let rnd=seed;Math.random=()=>((rnd=(Math.imul(rnd,1664525)+1013904223)>>>0)/4294967296)
        b.reset();b.p.x+=(seed%7-3)*.22;b.selectLockTarget(boss);refills=0
        const bot=driver(b,id,{greatswordCharge,sniper,sniperChargeTime,ganmelAttacks:{},ganmelRoll:{},naganotama},
          {distance:id==='naganotama'?3:7,useQuick:true,partial:id==='sniper'?.65:undefined})
        let wasGuard=false
        for(let i=0;i<60*135&&!b.outcome;i++) {
          const base=bot.next(0),a=b.active,current=a&&moves[a.id].hits[a.hit]
          let rem=Infinity,targeted=false,unblockable=false
          const px=b.p.x-b.origin.x,pz=b.p.z-b.origin.z
          const lateral=px*b.side.x+pz*b.side.z
          if(current){
            rem=a.start+current.at-b.elapsed
            const along=px*b.laneDirection.x+pz*b.laneDirection.z
            const outer=a.id==='ultimate'&&a.hit===0
            targeted=along>-.45&&along<current.reach+.3&&Math.abs(Math.abs(lateral)-(outer?3:0))<current.width/2+.24
            unblockable=!!current.unblockable
          }
          const guard=targeted&&!unblockable&&rem<.155&&rem>-.02
          const escape=targeted&&unblockable&&rem<.34&&rem>-.03
          const dodge=escape&&rem<.11&&rem>.024
          let freshGuard=guard&&!wasGuard,freshDodge=dodge
          const protect=targeted&&rem<(id==='sniper'?.24:.52)&&rem>-.03
          const input={...base,
            take(k){
              if(k==='guard'){const yes=freshGuard;freshGuard=false;return yes}
              if(k==='dodge'){if(freshDodge){freshDodge=false;return true}return base.take(k)}
              return !protect&&base.take(k)
            },
            has(k){return !protect&&base.has(k)},
            held(k){return k==='guard'?guard:!protect&&base.held(k)},
            takeChargeCancel(){return protect&&b.playerState==='charge'},
            movement(v){
              if(escape){const sign=lateral<0?-1:1;v.x=-b.side.x*sign;v.y=-b.side.z*sign}
              else if(guard){v.x=0;v.y=0}
              else if(id==='sniper'&&targeted&&rem<.33&&rem>0){const sign=lateral<0?-1:1;v.x=-b.side.x*sign;v.y=-b.side.z*sign}
              else base.movement(v)
            },
          }
          b.update(1/60,input,0)
          fx.update(1/60,v=>v)
          wasGuard=guard
        }
        const row={id,seed,seconds:+b.elapsed.toFixed(1),hp:b.hp,outcome:b.outcome,refills,left:b.bossHp}
        results.push(row);console.log(JSON.stringify(row))
      }
    }
    if(!process.env.GALD_TUNE&&!process.env.GALD_LIVE&&!process.env.GALD_HUNTER){
      assert.ok(results.every(r=>r.outcome==='victory'))
      const values=roster.map(id=>{const t=results.filter(r=>r.id===id).map(r=>r.seconds).sort((a,c)=>a-c);return t[Math.floor(t.length/2)]})
      assert.ok(values.every(t=>Math.abs(t-earthGaldhandTuning.targetClearSeconds)<=7))
      assert.ok(Math.max(...values)-Math.min(...values)<=10)
      console.log('Controlled timing medians:',values)
    }
} finally {await server.close()}
