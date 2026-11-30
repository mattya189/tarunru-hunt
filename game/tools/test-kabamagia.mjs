import assert from 'node:assert/strict'

const { chromium, webkit, devices } = await import(process.env.HUNT_PLAYWRIGHT ?? 'playwright')
const origin = process.env.HUNT_URL ?? 'http://127.0.0.1:5173'
const browser = process.env.HUNT_WEBKIT
  ? await webkit.launch({ executablePath: process.env.HUNT_WEBKIT })
  : await chromium.launch(process.env.HUNT_CHROMIUM ? {
    executablePath: process.env.HUNT_CHROMIUM, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  } : {})

try {
  const page = await browser.newPage()
  await page.route('**/kabamagia-qa', route => route.fulfill({ contentType: 'text/html', body: '<main id="numbers"></main>' }))
  await page.goto(origin + '/kabamagia-qa')
  const result = await page.evaluate(async () => {
    const [{MonsterModel}, {HunterModel}, {FlareModel}, {Arena}, {fieldFor}, {Effects}, {greatsword},
      {KabamagiaBattle}, {kabamagia, attacks, attackIds, ultimate}, {chooseAttack}] = await Promise.all([
      import('/src/monster-model.ts'), import('/src/hunter.ts'), import('/src/flare/model.ts'), import('/src/world.ts'),
      import('/src/fields.ts'), import('/src/effects.ts'), import('/src/config.ts'), import('/src/kabamagia/battle.ts'),
      import('/src/kabamagia/config.ts'), import('/src/kabamagia/ai.ts'),
    ])
    const check = (condition, name) => { if (!condition) throw new Error(name) }
    const arena = new Arena(fieldFor(kabamagia.fieldId))
    await arena.prepare()
    check(!arena.blocksGround(0,0,2.35) && !arena.blocksGround(0,7,2.35), 'Heian courtyard travel corridor')
    const model = await MonsterModel.load(kabamagia)
    check(model.details.bones.length >= 8, 'quadruped rig')
    const battle = new KabamagiaBattle(model, new HunterModel(), arena, new Effects(), greatsword)
    const move = {x:0,y:0}
    const actions = new Set()
    let guard = false, heldAttack = false
    const input = {
      take: key => actions.delete(key), has: key => actions.has(key),
      held: key => key === 'guard' ? guard : key === 'attack' ? heldAttack || actions.has(key) : false,
      movement: target => Object.assign(target, move),
      takeChargeRelease: () => false, takeChargeCancel: () => false, clearCombatBuffer: () => actions.clear(),
    }
    const tick = () => battle.update(1/60,input,0)
    const advance = seconds => { for (let i=0; i<Math.round(seconds*60); i++) tick() }
    const setup = (x,z) => {
      battle.reset()
      battle.m.set(0,0,0)
      battle.p.set(x,0,z)
      battle.state('ready','idle')
      battle.nextAction = Infinity
      move.x=move.y=0
      guard=heldAttack=false
      actions.clear()
    }
    const starts = { charge:[0,7], bite:[0,3.3], press:[0,3.4], spit:[0,10], roll:[3.4,0], scatter:[0,3] }
    const opening = {}
    for (const id of attackIds) {
      setup(...starts[id])
      battle.begin(id,0,id==='roll'?Math.PI/2:0)
      let mud = 0
      const spawn = battle.mud.spawn.bind(battle.mud)
      battle.mud.spawn = (...args) => { const made=spawn(...args); if (made) mud++; return made }
      for (let i=0;i<240 && battle.attackType===id;i++) tick()
      battle.mud.spawn = spawn
      const damage = greatsword.hp-battle.hp
      check(mud===attacks[id].mud && damage===Math.round(greatsword.hp*attacks[id].damage), id+' impact')
      opening[id]={damage,mud}
    }

    setup(4,0)
    battle.mud.spawn(4,0,1)
    tick()
    check(battle.mudSeconds>3.98 && battle.walkingScale===.9 && battle.hp===greatsword.hp &&
      battle.mud.count===1 && battle.mud.items[0].x<4, 'first-frame movement, non-damaging contact and movement penalty')
    battle.m.set(0,0,3)
    tick()
    check(battle.mud.items[0].z>0, 'mud redirects toward a moving boss')
    const initialHp = battle.bossHp
    battle.hitOpponent(model.parts[1],52,false)
    check(battle.bossHp===initialHp-52,'outgoing damage is unchanged')
    battle.m.set(0,0,0)
    battle.state('down','fall')
    advance(2.3)
    check(battle.bossResource===10 && battle.phase==='down' && battle.mud.count===0,'absorbs while down')
    battle.mud.spawn(battle.p.x,battle.p.z,1)
    tick()
    check(battle.mudSeconds>3.98,'contact refresh')
    battle.mud.reset()
    battle.p.set(7,0,0)
    advance(4.1)
    check(battle.mudSeconds===0 && battle.walkingScale===1,'mud expires')

    setup(0,2.9)
    for (let i=0;i<18;i++) battle.mud.spawn(5,0,1)
    check(battle.mud.count===12,'mud pool cap')
    advance(4)
    check(battle.bossResource===100,'absorption cap')
    battle.beginSpecial()
    battle.hitOpponent(model.parts[1],25,false)
    check(battle.bossResource===96 && battle.phase==='focus','gauge loss proportional to dealt damage')
    battle.hitOpponent(model.parts[1],180,false)
    check(battle.bossResource<80 && battle.phase==='down','interrupt under 80%')
    for (let i=0;i<6;i++) battle.mud.spawn(1.33,0,1)
    advance(2.8)
    check(battle.phase==='down' && battle.bossResource===100,'full meter waits through knockdown')
    advance(.5)
    check(battle.phase!=='focus','refire restriction')

    const wave = (distance,reaction) => {
      setup(0,distance)
      if (reaction==='muddy') battle.dirty()
      guard=reaction==='guard'
      if (guard) battle.selectLockTarget(model)
      battle.hit=false
      battle.waveRadius=0
      battle.state('wave','attack')
      for (let i=0;i<70 && battle.phase==='wave' && !battle.outcome;i++) {
        if (reaction==='evade' && battle.waveRadius>=distance-2.4 && !battle.hit) {
          move.x=-1
          actions.add('dodge')
        }
        tick()
      }
      return {hp:battle.hp,mud:battle.mudSeconds}
    }
    const clean = wave(6,'clean')
    check(clean.hp===greatsword.hp-Math.round(greatsword.hp*ultimate.damage) && clean.mud>3,'clean wave applies dirt after damage')
    check(wave(6,'muddy').hp===0,'unguarded muddy wave is lethal')
    check(wave(6,'guard').hp>100,'guard reduces wave damage')
    check(wave(6,'evade').hp===greatsword.hp,'dodge negates wave damage')
    check(wave(13,'clean').hp===greatsword.hp && battle.phase==='fatigue','wave range and fatigue')

    const s = {distance:3,angle:0,flankTime:0,retreat:0,mud:6,meter:0,chargeSpace:10,rollSpace:4}
    check(chooseAttack(s,['bite','bite'],id=>id==='bite')===undefined,'repeat prevention')
    check(chooseAttack({...s,angle:1.2,flankTime:1},[],()=>true)==='roll','flank punishment')
    check(chooseAttack({...s,angle:Math.PI},[],()=>true)===undefined,'turns toward a player behind')
    setup(0,8)
    battle.bossHp=kabamagia.hp*.44
    tick()
    check(battle.rage && battle.phase==='rage','rage threshold')
    battle.mud.spawn(3,0,1)
    advance(1)
    check(battle.bossResource===12,'rage mud speed and power')
    battle.reset()
    check(battle.bossResource===0 && battle.mudSeconds===0 && battle.mud.count===0 && !battle.rage,'reset clears encounter')

    const runs = []
    const flare = await FlareModel.load()
    for (const weapon of ['greatsword','flare']) {
      battle.selectHunter(weapon==='flare' ? flare : undefined)
      setup(0,9)
      battle.m.set(0,0,-4)
      battle.state('intro','idle')
      battle.nextAction=0
      battle.selectLockTarget(model)
      let specials=0, previousPhase=''
      for (let i=0;i<75*60 && !battle.outcome;i++) {
        const {phase,attackType}=battle
        const dangerous=['windup','active','release','wave'].includes(phase) && attackType!=='scatter'
        const distance=Math.hypot(battle.m.x-battle.p.x,battle.m.z-battle.p.z)
        const dx=(battle.m.x-battle.p.x)/distance, dz=(battle.m.z-battle.p.z)/distance
        const lateral=battle.p.x<battle.m.x ? -1 : 1
        const range=weapon==='flare' ? 5.2 : 3.1
        const spell=battle.flare?.available
        move.x=move.y=0
        guard=heldAttack=false
        if (dangerous && (attackType==='charge' || phase==='release' || phase==='wave')) {
          move.x=-dz*lateral
          move.y=dx*lateral
          if (phase==='release' || phase==='wave') {
            if (phase==='release') { move.x=dx; move.y=dz }
            guard=true
            if (phase==='wave' && distance-battle.waveRadius < 2.4 && !battle.hit) actions.add('dodge')
          }
        } else if (dangerous && ['bite','press','roll'].includes(attackType) && distance<4.8) {
          if (weapon==='greatsword' && attackType!=='roll') {
            guard=true
            move.x=-dz*lateral
            move.y=dx*lateral
          } else {
            move.x=dx
            move.y=dz
            if (distance<3.4 && phase==='active') actions.add('dodge')
          }
        } else {
          if (distance>range) { move.x=-dx; move.y=-dz }
          const canCast=spell && distance<spell.radius+.65
          if (i%18===0 && canCast) actions.add('charge')
          else if (!spell && i%19===0 && distance<range+.33) actions.add('attack')
          heldAttack=weapon==='flare' && distance<range+.5 && !canCast && i%2===0
        }
        if (battle.hp<80 && !dangerous && battle.canDrinkPotion && (distance>5.2 || phase==='fatigue' || phase==='down')) actions.add('potion')
        if (phase==='wave' && previousPhase!=='wave') specials++
        previousPhase=phase
        tick()
        actions.clear()
      }
      runs.push({weapon,outcome:battle.outcome,seconds:+battle.elapsed.toFixed(1),hp:battle.hp,bossHp:battle.bossHp,specials})
    }
    return {opening,runs}
  })
  console.log(JSON.stringify(result,null,2))
  for (const run of result.runs) assert.equal(run.outcome,'victory',JSON.stringify(run))

  const app=await browser.newPage({...devices['iPhone 13 landscape'],viewport:{width:844,height:390}})
  const errors=[]
  app.on('pageerror',error=>errors.push(error.message))
  await app.route('**/rest/v1/rpc/hunt_*',route=>{
    const path=route.request().url()
    return route.fulfill({json:path.endsWith('begin_run')?'00000000-0000-4000-8000-000000000001'
      : path.endsWith('finish_run')?40000:[]})
  })
  await app.addInitScript(rank=>localStorage.setItem('megane-hunt-guild-v1',JSON.stringify({rank,cleared:[]})),2)
  await app.goto(origin+'/?test')
  await app.locator('[data-cmd=quest-menu]').tap({timeout:35000})
  await app.locator('[data-cmd=normal-entry]').tap()
  await app.locator('[data-story=emperor-rule]').tap()
  await app.locator('[data-boss=kabamagia]').tap()
  await app.getByText('平安廃墟',{exact:true}).waitFor()
  await app.locator('img[src$="/kabamagia.webp"]').first().evaluate(image=>image.decode())
  await app.locator('[data-cmd=start]').tap()
  await app.locator('[data-hunter="greatsword"]').tap()
  await app.waitForFunction(()=>window.huntTest?.battle.monster.data.id==='kabamagia' && document.body.dataset.screen==='battle')
  await app.locator('#mud-power').waitFor()
  await app.locator('[data-action=attack]').tap()
  await app.waitForFunction(()=>window.huntTest.battle.playerState==='swing')
  await app.waitForFunction(()=>window.huntTest.battle.playerState==='free')
  await app.locator('[data-action=dodge]').tap()
  await app.waitForFunction(()=>window.huntTest.battle.playerState==='dodge')
  await app.evaluate(()=>window.huntTest.battle.dirty())
  await app.getByText(/泥汚れ 4秒/).waitFor()
  await app.evaluate(()=>{
    const {battle}=window.huntTest
    battle.hitOpponent(battle.monster.parts[0],10000,false)
  })
  await app.waitForFunction(()=>document.body.dataset.screen==='victory')
  assert.ok(await app.evaluate(()=>localStorage.getItem('shiosai-clear-time:kabamagia')))
  await app.locator('[data-cmd=retry]').tap()
  await app.waitForFunction(()=>document.body.dataset.screen==='battle' && window.huntTest.battle.bossHp===1450)
  assert.ok(await app.locator('#mud-dirty').isHidden())
  assert.deepEqual(errors,[])
  console.log(browser.browserType().name()+' with iPhone landscape emulation passed')
} finally {
  await browser.close()
}
