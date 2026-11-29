import assert from 'node:assert/strict'

const { chromium, devices } = await import(process.env.GANMEL_PLAYWRIGHT ?? 'playwright')
const executablePath = process.env.GANMEL_CHROMIUM
const browser = await chromium.launch(executablePath ? {
  executablePath, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
} : {})
const origin = process.env.GANMEL_URL ?? 'http://127.0.0.1:5173'
try {
  const page = await browser.newPage()
  await page.route('**/ganmel-qa', route => route.fulfill({ contentType: 'text/html', body: '<main id="numbers"></main>' }))
  await page.goto(origin + '/ganmel-qa')
  const result = await page.evaluate(async () => {
    const [{MonsterModel}, {HunterModel}, {FlareModel}, {Arena}, {fieldFor}, {Effects}, {greatsword},
      {GanmelBattle}, {ganmel, attacks, attackIds, topple}, {chooseAttack}, {Vector3}] = await Promise.all([
      import('/src/monster-model.ts'), import('/src/hunter.ts'), import('/src/flare/model.ts'), import('/src/world.ts'),
      import('/src/fields.ts'), import('/src/effects.ts'), import('/src/config.ts'), import('/src/ganmel/battle.ts'),
      import('/src/ganmel/config.ts'), import('/src/ganmel/ai.ts'), import('/node_modules/.vite/deps/three.js'),
    ])
    const arena = new Arena(fieldFor(ganmel.fieldId))
    await arena.prepare()
    const model = await MonsterModel.load(ganmel)
    const battle = new GanmelBattle(model, new HunterModel(), arena, new Effects(), greatsword)
    const move = new Vector3()
    const buttons = new Set()
    let guard = false, charged = false, release = false
    const input = {
      take: key => buttons.delete(key),
      has: key => buttons.has(key),
      held: key => key === 'guard' ? guard : key === 'charge' ? charged : buttons.has(key),
      movement: out => { out.x = -move.x; out.y = -move.z },
      clearCombatBuffer: () => buttons.clear(),
      takeChargeRelease: () => { const prior = release; release = false; return prior },
      takeChargeCancel: () => false,
    }
    let seed = 31947
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    const dt = 1 / 60
    const tick = () => battle.update(dt, input, 0)
    const check = (test, message) => { if (!test) throw new Error(message) }
    const advance = (seconds, before) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) {
        before?.(i)
        tick()
      }
    }
    const setup = (x, z) => {
      battle.reset()
      battle.nextDecision = Infinity
      battle.m.set(0, 0, 0)
      battle.p.set(x, 0, z)
      move.set(0, 0, 0)
      guard = charged = release = false
      buttons.clear()
    }
    const starts = { slam: [0, 2.62], sweep: [2.4, 0], jump: [0, 5], tremor: [0, 2], charge: [0, 6], berserk: [0, 6] }
    const damage = {}
    for (const id of attackIds) {
      setup(...starts[id])
      battle.rage = id === 'berserk'
      battle.begin(id)
      let calls = 0
      const engineDamage = battle.damagePlayer
      battle.damagePlayer = function (...args) { calls++; return engineDamage.apply(this, args) }
      let hitsPerPass = 0, lastRun = 0, lastHp = battle.hp, previousYaw, hasStaggered = false
      for (let i = 0; i < 600 && battle.id; i++) {
        if (battle.runNumber !== lastRun) {
          check(hitsPerPass <= 1, id + ' hit multiple times in one pass')
          lastRun = battle.runNumber
          hitsPerPass = 0
        }
        if (battle.bossState === 'attack' && battle.rolling) {
          if (previousYaw !== undefined) check(previousYaw === battle.bossYaw, id + ' turned after launch')
          previousYaw = battle.bossYaw
        } else previousYaw = undefined
        tick()
        if (battle.hp < lastHp) hitsPerPass++
        lastHp = battle.hp
        if (battle.playerState === 'hit' && id === 'tremor') hasStaggered = true
      }
      battle.damagePlayer = engineDamage
      damage[id] = greatsword.hp - battle.hp
      if (id === 'tremor') check(damage[id] === 0 && hasStaggered && battle.playerState === 'free', 'tremor lock')
      else check(damage[id] > 0 && calls >= 1, id + ' failed to hit at expected location')
      if (id === 'berserk') {
        check(battle.runNumber === 3 && battle.bossState === 'fall', 'berserk must finish in a fall')
        advance(2.80)
        check(battle.bossState === 'fall', 'berserk fatigue ended too early')
      }
    }

    for (const id of ['charge', 'berserk']) {
      setup(0, 6)
      battle.rage = id === 'berserk'
      battle.begin(id)
      advance(.1)
      while (battle.bossState === 'windup') tick()
      const p = model.parts[0]
      battle.hitOpponent(p, 44, false)
      check(battle.rolling && battle.tipDamage > 0, 'first melee head hit should build pressure')
      battle.hitOpponent(model.parts[4], 250, false)
      check(battle.rolling, 'handle hit triggered fall')
      battle.hitOpponent(p, 48, true)
      if (battle.rolling) battle.hitOpponent(p, 24, true)
      check(battle.bossState === 'fall' && !battle.id && !battle.warnings.root.visible, id + ' did not interrupt')
      const hp = battle.bossHp
      const dealt = battle.hitOpponent(p, 50, false)
      check(hp - battle.bossHp === dealt && dealt === Math.round(Math.round(50 * 1.18) * 1.3), 'downed head multiplier')
      advance(topple.duration + .8)
      check(battle.bossState === 'idle' && battle.protectedUntil > battle.elapsed, 'fall recovery')
    }
    setup(0, 6)
    battle.bossHp = ganmel.hp * .50
    advance(.1)
    check(battle.rage && battle.bossState === 'rage', 'rage threshold')

    setup(...starts.slam)
    guard = true
    battle.begin('slam')
    advance(1.0)
    check(greatsword.hp - battle.hp <= 5 && battle.stamina < greatsword.stamina, 'guard flow')
    setup(...starts.charge)
    battle.begin('charge')
    advance(.6)
    move.set(1, 0, 0)
    buttons.add('dodge')
    advance(1.85)
    check(battle.hp === greatsword.hp && battle.p.x > 2, 'charge lateral evade')

    setup(...starts.berserk)
    battle.rage = true
    battle.begin('berserk')
    let previous = false
    let safePasses = 0
    for (let i = 0; i < 650 && battle.id; i++) {
      if (battle.rolling && !previous) safePasses++
      previous = battle.rolling
      if (battle.bossState === 'windup' && battle.locked || battle.rolling) {
        move.set(battle.facing.z, 0, -battle.facing.x)
      } else move.set(0, 0, 0)
      tick()
    }
    check(safePasses === 3 && battle.hp === greatsword.hp && battle.bossState === 'fall', 'three safe passes')

    setup(23, 0)
    battle.m.set(19.7, 0, 0)
    battle.begin('charge')
    advance(2.1, () => check(!arena.blocksGround(battle.m.x, battle.m.z, .69), 'wall penetration'))
    check(!battle.rolling, 'wall stop')
    check(arena.architecture.length > 0, 'temple scenery bounds')
    for (const approach of [[0, 23], [23, 0], [-23, 0], [0, -23]]) {
      setup(...approach)
      battle.nextDecision = 0
      advance(12, () => check(!arena.blocksGround(battle.m.x, battle.m.z, .60), 'AI entered scenery'))
    }

    const situation = { distance: 2.5, angle: 0, nearTime: 0, awaySpeed: 0, flankSpace: true,
      forwardSpace: true, jumpSpace: true, chargeSpace: 10, raging: false, berserkUsed: false }
    check(chooseAttack(situation, [], id => id === 'slam') === 'slam', 'front range')
    check(chooseAttack({...situation, angle: Math.PI}, [], () => true) === 'sweep', 'back range')
    check(chooseAttack(situation, ['slam','slam'], id => id === 'slam') === undefined, 'repeat cap')
    check(chooseAttack({...situation, distance: 7, chargeSpace: 1, jumpSpace: false}, [], () => true) === undefined, 'blocked path')

    const flare = await FlareModel.load()
    const runs = []
    for (const weapon of ['greatsword', 'flare']) for (const style of ['normal','counter','novice']) {
      battle.selectHunter(weapon === 'flare' ? flare : undefined)
      setup(0, 8)
      battle.m.set(0, 0, -2)
      battle.nextDecision = .35
      battle.selectLockTarget(model)
      let afterHit = 0
      for (let i = 0; i < 70 * 60 && !battle.outcome; i++) {
        const distance = battle.lockTarget.distanceTo(battle.p)
        const toward = move.copy(battle.m).sub(battle.p).normalize()
        const danger = battle.bossState === 'windup' || battle.bossState === 'attack'
        const opening = battle.bossState === 'fall' || battle.bossState === 'recovery'
        const spell = weapon === 'flare' && style === 'counter' ? battle.flare.available : undefined
        const range = weapon === 'flare' ? spell ? spell.radius - .45 : 4.4 : 1.85
        const cadence = style === 'counter' ? 14 : style === 'novice' ? 31 : 21
        guard = false
        const landingDistance = battle.p.distanceTo(battle.landing)
        if (danger && battle.id === 'jump' && battle.locked && landingDistance < 2.85) {
          toward.set(1, 0, 0)
          if (Math.abs(battle.p.x) > 17) toward.set(-Math.sign(battle.p.x), 0, 0)
        } else if (danger && (battle.id === 'sweep' || battle.id === 'tremor') &&
                   distance < (battle.id === 'sweep' ? 3.4 : 4.2)) {
          toward.copy(battle.p).sub(battle.m).normalize()
        } else if (danger && ['charge','berserk','slam'].includes(battle.id) && battle.locked && distance < 8) {
          const lateral = (battle.p.x - battle.origin.x) * battle.facing.z - (battle.p.z - battle.origin.z) * battle.facing.x
          if (Math.abs(lateral) < 1.65) toward.set(battle.facing.z, 0, -battle.facing.x).multiplyScalar(lateral < 0 ? -1 : 1)
          else toward.set(0, 0, 0)
        } else if (distance < range) toward.set(0, 0, 0)
        if (danger && battle.rolling && style === 'counter' && distance < 2.2 && weapon === 'greatsword' && battle.playerState === 'free') buttons.add('attack')
        if (!danger && distance < range + .7 && (opening || i >= afterHit) && i % cadence === 0) {
          if (spell && distance < spell.radius - .15) buttons.add('charge')
          else if (!spell) buttons.add('attack')
          afterHit = i + (style === 'counter' ? 0 : style === 'novice' ? 43 : 25)
        }
        tick()
        buttons.clear()
      }
      runs.push({weapon, style, outcome: battle.outcome, seconds: +battle.elapsed.toFixed(2), remaining: battle.bossHp, hp: battle.hp})

    }
    return { damage, runs }
  })
  console.log(JSON.stringify(result, null, 2))
  for (const run of result.runs) assert.equal(run.outcome, 'victory', JSON.stringify(run))

  const mobile = devices['iPhone 13 landscape']
  const app = await browser.newPage({ ...mobile, viewport: { width: 844, height: 390 } })
  const errors = []
  app.on('pageerror', error => errors.push(error.message))
  await app.route('**/rest/v1/rpc/hunt_*', route => {
    const url = route.request().url()
    const json = url.endsWith('begin_run') ? '00000000-0000-4000-8000-000000000000'
      : url.endsWith('finish_run') ? 43000 : []
    return route.fulfill({ status: 200, json })
  })
  await app.goto(origin + '/?test')
  await app.locator('[data-cmd=hunters]').tap()
  await app.locator('[data-hunter=greatsword]').tap()
  await app.locator('button[data-difficulty="1"]').tap()
  const quest = app.locator('[data-monster=ganmel]')
  if (!(await quest.isVisible())) await app.getByRole('button', {name: '次へ'}).tap()
  await quest.tap()
  await app.getByText('古代神殿跡地', {exact:true}).waitFor()
  await app.locator('[data-cmd=start]').tap()
  await app.waitForFunction(() => document.body.dataset.screen === 'battle' && window.huntTest?.battle.monster.data.id === 'ganmel')
  assert.ok(await app.locator('img[src$="/ganmel.webp"]').first().evaluate(image => image.complete && image.naturalWidth > 0))
  await app.evaluate(() => {
    const {battle} = window.huntTest
    battle.hitOpponent(battle.monster.parts[0], 5000, false)
  })
  await app.waitForFunction(() => document.body.dataset.screen === 'victory')
  assert.ok(await app.evaluate(() => JSON.stringify(localStorage).includes('ganmel')))
  await app.locator('[data-cmd=retry]').tap()
  await app.waitForFunction(() => document.body.dataset.screen === 'battle' && window.huntTest.battle.bossHp === 1200)
  assert.deepEqual(errors, [])
  console.log('Mobile Chromium: select, start, icon, result, local record, retry')
} finally {
  await browser.close()
}
