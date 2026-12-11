import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']})
const url=process.env.GAME_URL??'http://127.0.0.1:5173'
const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true})
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
page.on('console',m=>{if(m.type()==='error'&&m.text().includes('THREE.WebGLProgram')){errors.push(m.text());console.error(m.text())}})
await page.goto(url+'/tools/weather-preview.html',{waitUntil:'domcontentloaded'})
await page.waitForFunction(()=>!!window.weatherDemo,{timeout:60000})
try{
  const data=await page.evaluate(async()=>{
    const demo=window.weatherDemo, scene=demo.scene
    const {weatherStats,weatherKinds,weatherDefinitions,weatherKind,WEATHER_FIELDS}=await import('/src/investigation/weather/definitions.ts')
    const {attachWeather}=await import('/src/investigation/weather/runtime.ts')
    const {applyQuestWeather,weatherRegistry}=await import('/src/investigation/weather/stage5.ts')
    const {createGenerator}=await import('/src/investigation/quest-generation/generator.ts')
    const {registered}=await import('/src/investigation/quest-generation/anomalies.ts')
    const assert=(p,msg)=>{if(!p)throw Error(msg)}
    const b=()=>demo.b, w=()=>demo.w().snapshot()
    const spin=(predicate,label,n=2450)=>{
      for(let i=0;i<n;i++){if(predicate(w()))return true;demo.tick(1,true)}
      if(label)throw Error(label+' | '+JSON.stringify(w()))
      return false
    }
    const advance=(stage,label)=>spin(v=>v.stage===stage,label)
    const waitStrike=(left,label)=>spin(v=>v.stage===1&&v.strikeAt-v.time<left,label)
    const center=(i=0)=>demo.warp(...w().zones[i])
    const run={}
    for(const kind of weatherKinds){
      const def=weatherDefinitions[kind]
      run[kind]=[20,100,500,1000,1001].map(l=>weatherStats(kind,l,3,true))
      assert(JSON.stringify(run[kind][3])===JSON.stringify(run[kind][4]),kind+' cap')
      if(def.unlock>20){
        let refused=false
        try{weatherStats(kind,20,1)}catch{refused=true}
        assert(refused,kind+' level gate')
      }
    }
    const matrix={}
    for(const id of WEATHER_FIELDS){
      await demo.field(id)
      matrix[id]={}
      for(const kind of weatherKinds){
        demo.reset(kind)
        const found=spin(s=>s.stage===2,false,1500)
        if(!found){matrix[id][kind]={ready:false};continue}
        const snap=w(),{arena,baseline}=demo
        if(snap.radius){
          assert(snap.zones.length>0,id+' '+kind+' no footprint')
          assert(snap.zones.length*Math.PI*snap.radius**2<=snap.playableArea*(kind==='frost'?.25:.35),id+' invalid covered area')
          const [sx,sz]=arena.data.playerSpawn
          snap.zones.forEach(([x,z],i)=>{
            assert(arena.edgeDistance(x,z)>=snap.radius+1.25,id+' zone outside field')
            assert(Math.hypot(x-sx,z-sz)>=snap.radius+.68,id+' danger on spawn')
            for(let j=i+1;j<snap.zones.length;j++)assert(Math.hypot(x-snap.zones[j][0],z-snap.zones[j][1])>=snap.radius*2+2.79,id+' overlapping discs')
          })
        }
        demo.paint()
        const active=demo.renderer.info.render.calls
        const fogOK=kind!=='fog'||scene.fog!==baseline.baseFog
        b().clearWeather()
        demo.paint()
        const added=active-demo.renderer.info.render.calls
        assert(fogOK&&scene.fog===baseline.baseFog&&scene.background===baseline.baseBackground&&arena.sun.color.getHex()===baseline.baseSunColor,id+' '+kind+' restore')
        assert(added<=5,id+' '+kind+' over draw budget')
        matrix[id][kind]={ready:true,zones:snap.zones.length,radius:+snap.radius.toFixed(2),covered:+(snap.zones.length*Math.PI*snap.radius**2/(snap.playableArea||1)).toFixed(3),draw:added}
      }
    }
    await demo.field('FIELD_001')
    const damageChecks={}
    for(const kind of ['thunder','meteors']){
      damageChecks[kind]={}
      for(const mode of ['open','guard','just','evade','outside']){
        demo.reset(kind);advance(1,kind+' forecast')
        if(mode==='outside')demo.warp(0,7.7)
        else center()
        if(mode==='guard')demo.key('KeyL',true)
        if(mode==='just'){waitStrike(.035,kind+' just window');demo.key('KeyL',true)}
        if(mode==='evade'){waitStrike(.095,kind+' evade window');demo.key('Space',true)}
        const before=b().hp
        advance(2,kind+' strike '+mode)
        demo.key('KeyL',false);demo.key('Space',false)
        const take=before-b().hp
        damageChecks[kind][mode]=take
        const expected=weatherStats(kind,1000,3).damage
        if(mode==='open'||kind==='meteors'&&['guard','just'].includes(mode))assert(take===expected,kind+' '+mode+': '+take)
        if(mode==='evade'||mode==='outside')assert(take===0,kind+' '+mode+': '+take)
        if(kind==='thunder'&&mode==='guard')assert(take>0&&take<expected,'lightning guard chip')
        if(kind==='thunder'&&mode==='just')assert(take===3,'lightning JG expected 3 chip, got '+take)
      }
    }
    demo.reset('rain')
    spin(s=>s.zones.length>0,'dry pools')
    center();const dry=b().hp
    demo.tick(90,true)
    assert(dry===b().hp,'dry pool hurt the player')
    advance(1,'rain charge'); const charged=w().phase.indexOf(1)
    const locked=JSON.stringify(w().zones)
    advance(2,'rain electric');center(charged)
    assert(JSON.stringify(w().zones)===locked,'rain moved target after warning')
    const hp=b().hp
    demo.tick(248,true)
    assert(hp-b().hp===20,'rain must tick four times: '+(hp-b().hp))
    advance(0,'rain discharge')
    assert(w().phase.every(x=>x===0),'rain did not return to dry')
    demo.reset('heat');advance(2,'heat active');center()
    demo.key('KeyL',true);const hpHeat=b().hp
    demo.tick(122,true)
    assert(hpHeat-b().hp===10,'unguardable heat '+(hpHeat-b().hp))
    demo.warp(0,7.9);const outHeat=b().hp
    demo.tick(120,true);demo.key('KeyL',false)
    assert(outHeat===b().hp,'heat hurt after leaving')
    demo.reset('frost');advance(2,'frost active');assert(w().zones.length>=3,'ice patches')
    center(1);demo.key('KeyD',true);demo.tick(8,true);demo.key('KeyD',false)
    const x=b().p.x,z=b().p.z;demo.tick(9,true)
    assert(Math.hypot(x-b().p.x,z-b().p.z)>.05,'ice slide absent')
    demo.warp(0,7.7)
    const ox=b().p.x,oz=b().p.z;demo.tick(9,true)
    assert(Math.hypot(ox-b().p.x,oz-b().p.z)<.002,'dry ground slides')
    demo.reset('gale');advance(2,'gale active');demo.warp(0,7.9)
    const gx=b().p.x,gz=b().p.z;demo.tick(44,true)
    assert(Math.hypot(gx-b().p.x,gz-b().p.z)>.4,'gale did not move at spawn zone')
    demo.key('KeyL',true);demo.tick(1,true);const bx=b().p.x,bz=b().p.z;demo.tick(15,true);demo.key('KeyL',false)
    assert(Math.hypot(bx-b().p.x,bz-b().p.z)<.005,'gale moved guarding hunter')
    demo.reset('meteors');waitStrike(.085,'protected attack')
    const timing=w().strikeAt,places=JSON.stringify(w().zones)
    b().beginAttack(b().monster.data.attacks.special);demo.tick(11)
    assert(w().strikeAt>timing && w().hits===0 && JSON.stringify(w().zones)===places,'native ultimate did not delay fixed meteor zones')
    demo.reset('fog');advance(2,'fog')
    const fog=scene.fog;demo.tick(1250,true);assert(scene.fog===fog,'fog not persistent')
    const beforePause=JSON.stringify(w());demo.paint();demo.paint()
    assert(JSON.stringify(w())===beforePause,'draw-only time advanced weather')
    b().outcome='failure';demo.tick()
    assert(scene.fog===demo.baseline.baseFog&&!scene.getObjectByName('InvestigationWeather'),'failure lifecycle')

    const groupDamage={}
    for(const count of [2,3]){
      demo.solo()
      const opponents=await demo.group(count)
      demo.attach('red-moon',1000,count)
      advance(2,'group moon')
      const boosted=demo.w().monsterMultiplier, actual=[]
      b().hp=200
      for(const a of opponents){
        a.bossState='idle'
        const hp=b().hp
        a.resolvePlayerDamage({damage:40,knockdown:false,lightReaction:{stun:0,immunity:0}},a.m,1)
        actual.push(hp-b().hp)
      }
      assert(actual.length===count&&actual.every((x,i)=>x===Math.round(40*boosted*b().opponentThreatScale(opponents[i]))),'moon double-scaling in group: '+actual)
      groupDamage[count]=actual
      b().clearWeather()
    }
    demo.solo()
    const {FlareModel}=await import('/src/flare/model.ts')
    const {ReaperModel}=await import('/src/reaper/model.ts')
    const {loadMeganesama}=await import('/src/mimic/meganesama.ts')
    const [flare,reaper,megane]=await Promise.all([FlareModel.load(true),ReaperModel.load(),loadMeganesama(),b().hunter.prepareSniper(),b().hunter.prepareTachi()])
    const roster=[['greatsword',[]],['flare',[flare]],['reaper',[undefined,reaper]],['prankster',[undefined,undefined,true]],['mimic',[undefined,undefined,false,megane]],
      ['sniper',[undefined,undefined,false,undefined,true]],['naganotama',[undefined,undefined,false,undefined,false,true]],['tachi',[undefined,undefined,false,undefined,false,false,true]]]
    for(const [name,args] of roster){
      b().selectHunter(...args);demo.reset('thunder');advance(1,name+' warning')
      demo.warp(...demo.arena.data.playerSpawn);const hp=b().hp;advance(2,name+' retreat')
      assert(b().hp===hp,name+' safe zone')
      demo.reset('frost');advance(2,name+' frost');demo.warp(...demo.arena.data.playerSpawn)
      const x=b().p.x;demo.key('KeyD',true);demo.tick(10,true);demo.key('KeyD',false)
      assert(Math.abs(x-b().p.x)>.05,name+' input failed away from ice')
    }
    b().selectHunter()
    const rejected=[]
    for(const id of ['momimomi_g','utsumania','kouencho']){
      const data=b().monster.data, saved=data.id;data.id=id
      try{attachWeather({kind:'heat',level:1000,strength:3,seed:'reserved',targetCount:1,battle:b(),arena:demo.arena,scene})}
      catch{rejected.push(id)}finally{data.id=saved}
    }
    assert(rejected.length===3,'unreviewed encounter installed')
    const approved=registered(weatherRegistry)
    const generator=createGenerator({registry:weatherRegistry}), found=new Set()
    let last=null
    if(approved.length)for(let i=0;i<4000&&found.size<approved.length;i++){
      const q=generator.generate({level:1000,reachedLevel:1000,seed:'weather2-'+i})
      assert(q.anomalies.length<=1,'weather overlap')
      for(const a of q.anomalies){
        assert(q.targetIds.every(id=>id==='monster001'),'unsafe roster drawn')
        assert(q.targetCount===1||a.id==='field-weather-red-moon','unsafe group drawn')
        found.add(a.id);last=q
      }
    }
    assert(found.size===approved.length,'approved weather missing from generator')
    if(last&&last.targetCount===1){
      await demo.field(last.fieldId);b().reset()
      assert(applyQuestWeather(last,{arena:demo.arena,battle:b(),scene},true)?.kind===weatherKind(last.anomalies[0].id),'production runtime install')
      b().clearWeather()
    }
    const perf={}
    for(const kind of ['rain','frost','meteors']){
      const pair={}
      for(const on of [false,true]){
        demo.reset(kind);advance(2,kind+' perf setup')
        if(!on)b().clearWeather()
        const gl=demo.renderer.getContext(), samples=[]
        for(let i=0;i<25;i++){
          const t=performance.now();demo.paint();gl.finish()
          if(i>=5)samples.push(performance.now()-t)
        }
        samples.sort((a,b)=>a-b);pair[on?'weather':'baseline']={p50:+samples[9].toFixed(1),p95:+samples[18].toFixed(1)}
      }
      perf[kind]=pair
    }
    const old=demo.renderer.info.memory.geometries
    for(let i=0;i<8;i++){demo.reset('fog');demo.tick(3,true);demo.paint();b().clearWeather()}
    demo.paint()
    assert(demo.renderer.info.memory.geometries<=old+1,'GPU geometry grew after repeated weather cleanup')
    return {matrix,strength:run,damageChecks,roster:roster.map(([name])=>name),groupDamage,rejected,approved:approved.length,perf}
  })
  assert.deepEqual(errors,[])
  if(process.env.WEATHER_REPORT)await writeFile(process.env.WEATHER_REPORT,JSON.stringify(data,null,2))
  console.log(JSON.stringify({matrix:data.matrix,damage:data.damageChecks,group:data.groupDamage,approved:data.approved,perf:data.perf}))
  if(process.env.WEATHER_VIDEO_DIR){
    const dir=process.env.WEATHER_VIDEO_DIR
    await mkdir(dir,{recursive:true})
    for(const kind of Object.keys(data.strength).filter(k=>!process.env.WEATHER_VIDEO_KIND||process.env.WEATHER_VIDEO_KIND.split(',').includes(k))){
      const clip=await page.evaluate(async kind=>{
        await window.weatherDemo.field('FIELD_001')
        window.weatherDemo.reset(kind,1000,true)
        return window.weatherDemo.record()
      },kind)
      console.log('capture',kind,{warn:clip.warning,active:clip.active,end:clip.end,hp:clip.hp,boss:clip.bossHp})
      assert.ok(clip.active&&clip.end,kind+' capture incomplete')
      assert.ok(clip.warning||kind==='fog',kind+' capture warning incomplete')
      await writeFile(join(dir,kind+'.webm'),Buffer.from(clip.base64,'base64'))
    }
  }
}finally{await browser.close()}
