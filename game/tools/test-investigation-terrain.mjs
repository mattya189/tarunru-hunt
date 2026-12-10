import { writeFile } from 'node:fs/promises'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']})
const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true})
const url=process.env.GAME_URL??'http://127.0.0.1:5173'
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
try{
  await page.goto(url+'/tools/terrain-preview.html',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>!!window.terrainDemo,{timeout:60000})
  const data=await page.evaluate(async()=>{
    const d=window.terrainDemo,{demo}=d,b=()=>demo.b,state=d.state
    const {terrain,terrainKinds,terrainFieldIds,terrainFields}=await import('/src/investigation/terrain/definitions.ts')
    const assert=(condition,note)=>{if(!condition)throw Error(note+' | '+JSON.stringify(state()))}
    const until=(p,cap=34)=>{
      for(let i=0;i<cap*60;i++){
        if(p(state()))return true
        d.wait(1/60,true)
      }
      return false
    }
    const strength={}
    for(const kind of terrainKinds){
      strength[kind]=[20,100,500,1000,1001].map(l=>terrain[kind].stats(l))
      assert(JSON.stringify(strength[kind][3])===JSON.stringify(strength[kind][4]),'Level cap')
    }
    const matrix={}
    for(const field of terrainFieldIds){
      await demo.field(field)
      matrix[field]={}
      for(const kind of terrainKinds){
        if(field==='FIELD_008'&&kind==='shrink')continue
        d.reset(kind,1000,100,field)
        const ok=until(s=>kind==='shrink'?s.boundary.step===1:s.stage==='active')
        const snap=state()
        if(!ok){matrix[field][kind]={ok};continue}
        assert(demo.scene.getObjectByName('investigation-terrain'),'attached mesh')
        for(const z of snap.zones){
          const [sx,sz]=demo.arena.data.playerSpawn
          assert(Math.hypot(z.x-sx,z.z-sz)>z.radius+.65,'spawn safety')
          assert(demo.arena.edgeDistance(z.x,z.z)>z.radius,'edge safety')
        }
        d.paint()
        const active=demo.renderer.info.render.calls
        demo.b.clearWeather();d.paint()
        const draw=active-demo.renderer.info.render.calls
        assert(!demo.scene.getObjectByName('investigation-terrain'),'end cleanup')
        assert(draw<=3,'over draw budget')
        matrix[field][kind]={ok,count:snap.zones.length,radii:snap.zones.map(z=>+z.radius.toFixed(2)),draw,
          lengths:snap.zones.flatMap(z=>z.lines.map(l=>+l.length.toFixed(2))),boundary:snap.boundary}
      }
    }
    await demo.field('FIELD_001')
    const start=(k)=>{d.reset(k);assert(until(s=>s.stage==='warning'),'warning '+k);return state().zones[0]}
    const press=(key,down)=>demo.key(key,down)
    const warp=d.moveNear
    const protection={}
    for(const kind of ['wave','sink','fracture']){
      protection[kind]={}
      for(const defense of ['hit','guard','just','dodge']){
        const zone=start(kind)
        let impactAt=state().at
        let x=zone.x,z=zone.z
        if(kind==='wave'&&!zone.radial){
          const l=zone.lines[0];x=l.ax+l.dx*1.4;z=l.az+l.dz*1.4
          impactAt+=1.4/terrain.wave.stats(1000).speed
        }else if(kind==='fracture'){
          const l=zone.lines[0];x=(l.ax+l.bx)/2;z=(l.az+l.bz)/2
        }else if(kind==='wave'){x+=.9;impactAt+=.9/terrain.wave.stats(1000).speed}
        warp(x,z)
        assert(until(s=>s.time>impactAt-(defense==='guard'?.45:.105)),'impact target')
        const hp=b().hp
        if(defense==='guard'||defense==='just')press('KeyL',true)
        if(defense==='dodge'){press('Space',true);d.wait(1/60,true);press('Space',false)}
        assert(until(s=>s.time>impactAt+.08),'impact passed')
        const damage=hp-b().hp
        press('KeyL',false)
        protection[kind][defense]=damage
      }
    }
    assert(protection.sink.hit===30&&protection.sink.guard===30&&protection.sink.dodge===0,'sink real defense')
    assert(protection.fracture.hit===35&&protection.fracture.guard===35&&protection.fracture.dodge===0,'fracture real defense')
    assert(protection.wave.hit===32&&protection.wave.guard>0&&protection.wave.just<protection.wave.guard&&protection.wave.dodge===0,'wave real defense')

    const sink=start('sink');warp(sink.x,sink.z)
    assert(until(s=>s.stage==='active'),'sink active')
    const hp=b().hp
    d.wait(1.04,true)
    assert(hp-b().hp===4,'sink periodic')
    const slow=d.runtime.walkScale(b().p)
    assert(slow===.7,'sink movement')
    const px=b().p.x,pz=b().p.z
    press('KeyD',true);press('Space',true);d.wait(1/60,true);press('Space',false)
    d.wait(.65,true);press('KeyD',false)
    const escape=Math.hypot(px-b().p.x,pz-b().p.z)
    assert(escape>3,'native dodge travel')
    if(d.runtime.walkScale(b().p)!==1){
      press('KeyD',true);d.wait(.55,true);press('KeyD',false)
    }
    assert(d.runtime.walkScale(b().p)===1,'escape from confirmed pit')
    const safeHp=b().hp
    d.wait(1.08,true)
    assert(safeHp===b().hp,'dot stops outside')

    const cry=start('crystal')
    assert(until(s=>s.stage==='active'),'crystal active')
    warp(cry.x,cry.z+cry.radius+1.48);d.face(cry.x,cry.z)
    const before=state().zones[0].hp
    for(let i=0;i<8&&state().zones[0].hp>0;i++){
      const prev=state().zones[0].hp
      press('KeyJ',true);press('KeyJ',false);d.wait(.8,true)
      if(state().zones[0].hp===prev&&i===2)warp(cry.x,cry.z+cry.radius+.76)
    }
    assert(state().zones[0].hp===0,'native blade destruction')
    const second=state().zones[1]
    assert(second?.hp>0,'second crystal')
    warp(second.x,second.z+3.4)
    b().m.set(second.x,0,second.z-3.2);demo.arena.resolve(b().m,1.04)
    b().bossYaw=0
    const rush=b().monster.data.attacks.rush
    const bossHp=b().bossHp, playerHp=b().hp
    b().beginAttack(rush)
    assert(until(s=>s.zones[1]?.hp===0,4),'enemy rush destroyed crystal')
    d.wait(.65,true)
    assert(playerHp===b().hp,'crystal took rush')
    assert(bossHp-b().bossHp===60,'crystal monster blast')

    const shotCrystal=start('crystal')
    assert(until(s=>s.stage==='active'),'sniper crystal active')
    await demo.hunter.prepareSniper()
    b().selectHunter(undefined,undefined,false,undefined,true)
    warp(shotCrystal.x,shotCrystal.z+5.6)
    b().m.set(shotCrystal.x,0,shotCrystal.z-3.1);demo.arena.resolve(b().m,1.04)
    d.face(shotCrystal.x,shotCrystal.z)
    d.wait(.20,true)
    const shotHp=b().bossHp, crystalBefore=state().zones[0].hp
    b().resolveSniperShot(b().monster,0,true,false)
    const blockedShot=crystalBefore-state().zones[0].hp
    assert(b().bossHp===shotHp&&blockedShot>0,'native projectile blocked')
    b().selectHunter()


    d.reset('shrink',1000,100)
    assert(until(s=>s.boundary.step===1,32),'phase one')
    assert(until(s=>s.boundary.step===2,27),'phase two')
    assert(until(s=>s.boundary.step===3,27),'phase three')
    d.wait(3.1,true)
    const finalRadius=state().boundary.radius
    assert(Math.abs(finalRadius-demo.arena.radius*terrainFields.FIELD_001.minimum)<.001,'final shore radius')
    b().m.set(-19,0,0);demo.arena.resolve(b().m,1.04);warp(0,0)
    b().setBoss('approach')
    const startDistance=Math.hypot(b().m.x,b().m.z)
    d.wait(3.5,true)
    assert(Math.hypot(b().m.x,b().m.z)<startDistance-3,'enemy walks back toward safe zone')
    d.reset('shrink',1000,100)
    d.wait(79,true);warp(17,0)
    const outsideHp=b().hp
    d.wait(1.25,true)
    assert(b().hp===outsideHp-6,'outside tick '+outsideHp+' → '+b().hp+' pos '+b().p.toArray()+' '+JSON.stringify(b().weatherStatus))
    warp(0,0)
    const insideHp=b().hp
    d.wait(1.25,true)
    assert(b().hp===insideHp,'inside no tick')

    return {strength,matrix,protection,mechanics:{sinkSlow:slow,sinkEscape:escape,crystalHP:before,crystalDamage:60,blockedShot,shrinkRadius:finalRadius}}
  })
  if(errors.length)throw Error(errors.join('\n'))
  const out=JSON.stringify(data,null,2)
  await writeFile(process.env.TERRAIN_REPORT??'/tmp/megane-stage8b-results.json',out)
  console.log(JSON.stringify(data.protection)); console.log(JSON.stringify(data.mechanics))
  for(const [field,types] of Object.entries(data.matrix))console.log(field,Object.entries(types).map(([kind,v])=>kind+':'+v.ok+'/'+v.count).join(' '))
} finally {await browser.close()}
