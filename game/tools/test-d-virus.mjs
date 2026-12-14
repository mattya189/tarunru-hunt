// Run from game/ with the same Playwright install as balance-run.mjs.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
await server.listen()
const origin=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('https://*.supabase.co/**',r=>r.abort())
  await page.goto(origin+'?balance-harness&test')
  await page.waitForFunction(()=>window.huntBalance)
  const results=await page.evaluate(async()=>{
    const {Virus}=await import('/src/d-virus/runtime.ts')
    const {Infection}=await import('/src/d-virus/infection.ts')
    const {strain,moveList,move,infectedKogobon}=await import('/src/kogobon/d-virus-config.ts')
    const {guildStories,guildQuestAvailable,keyCompletion,clearGuildQuest}=await import('/src/guild.ts')
    const {catalog}=await import('/src/online/catalog.ts')
    const {quests,isRankedQuest}=await import('/src/quests.ts')
    const {rankedHunters}=await import('/src/rankings.ts')
    const {soulSiphon,branches,deathline,reapCombo}=await import('/src/reaper/combat.ts')
    const {kogobon}=await import('/src/kogobon/config.ts')
    const {InfectedBrain}=await import('/src/kogobon/d-virus-brain.ts')
    const {sequentialMembers}=await import('/src/sequential-hunts.ts')
    const {synthesize}=await import('/src/d-virus/audio.ts')
    let checks=0
    const ok=(condition,name)=>{if(!condition)throw Error(name);checks++}
    const eq=(a,b,label)=>ok(Math.abs(a-b)<1e-6,label+' got '+a+' expected '+b)
    const id=infectedKogobon.id,earth=guildStories[1],quest=earth.quests.find(q=>q.hunt.monster.id===id)
    ok(quest.rank===2&&!quest.emergency&&!quest.optional&&quest.title==='感染する絶望','MR2 key')
    ok(!guildQuestAvailable(quest,{rank:1,cleared:[]},earth)&&guildQuestAvailable(quest,{rank:2,cleared:[]},earth),'gate')
    ok(isRankedQuest(quest.hunt)&&!quest.hunt.event&&!catalog('random','all',true).has(id),'ranked solo only')
    const progress=clearGuildQuest(quest,{rank:2,cleared:['earth_invasion_008']},earth)
    ok(progress.rank===2&&keyCompletion(2,progress,earth).cleared===1&&progress.cleared.includes('earth_invasion_008')&&!earth.quests.some(q=>q.rank===2&&q.emergency),'save')
    const relay=sequentialMembers({id:'emperor-mr4-shore-trio'})
    ok(relay[2].id==='kogobon' && relay[2].hp===3000 && !relay[2].virus,'relay isolation')
    const brain=new InfectedBrain()
    brain.observe(0,'drink',0,8,false,false)
    ok(!brain.pursue,'no same-tick potion response')
    brain.observe(.18,'drink',.18,8,false,false)
    ok(brain.pursue,'pursue after observed drinking')
    brain.commit('bound',1);brain.land(4)
    ok(!brain.choose(8,9,false),'shared jump cooldown')
    ok(brain.choose(8.5,9,false)==='jump','do not repeat previous move')
    brain.commit('jump',8.5)
    ok(!brain.choose(10,9,false),'double jump cooldown')
    ok(brain.choose(11,9,false)==='bound','double jump cooldown expired')
    const context=new OfflineAudioContext(1,48000,48000)
    for(const cue of [strain.sounds.collapse,strain.sounds.suppress,strain.sounds.warning]){
      const samples=synthesize(context,cue).getChannelData(0)
      ok(samples.some(x=>Math.abs(x)>.1)&&samples.every(Number.isFinite),'cue '+cue)
    }
    for(const [value,hp] of [[0,130],[10,125],[20,120],[25,117],[30,114],[40,109],[50,104],[60,99],[70,94],[75,91],[80,88],[90,83],[100,78]]){
      const inf=new Infection(strain)
      inf.expose(value,0)
      eq(inf.cap(130),hp,'cap '+value)
    }
    const one=new Infection(strain),two=new Infection(strain)
    one.expose(200,0)
    eq(one.value,100,'clamp');eq(two.value,0,'per hunter')
    for(const hz of [30,60,120]){
      const v=new Virus(strain)
      ok(v.nextCore>=8&&v.nextCore<=10,'first')
      v.advance(v.nextCore-.95);ok(v.preview&&!v.core,'preview')
      v.advance(v.nextCore);ok(v.core&&v.nextCore-v.now>=12&&v.nextCore-v.now<=15,'interval')
      eq(v.strike(100),115,'core power');eq(v.latent,525,'core drain')
      v.advance(v.now+6);ok(!v.core,'expires')
      for(let i=0;i<100;i++)v.strike(1)
      eq(v.latent,521,'small hits')
      v.advance(41.5);ok(v.charging&&v.core,'final window')
      v.strike(450);ok(v.suppressed&&!v.charging&&!v.core,'interrupt')
      const start=v.now
      let recovered=0
      for(let n=1;n<=14*hz;n++)recovered+=v.advance(start+n/hz)*strain.cleanse
      eq(recovered,56,'cleanse');eq(v.latent,650,'restart')
      eq(v.remaining,45,'new cycle')
    }

    await huntBalance.load(id)
    const {battle:b,input,fx}=await huntBalance.equip('greatsword')
    const {virus:v,infection:inf}=b
    const tick=(n=1)=>{for(let i=0;i<n;i++){b.update(1/60,input,0);input.endFrame()}}
    const reset=(distance=2)=>{
      input.clear();b.reset()
      b.m.set(0,0,0);b.p.set(0,0,distance);b.monster.animate('idle',0)
    }
    const shot=(amount=100,n=0,periodic=false)=>b.applyMonsterHit(b.monster.parts[n],amount,'検証',undefined,1,Infinity,periodic)
    const hit=()=>b.resolvePlayerDamage({damage:40,knockdown:false,exposure:14,fixedImpact:true},b.m)
    ok(b.monster.data.model===kogobon.model && b.monster.parts.length===kogobon.parts.length,'original model and hurtboxes')
    reset();const benchmark=shot(100)
    for(const [value,stamina,walk,potion,power] of [[0,1,1,40,1],[25,.9,1,40,1],[50,.8,1,36,1],[75,.7,.96,32,.95],[100,.6,.92,28,.9]]){
      reset();inf.expose(value,0);b.stamina=0;b.hp=5
      tick();eq(b.stamina,24*stamina/60,'regen');eq(b.movementPenalty,walk,'walk')
      b.setPlayer('drink');b.pt=1.49;tick();eq(b.hp,5+potion,'potion');eq(inf.value,value,'no cleanse')
      eq(shot(100),Math.round(benchmark*power),'offense')
      b.hp=b.effectiveMaxHp-1;b.setPlayer('drink');b.pt=1.49;tick()
      eq(b.hp,b.effectiveMaxHp,'potion cap');ok(!b.canDrinkPotion,'potion availability')
    }
    reset()
    b.resolvePlayerDamage({damage:1,knockdown:false,exposure:100},b.m)
    eq(b.hp,78,'hp clamp');eq(b.weapon.hp,130,'base hp')
    inf.cleanse(14);eq(b.hp,78,'no free heal');eq(b.effectiveMaxHp,107,'regain cap')
    reset();b.guard=true;hit();eq(inf.value,7,'guard')
    reset();b.guard=true;b.justGuardUntil=.10;b.stamina=1;hit();eq(inf.value,0,'perfect with guard break')
    reset();b.playerState='dodge';b.pt=.1;ok(!hit()&&!inf.value,'dodge')
    reset();b.immune=1;ok(!hit()&&!inf.value,'immunity')
    reset();tick(15);eq(inf.value,0,'contact')
    const impacts={}
    for(const name of moveList){
      reset()
      const m=move(name)
      b.begin(name)
      for(let i=0;i<600&&b.cast;i++)tick()
      impacts[name]=[130-b.hp,inf.value]
      eq(130-b.hp,m.damage.reduce((a,b)=>a+b),'contact '+name)
      eq(inf.value,m.exposure.reduce((a,b)=>a+b),'exposures '+name)
      ok(!b.front.mesh.visible&&!b.rear.mesh.visible,'no leftover '+name)
    }
    reset();b.begin('wave');b.p.set(4,0,0);while(b.cast)tick();eq(b.hp,130,'safe sides')
    reset();b.begin('wave');b.p.set(0,0,-4);while(b.cast)tick();eq(b.hp,92,'back cone')
    reset(10);b.begin('bound');b.p.set(6,0,0)
    while(b.cast.hit===0)tick()
    eq(b.m.z,10,'first fixed landing')
    b.p.set(-8,0,0);while(b.cast)tick()
    eq(b.m.x,6,'second fixed landing');eq(inf.value,0,'out of range')
    reset();b.begin('jump')
    while(b.bossState!=='attack')tick()
    v.coreUntil=b.elapsed+1;inf.expose(100,b.elapsed);b.hp=75
    shot(700,1)
    const body=b.bossHp
    ok(v.suppressed && !b.cast && !b.front.mesh.visible && b.bossState==='recovery','interrupt jump')
    tick(119);eq(inf.value,100-119/15,'drain');eq(b.hp,75,'no ghost hit')
    tick(1);ok(b.attackId==='scream','normal AI')
    tick(160);eq(b.hp,59,'normal scream');eq(inf.value,100-280/15,'no infection')
    b.p.set(15,0,0)
    tick(560);eq(v.latent,650,'active again');eq(inf.value,44,'14s');eq(b.bossHp,body,'no boss heal')
    // Force a normal recovery to verify the regular third-action breath. Let a
    // separate locked charge cross reactivation with its old timings intact.
    reset();v.coreUntil=1;shot(700);tick(120)
    b.completed=3;b.resolved=true;b.setBoss('recovery')
    tick(299);ok(b.attackId==='scream','still exhausted at 4.98')
    tick();ok(!b.attackId && b.bossState==='idle','normal 5s breath')
    reset();v.coreUntil=1;shot(700);b.mayStartAttack=false;tick(780)
    b.mayStartAttack=true;tick();ok(b.attackId==='scream','locked normal cast')
    tick(60);ok(!v.suppressed&&!b.cast && b.attackId==='scream','reactivate without retiming')
    tick(98);eq(b.hp,130,'no early hit');tick(2);eq(b.hp,114,'normal telegraphed hit')
    tick(75);eq(b.hp,114,'no duplicate')
    reset();b.count=2;b.begin('slam');eq(b.cast.rest,1.5,'infected third attack')
    const cast=b.cast,at=cast.first
    tick(20);ok(cast===b.cast && b.cast.first===at,'committed cast')
    reset();b.p.set(20,0,0);b.mayStartAttack=false
    const cues=[],oldSound=fx.sound
    fx.sound=(name)=>cues.push([name,b.elapsed])
    tick(2100);ok(v.notice.includes('臨界'),'10s warning')
    tick(300);ok(cues.some(([cue,t])=>cue===strain.sounds.warning&&Math.abs(t-40)<.02),'5s alarm')
    tick(90);ok(v.charging&&v.core,'3.5s warning');shot(80)
    const remaining=v.latent
    tick(209);eq(b.hp,130,'until 45s');tick();eq(b.hp,35,'global at 45')
    eq(v.latent,remaining,'no refill');eq(v.collapses,1,'only one collapse')
    eq(v.remaining,45,'reset after hit');tick(179);ok(b.bossState==='recovery','3s recovery')
    fx.sound=oldSound
    reset();b.mayStartAttack=false;tick(2699);shot(600)
    tick(20);ok(v.suppressed&&!v.collapses&&b.hp===130,'last tick interruption')
    const collapse=(stance,damage,exposure)=>{
      reset()
      b.playerState=stance;b.pt=.1;b.immune=1
      if(stance==='guard'||stance==='perfect'){
        b.guard=true;b.justGuardUntil=stance==='perfect'?1:-1;b.playerState='free'
      }
      if(stance==='tachi')b.tachi.action='Read'
      b.collapse()
      eq(130-b.hp,damage,'collapse '+stance);eq(inf.value,exposure,'exposure '+stance)
    }
    for(const state of ['free','dodge','down','rise','brace'])collapse(state,95,25)
    collapse('guard',60,12.5);collapse('perfect',30,0)
    reset();b.hp=20;b.collapse();ok(b.outcome==='failure','failure')
    reset();shot(100000);ok(b.outcome==='victory'&&v.latent===0,'body defeat')
    reset();b.bossHp=1;shot();ok(b.outcome==='victory'&&v.latent>0,'body priority')
    reset();ok(!b.outcome&&!v.breaks&&!v.collapses&&!inf.value&&b.hp===130,'reset')
    for(const hunter of rankedHunters){
      await huntBalance.equip(hunter);reset()
      const normal=shot(40)
      eq(v.latent,650-normal*.04,hunter+' normal')
      v.coreUntil=4
      const before=v.latent
      eq(shot(40,1,true),Math.round(normal*1.15),hunter+' periodic on second sphere')
      eq(before-v.latent,normal*1.25,hunter+' latent')
      if(hunter==='flare'){
        const {flareSpells,quickSpells}=await import('/src/flare/combat.ts')
        for(const spell of [...flareSpells,...quickSpells]){
          reset(1.9)
          const dealt=b.strikeWithFlare(spell)
          ok(dealt>0,spell.name+' connects')
          eq(v.latent,650-dealt*.04,spell.name+' latent')
          reset(1.9);v.coreUntil=1
          eq(b.strikeWithFlare(spell),Math.round(dealt*1.15),spell.name+' core')
          eq(v.latent,Math.max(0,650-dealt*1.25),spell.name+' core latent')
        }
      }
      if(hunter==='tachi'){
        reset();b.tachi.action='Read';b.pt=.1;ok(hit()==='parried'&&!inf.value,'foresight')
        collapse('tachi',95,25)
      }
      if(hunter==='mimic'){
        reset();b.hp=77;inf.expose(100,0);b.mimic.points=3
        for(let n=0;n<3;n++)b.mimic.summon(0,b.p,Math.PI,b.monster)
        tick(48);eq(b.hp,78,'green heal')
        const latent=v.latent
        tick(60);ok(v.latent<latent,'purple poison')
      }
      if(hunter==='reaper'){
        for(const skill of [soulSiphon,reapCombo[2],deathline,branches.underworld]){
          reset(1.75);inf.expose(100,0);b.hp=77
          b.beginReaperStrike(skill===reapCombo[2]||skill===soulSiphon?2:3,skill);tick(Math.ceil((skill.windup+skill.active)*60))
          eq(b.hp,78,'reaper cap '+skill.label)
        }
      }
    }
    for(const [key,hp] of [['kogobon',3000],['kogobon-emperor',2975],['event-kogobon-tutorial',784]]){
      await huntBalance.load(key)
      const {battle:stock}=await huntBalance.equip('greatsword')
      stock.reset()
      ok(!stock.virus&&!stock.infection&&stock.effectiveMaxHp===130,'stock '+key)
      eq(stock.bossHp,hp,'stock hp '+key)
      ok(!!stock.practice===(key==='event-kogobon-tutorial'),'tutorial isolation')
    }
    return {checks,impacts}
  })
  assert.deepEqual(errors,[])
  console.log(results)
}finally{
  await browser.close();await server.close()
}
