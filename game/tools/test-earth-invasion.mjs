import assert from 'node:assert/strict'
import { createServer } from 'vite'

const { chromium } = await import(process.env.HUNT_PLAYWRIGHT ?? 'playwright')
const server = await createServer({server:{host:'127.0.0.1',port:4188,strictPort:true}})
await server.listen()
const url = 'http://127.0.0.1:4188'
let browser
try {
  browser = await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  if(!process.env.HUNT_BALANCE_ONLY) {
    const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('https://*.supabase.co/**',route=>route.abort())
    await page.goto(url+'/?test',{waitUntil:'domcontentloaded'})
    await page.locator('[data-cmd=quest-menu]').tap({timeout:45000})
    await page.locator('[data-cmd=normal-entry]').tap()
    await page.locator('[data-story=emperor-rule]').waitFor()
    await page.locator('[data-cmd=story-next]').tap()
    const earth=page.locator('[data-story=earth-invasion]')
    assert.doesNotMatch(await earth.innerText(),/タルンルソルク/)
    await page.locator('[data-cmd=story-prev]').tap()
    await page.locator('[data-story=emperor-rule]').waitFor()
    await page.locator('[data-cmd=story-next]').tap()
    await earth.tap()
    assert.equal(await page.locator('[data-guild-quest]').count(),7)
    assert.match(await page.locator('.guild-progress').innerText(),/どれか4件で緊急解放/)
    await page.locator('[data-guild-quest=earth_invasion_001]').tap()
    assert.match(await page.locator('#guild-info').innerText(),/タルンルソルク2体/)
    await page.locator('[data-guild-quest=earth_invasion_002]').tap()
    await page.getByRole('button',{name:'依頼文',exact:true}).tap()
    assert.match(await page.locator('#guild-brief').innerText(),/パイナップルは好きだ。でも、暴れるものは嫌いだ/)
    await page.locator('[data-cmd=start]').tap()
    await page.locator('[data-cmd=deploy]').tap()
    await page.locator('#hud').waitFor({state:'visible',timeout:45000})
    assert.equal(await page.locator('#boss-name').innerText(),'ドスπ・na・ポウ')
    assert.equal(await page.locator('#target-controls button').count(),1)
    // Independently load the two-body hunt and verify that each body can be defeated.
    await page.reload({waitUntil:'domcontentloaded'})
    await page.locator('[data-cmd=quest-menu]').tap({timeout:45000})
    await page.locator('[data-cmd=normal-entry]').tap()
    await page.locator('[data-cmd=story-next]').tap()
    await page.locator('[data-story=earth-invasion]').tap()
    await page.locator('[data-guild-quest=earth_invasion_001]').tap()
    await page.locator('[data-cmd=start]').tap()
    await page.locator('[data-cmd=deploy]').tap()
    await page.locator('#hud').waitFor({state:'visible',timeout:45000})
    await page.waitForFunction(()=>document.querySelectorAll('#target-controls button').length===2)
    assert.equal(await page.locator('#second-boss-name').innerText(),'タルンルソルク')
    await page.evaluate(()=>{
      const b=window.huntTest.battle
      const [one,two]=b.sceneModels
      const kill=model=>b.strikeWithMagic(part=>part.distanceToSquared(model.parts[0].center)*25,5000)
      kill(one)
      if(b.outcome||b.reticleTargets.length!==1||b.reticleTargets[0]!==two) throw Error('one kill must not clear the hunt')
      kill(two)
      if(b.outcome!=='victory') throw Error('both bodies must count')
    })
    assert.deepEqual(errors,[])
    await page.close()
  }
  const qa=await browser.newPage()
  await qa.route('**/earth-qa',r=>r.fulfill({contentType:'text/html',body:'<main id="numbers"></main>'}))
  await qa.goto(url+'/earth-qa')
  const results=await qa.evaluate(async()=>{
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword},{DosPouBattle},{earthDosPou,pouMoves},{FlareModel},{ReaperModel},{loadMeganesama},{guildStories,keyCompletion,guildQuestAvailable,clearGuildQuest,readGuildProgress}]=await Promise.all(
      ['monster-model','hunter','world','fields','effects','config','dos-pou/battle','dos-pou/config','flare/model','reaper/model','mimic/meganesama','guild'].map(n=>import('/src/'+n+'.ts')))
    const arena=new Arena(fieldFor(earthDosPou.fieldId));await arena.prepare()
    const [{boss,escorts},flare,reaper,summons]=await Promise.all([MonsterModel.loadPouPack(earthDosPou),FlareModel.load(),ReaperModel.load(),loadMeganesama()])
    const b=new DosPouBattle(boss,new HunterModel(),arena,new Effects(),greatsword,escorts)
    const quiet={updateGestures(){},cancelGestures(){},clearCombatBuffer(){},take:()=>false,has:()=>false,held:()=>false,
      movement:v=>{v.x=v.y=0},takeChargeRelease:()=>false,takeChargeCancel:()=>false}
    b.p.set(0,0,1); b.nextAt=0; b.specialAt=0
    for(let i=0;i<70;i++) b.update(1/60,quiet,0)
    if(b.run?.id!=='ultimate'||!b.ball.visible||!b.secondBall.visible||b.ball.position.distanceTo(b.secondBall.position)<2) throw Error('two physical electric balls')
    const emperor=guildStories[0],earth=guildStories[1],start=readGuildProgress(earth)
    const first=clearGuildQuest(earth.quests[0],start,earth)
    const both=clearGuildQuest(earth.quests[1],first,earth)
    const emergency={...earth.quests[0],id:'future-emergency',emergency:true}
    if(guildQuestAvailable(emergency,first,earth)||guildQuestAvailable(emergency,both,earth)||!guildQuestAvailable(emergency,{rank:1,cleared:earth.quests.slice(0,4).map(q=>q.id)},earth)||keyCompletion(1,both,emperor).cleared||readGuildProgress(emperor).cleared.length) throw Error('separate progression and future emergency gate')

    const output=[]
    const ids=['greatsword','flare','reaper','prankster','mimic']
    const rng=Math.random
    for(const id of ids) {
      b.selectHunter(id==='flare'?flare:undefined,id==='reaper'?reaper:undefined,id==='prankster',id==='mimic'?summons:undefined)
      for(const seed of [123,456,789]) {
        let s=seed;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
        b.reset();b.selectLockTarget(boss)
        b.p.x+=(seed%7-3)*.12
        let x=0,z=0,guard=false,oldGuard=false,holdCharge=false
        const keys=new Set()
        const input={...quiet,clearCombatBuffer(){keys.clear()},take:k=>keys.delete(k),has:k=>keys.has(k),
          held:k=>k==='guard'?guard:k==='charge'?holdCharge:k==='attack'&&keys.has(k),
          movement:v=>{v.x=-x;v.y=-z}}
        for(let i=0;i<60*150&&!b.outcome;i++) {
          keys.clear(); guard=false; holdCharge=false
          const run=b.run, elapsed=run?(b.elapsed-run.at)*b.tempo:0
          const range=b.p.distanceTo(b.m)
          const far=id==='prankster'?4.0:id==='flare'?3.6:id==='reaper'?2.0:1.7
          let dx=b.m.x-b.p.x,dz=b.m.z-b.p.z
          let move=range>far, safe=true,evade=false
          if(run&&run.stage>=0) {
            if(run.id==='ultimate') {
              const d=b.p.distanceTo(run.center)
              if(d<5.55) {
                dx=b.p.x-run.center.x;dz=b.p.z-run.center.z
                if(Math.hypot(dx,dz)<.05) {dx=Math.cos(seed);dz=Math.sin(seed)}
                move=true;safe=false
              }
            } else {
              const impact=run.id==='relay'?(run.stage===0?pouMoves.relay.windup:.91):
                run.id==='cross'?(run.stage===0?pouMoves.cross.windup:.69):
                run.id==='shield'?pouMoves.shield.windup:1.34
              const rem=(impact-elapsed)/b.tempo
              if(range<5.6 && rem<.55 && rem>-.24) {
                if(id==='mimic') guard=rem<.14
                else evade=rem<.14&&rem>.015
                safe=false
              }
              if(id==='greatsword'||id==='mimic') safe=false
            }
          }
          if(evade){[dx,dz]=[-dz,dx];move=true;keys.add('dodge')}
          const len=Math.hypot(dx,dz)||1;x=move?dx/len:0;z=move?dz/len:0
          if(guard&&!oldGuard) keys.add('guard')
          if(b.hp<98&&b.canDrinkPotion&&(!run||run.stage===-1||run.id==='ultimate'&&b.p.distanceTo(run.center)>5.5)) keys.add('potion')
          if(safe&&!guard&&(range<far+.75||b.playerState==='charge')) {
            const canCharge=!run||run.stage===-1&&run.recovery-(b.elapsed-run.at)>(id==='greatsword'?1.32:.96)
            holdCharge=safe&&(b.playerState!=='charge'||b.pt<(id==='greatsword'?1.16:id==='mimic'?.78:.92))
            if(id==='mimic'&&b.mimic.canSummon(b.elapsed)) keys.add('skill')
            else if(id==='prankster'&&!b.prankster.mark&&range<3.8) keys.add('skill')
            if(id==='flare') keys.add(b.flare.energy>=75?'charge':'attack')
            else if(id==='reaper') keys.add(b.reaper.ready?'deathline':'attack')
            else keys.add(canCharge?'charge':'attack')
          }
          oldGuard=guard
          b.update(1/60,input,0)
        }
        output.push({id,seed,result:b.outcome,seconds:+b.elapsed.toFixed(1),boss:b.bossHp,hp:b.hp})
      }
    }
    Math.random=rng
    return output
  })
  const best=Object.fromEntries([...new Set(results.map(run=>run.id))].map(id=>[
    id,Math.min(...results.filter(run=>run.id===id && run.result==='victory').map(run=>run.seconds)),
  ]))
  assert.ok(results.every(run=>run.result==='victory' && run.seconds>=60 && run.seconds<=80),'all test runs finish near 70 seconds')
  assert.ok(Math.max(...Object.values(best))-Math.min(...Object.values(best))<=8,'best times are close across all five characters')
  console.table(results)
  console.log('Best automatic clear times:',best)
} finally {
  await browser?.close()
  await server.close()
}
