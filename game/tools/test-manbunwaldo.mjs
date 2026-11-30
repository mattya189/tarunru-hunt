import assert from 'node:assert/strict'

const { chromium, webkit, devices } = await import(process.env.HUNT_PLAYWRIGHT ?? 'playwright')
const origin = process.env.HUNT_URL ?? 'http://127.0.0.1:5173'
const mobile = !!process.env.HUNT_WEBKIT
const browser = mobile
  ? await webkit.launch({ executablePath: process.env.HUNT_WEBKIT })
  : await chromium.launch(process.env.HUNT_CHROMIUM ? {
    executablePath: process.env.HUNT_CHROMIUM,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  } : {})

try {
  const context = await browser.newContext(mobile
    ? { ...devices['iPhone 13 landscape'], serviceWorkers: 'block' }
    : { viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    if (url.pathname.includes('/rest/v1/rpc/')) {
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: [] })
    }
    return route.abort()
  })
  const page = await context.newPage()
  await page.addInitScript(() => {
    window.huntTracks = []
    window.Audio = new Proxy(window.Audio, {
      construct(target, args) {
        const element = Reflect.construct(target, args)
        window.huntTracks.push(element)
        return element
      },
    })
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/manbunwaldo-qa', route => route.fulfill({ contentType: 'text/html', body: '<main id="numbers"></main>' }))
  await page.addInitScript(rank=>localStorage.setItem('megane-hunt-guild-v1',JSON.stringify({rank,cleared:[]})),3)
  await page.goto(origin + '/manbunwaldo-qa')
  const result = await page.evaluate(async () => {
    const [{ MonsterModel }, { HunterModel }, { FlareModel }, { ReaperModel }, { Arena }, { fieldFor }, { Effects },
      { greatsword }, { ManbunwaldoBattle }, { manbunwaldo, moves, rageOdds, duration, flightHeights }, { flareSpells },
      { soulSiphon, shadowReap, deathline }, { Vector3 }, { HuntCamera }] = await Promise.all([
      import('/src/monster-model.ts'), import('/src/hunter.ts'), import('/src/flare/model.ts'),
      import('/src/reaper/model.ts'), import('/src/world.ts'), import('/src/fields.ts'), import('/src/effects.ts'),
      import('/src/config.ts'), import('/src/manbunwaldo/battle.ts'), import('/src/manbunwaldo/config.ts'),
      import('/src/flare/combat.ts'), import('/src/reaper/combat.ts'), import('/node_modules/.vite/deps/three.js'), import('/src/camera.ts'),
    ])
    const check = (condition, label) => { if (!condition) throw new Error(label) }
    const step = 1 / 60
    const arena = new Arena(fieldFor(manbunwaldo.fieldId))
    await arena.prepare()
    check(arena.data.id === 'FIELD_004' && !arena.blocksGround(0, 0, 2), 'Heian Ruins open courtyard')
    const [model, flare, scythe] = await Promise.all([MonsterModel.load(manbunwaldo), FlareModel.load(), ReaperModel.load()])
    const battle = new ManbunwaldoBattle(model, new HunterModel(), arena, new Effects(), greatsword)
    check(model.details.bones.length === 60 && model.details.clips.length === 0, 'source rig and absence of embedded clips')
    const actions = new Set()
    let guard = false, charge = false, release = false
    const move = new Vector3()
    const input = {
      has: key => actions.has(key), take: key => actions.delete(key),
      held: key => key === 'guard' ? guard : key === 'charge' ? charge : actions.has(key),
      movement: output => { output.x = -move.x; output.y = -move.z },
      takeChargeRelease: () => { const value = release; release = false; return value },
      takeChargeCancel: () => false, clearCombatBuffer: () => actions.clear(),
      updateGestures: () => {}, cancelGestures: () => {},
    }
    const tick = () => battle.update(step, input, 0)
    const advance = (seconds, before) => {
      for (let i = 0; i < Math.ceil(seconds / step); i++) { before?.(i); tick() }
    }
    const setup = (x, z, ice = false) => {
      battle.selectHunter()
      battle.reset()
      battle.ready()
      battle.nextThink = Infinity
      battle.m.set(0, 0, 0)
      battle.p.set(x, 0, z)
      battle.previousPlayer.copy(battle.p)
      battle.rage = ice
      battle.rageDeadline = Infinity
      model.setEnraged(ice)
      move.set(0, 0, 0)
      guard = charge = release = false
      actions.clear()
    }
    const originalRandom = Math.random
    const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))
    let seed = 10821
    const seeded = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
    Math.random = () => .999
    const attackResults = []
    const spots = { double: 5.4, slam: 5.1, spin: 5.7, wave: 8.5, reverse: 2.3, thrust: 5.25,
      breath: 5, fracture: 5.2, drop: 6.2, spiral: 9, spread: 5.2 }
    for (const id of Object.keys(moves)) {
      const ice = ['fracture', 'drop', 'spiral'].includes(id)
      const z = spots[id]
      setup(0, z, ice)
      battle.begin(id)
      const camera = new HuntCamera(arena)
      camera.resize(844, 390)
      battle.selectLockTarget(model)
      camera.reset(battle)
      let air = 0, damage = 0, peak = 0, maxHead = 0, maxFoot = 0
      advance(duration(id, 'wind', ice) + duration(id, 'active', ice) + (id === 'fracture' ? 1.08 : id === 'wave' ? .9 : .07), () => {
        battle.p.set(0, 0, z)
        if (id === 'spread') { damage += greatsword.hp - battle.hp; battle.hp = greatsword.hp }
        if (battle.airborne) {
          air += step
          peak = Math.max(peak, battle.cameraFlightHeight)
          camera.update(step, battle, 0, 0)
          if (battle.cameraFlightHeight > 3) {
            maxHead = Math.max(maxHead, Math.abs(model.parts[0].center.clone().project(camera.camera).y))
            maxFoot = Math.max(maxFoot, Math.abs(battle.p.clone().project(camera.camera).y))
          }
        }
      })
      check(battle.phase === 'rest', id + ' reaches recovery')
      damage += greatsword.hp - battle.hp
      check(damage > 0, id + ' contact at the marked position')
      if (id === 'reverse' || id === 'drop') check(air >= 1 && air <= 2, id + ' normal flight duration')
      if (id === 'spiral') check(!battle.rage && battle.restLength === 3.5, 'spiral ends rage and grants fatigue')
      if (id === 'spread') check(battle.attackToken.hits.size === 6, 'all six spread impacts')
      if (id === 'spread') check(battle.attentionLevel === 0 && battle.restLength === 3, 'spread empties meter and grants fatigue')
      if (id === 'fracture') check(battle.attackToken.hits.size === 2, 'tail and delayed crystal damage')
      if (id in flightHeights) {
        check(Math.abs(peak - flightHeights[id]) < .14, id + ' reaches planned peak height ' + peak)
        check(maxHead < .99 && maxFoot < .99, id + ' keeps both fighters in view ' + maxHead + ' ' + maxFoot)
      }
      attackResults.push({ id, damage, impacts: [...battle.attackToken.hits], air: +air.toFixed(2),
        peak: +peak.toFixed(2), frame: +Math.max(maxHead, maxFoot).toFixed(2) })
    }
    setup(0, 5.2, true)
    battle.begin('double')
    const wind = duration('double', 'wind', true)
    advance(wind + .03, () => battle.p.set(0, 0, 7.9))
    advance(duration('double', 'active', true) + .02, () => battle.p.set(0, 0, 4.6))
    check([0, 1, 2].every(index => battle.attackToken.hits.has(index)),
      'ice version connects all three strikes, got ' + [...battle.attackToken.hits])
    check(battle.attentionLevel === 8, 'multi-hit move adds attention once')

    setup(0, 5.1)
    battle.pose({})
    const oldTail = battle.path.at(-3).clone()
    battle.begin('slam')
    battle.yawLocked = true
    battle.p.set(oldTail.x, 0, oldTail.z)
    advance(.12)
    check(battle.hp === greatsword.hp, 'tail warning precedes damage')
    advance(.53, () => battle.p.set(oldTail.x, 0, oldTail.z))
    check(battle.attackToken.hits.has(-1) && battle.hp < greatsword.hp, 'turning tail hits at its original position')
    const afterSweep = battle.hp
    advance(.18, () => battle.p.set(oldTail.x, 0, oldTail.z))
    check(battle.hp === afterSweep, 'turning tail hits only once and does not leave lingering damage')

    setup(0, 9)
    battle.pose({})
    const turns = []
    for (const id of ['slam', 'breath', 'double', 'spin', 'reverse', 'thrust', 'fracture', 'spread']) {
      battle.hp = greatsword.hp
      let facing = battle.visualYaw, traveled = 0
      battle.begin(id)
      advance(duration(id, 'wind', false) + step, () => {
        traveled += wrap(battle.visualYaw - facing)
        facing = battle.visualYaw
      })
      if (id !== 'breath') turns.push(Math.sign(traveled))
    }
    check(turns.join(',') === '-1,1,-1,1,-1,1,-1', 'turns alternate across moves and do not count breath')
    setup(0, 9)
    battle.begin('wave')
    check(battle.windTravel < 0, 'retry resets the turning direction')

    setup(0, 5)
    for (let i = 0; i < 2; i++) {
      battle.begin('breath')
      advance(1.80, () => battle.p.set(0, 0, 5))
      if (i === 0) check(battle.hp > 0 && battle.hp < greatsword.hp / 2, 'one heavy impact costs over half health')
    }
    check(battle.outcome === 'failure', 'two heavy impacts defeat a full-health player')
    for (const id of ['spin', 'thrust', 'wave']) {
      setup(0, id === 'spin' ? 1.9 : id === 'thrust' ? 5.25 : 8.5)
      battle.begin(id)
      advance(duration(id, 'wind', false) + duration(id, 'active', false) + .48, () => {
        if (battle.yawLocked && id === 'thrust') battle.p.x = 1.9
        if (battle.yawLocked && id === 'wave') battle.p.x = 1.38
      })
      check(battle.hp === greatsword.hp, id + ' safe route')
    }
    setup(29, 0)
    battle.m.set(23, 0, 0)
    check(!battle.escapeAvailable('spread', Math.PI / 2), 'spread rejects an exit blocked by the arena edge')
    setup(0, 5)
    guard = true
    const staminaBeforeBreath = battle.stamina
    battle.selectLockTarget(model)
    battle.begin('breath')
    for (let i = 0; i < 115 && battle.hp === greatsword.hp; i++) tick()
    check(greatsword.hp - battle.hp === 16 && battle.stamina === staminaBeforeBreath - 15,
      'guarded breath costs 16 HP and 15 stamina')
    check(battle.attentionLevel === 0 && battle.hitCount === 0, 'guarded damage does not build rage or attention')
    setup(0, 5)
    battle.guard = true
    battle.playerYaw = Math.PI
    const heavy = { damage: 60, knockdown: true }
    const stamina = battle.stamina
    check(battle.resolvePlayerDamage(heavy, battle.m, 1, 1, 'ignore-hit-immunity') === 'guarded' &&
      battle.hp === greatsword.hp - 14 && battle.stamina === stamina - 23,
      'former dodge-only attacks follow guard rules and heavy hits cost 23 stamina')
    setup(0, 5)
    battle.guard = true
    battle.playerYaw = Math.PI
    check(battle.resolvePlayerDamage({damage: 1, knockdown: false}, battle.m, 1, 1, {push: 0}) === 'guarded' &&
      battle.hp === greatsword.hp - 1, 'guarded hits deal at least 1 HP')
    setup(0, 5)
    battle.guard = true
    battle.playerYaw = Math.PI
    battle.stamina = 14
    check(battle.resolvePlayerDamage(heavy, battle.m, 1) === 'hit' && battle.hp === greatsword.hp - 60 &&
      battle.stamina === 14, 'insufficient stamina fails guard')
    setup(0, 5)
    battle.playerState = 'dodge'
    battle.pt = .12
    const impact = () => ({ id: 'thrust', ice: false, hits: new Set() })
    const dodged = impact()
    battle.hit(dodged, 0, 24, 'normal', battle.m)
    check(dodged.hits.size === 0 && battle.attentionLevel === 0 && battle.hitCount === 0, 'dodge prevents buildup')
    setup(0, 5)
    battle.bossHp = 1
    advance(1)
    check(!battle.rage && battle.hitCount === 0, 'rage independent of remaining monster HP')
    for (let i = 0; i < rageOdds.length; i++) {
      setup(0, 5)
      battle.hitCount = i
      Math.random = () => rageOdds[i] - .001
      battle.hit(impact(), 0, 24, 'normal', battle.m)
      check(battle.rageQueued, 'rage success at probability step ' + (i + 1))
      if (i < 6) {
        setup(0, 5)
        battle.hitCount = i
        Math.random = () => rageOdds[i] + .001
        battle.hit(impact(), 0, 24, 'normal', battle.m)
        check(!battle.rageQueued, 'rage failure at probability step ' + (i + 1))
      }
    }
    Math.random = () => .999
    setup(0, 5)
    for (let i = 0; i < 4; i++) {
      battle.immune = 0
      battle.hit(impact(), 0, 1, 'heavy', battle.m)
    }
    check(battle.attentionLevel === 100 && battle.spreadQueued, 'attention cap queues spread')
    advance(2)
    check(battle.attentionLevel === 100, 'attention does not decay')
    const contact = () => 0
    setup(0, 3)
    const before = battle.bossHp
    const realVolume = battle.strikeDistanceSquared
    battle.strikeDistanceSquared = contact
    battle.airborne = true
    battle.selectLockTarget(model)
    check(battle.lock && battle.reticleTargets[0] === model, 'lock persists in the air')
    for (const charged of [false, true]) {
      battle.beginSwing(charged ? 3 : 0, charged)
      battle.pt = battle.strike.windup + .01
      battle.strikeMonster()
      check(!battle.struck && battle.bossHp === before, 'greatsword swing and charge air misses')
    }
    battle.pt = .35
    battle.strikeWithAdvancingSlash()
    check(battle.skillTargets.size === 0, 'advancing slash air miss')
    battle.selectHunter(flare)
    const magic = battle.flare
    magic.launch(new Vector3(0, 1.6, 4), Math.PI)
    magic.tick(.11, arena, (volume, damage) => battle.strikeWithMagic(volume, damage))
    check(magic.shot.visible && magic.energy === 0 && battle.bossHp === before, 'projectile continues without an energy gain')
    for (const spell of flareSpells) {
      check(battle.strikeWithMagic(contact, spell.damage, spell.name) === -1 && battle.bossHp === before, spell.name + ' air miss')
    }
    check(battle.strikeWithMagic(contact, 80, '残火跳び') === -1, 'ember hop air miss')
    battle.selectHunter(undefined, scythe)
    battle.hp = 50
    for (const strike of [battle.reaper.strike, shadowReap, soulSiphon, deathline]) {
      battle.beginReaperStrike(0, strike)
      battle.pt = strike.windup + .01
      battle.strikeWithScythe(battle.reaper)
      check(battle.reaper.soul === 0 && battle.hp === 50 && battle.reaper.targets.size === 0 && battle.bossHp === before,
        strike.label + ' air miss')
    }
    battle.airborne = false
    battle.strikeWithScythe(battle.reaper)
    check(battle.bossHp < before && battle.hp > 50, 'reaper hits and drains after landing')
    battle.strikeDistanceSquared = realVolume

    setup(0, 6.2, true)
    battle.selectHunter(flare)
    battle.begin('drop')
    advance(.88)
    check(battle.airborne, 'drop is airborne with actual flight step')
    battle.p.copy(battle.landingPoint).x += 4.5
    const hpAtLanding = battle.bossHp
    battle.bt = duration('drop', 'active', true) - step / 2
    battle.flare.energy = 300
    battle.flare.begin(false, true, battle.elapsed, true)
    battle.playerState = 'cast'
    battle.pt = 1.20 - step / 2
    tick()
    check(!battle.airborne && battle.bossHp < hpAtLanding, 'Flare III connects exactly on landing')


    setup(0, 9, true)
    battle.nextThink = 0
    battle.attention = 100
    battle.spiralQueued = battle.spreadQueued = true
    tick()
    check(battle.attackToken?.id === 'spiral', 'rage finisher wins the shared reservation')
    advance(4.35, () => battle.p.set(8.5, 0, 11))
    check(!battle.rage && battle.attentionLevel === 100 && battle.spreadQueued && battle.specialReady > battle.elapsed + 7,
      'spread stays reserved and attention remains full')
    const firstSpecialEnd = battle.specialReady - 8
    let firedAt
    advance(28, () => {
      battle.p.set(6, 0, 16)
      battle.hp = greatsword.hp
      if (firedAt === undefined && battle.attackToken?.id === 'spread') firedAt = battle.elapsed
    })
    check(firedAt >= firstSpecialEnd + 8, 'queued spread respects the eight-second gap')
    setup(0, 5)
    battle.begin('spread')
    advance(8.1, () => { if (battle.elapsed > .15) move.set(0, 0, 1); if (battle.p.z >= 13) move.set(0, 0, 0) })
    check(battle.hp === greatsword.hp, 'radial escape from spread')
    function setupStraightSpiral(side = 1) {
      setup(0, 9, true)
      battle.nextTailSide = side
      battle.begin('spiral')
      battle.landingPoint.set(0, 0, 13.7)
      battle.yawLocked = true
    }
    for (const side of [1, -1]) {
      setupStraightSpiral(side)
      const hits = []
      const hit = battle.hit
      battle.hit = function (token, index, damage, ...args) {
        const before = this.hp
        hit.call(this, token, index, damage, ...args)
        if (this.hp < before) hits.push({ index, label: args.at(-1), health: this.hp })
      }
      for (let i = 0; i < Math.ceil(4.4 / step); i++) {
        battle.p.set(17, 0, 9)
        if (battle.phase === 'active' && battle.bt > 1.57 && battle.cameraFlightHeight <= 2.3 && !hits.length) {
          for (const point of battle.path) {
            if (Math.abs(point.x) < 2.7 || point.y < -.1 || point.y > 1.75) continue
            battle.p.set(point.x, 0, point.z)
            break
          }
        }
        tick()
      }
      battle.hit = hit
      check(hits.length === 1 && hits[0].index === 0 && hits[0].label?.endsWith('尾刃'),
        'the tail alone scores one charge hit on side ' + side + ' (' + JSON.stringify(hits) + ')')
    }
    for (const side of [1, -1]) {
      setup(0, 8, true)
      battle.nextTailSide = side
      battle.begin('spiral')
      advance(4.15, () => { if (battle.yawLocked) move.set(1, 0, 0); if (battle.p.x >= 7.6) move.set(0, 0, 0) })
      check(battle.hp === greatsword.hp, 'sideways escape from spiral on side ' + side)
    }

    const runs = []
    for (const hunter of ['greatsword', 'flare', 'reaper']) {
      const skilled = hunter === 'flare'
      setup(0, 3)
      seed = 10821
      Math.random = seeded
      battle.reset()
      battle.selectHunter(hunter === 'flare' ? flare : undefined, hunter === 'reaper' ? scythe : undefined)
      battle.selectLockTarget(model)
      let cooldown = 0, air = 0, ice = 0, sidestepFor, approachFor
      let lastMove
      const stepSide = new Vector3()
      for (let i = 0; i < 220 / step && !battle.outcome; i++) {
        guard = false
        if (battle.airborne) air += step
        if (battle.rage) ice += step
        const distance = Math.hypot(battle.m.x - battle.p.x, battle.m.z - battle.p.z)
        const desired = hunter === 'flare' ? (skilled ? 3.05 : 4.55) : 1.8
        move.copy(battle.m).sub(battle.p).setY(0).normalize()
        const id = battle.attackToken?.id
        const active = battle.phase === 'active'
        const danger = active && id && battle.bt < (id === 'spread' ? 5.9 : 1.1)
        const rest = battle.phase === 'rest'
        const w = battle.phase === 'wind'
        const late = w && battle.bt > duration(id, 'wind', battle.rage) * .51
        const tailTell = w && ['double', 'slam', 'spin', 'wave', 'reverse', 'thrust', 'fracture'].includes(id)
        if (battle.attackToken !== lastMove) {
          sidestepFor = approachFor = undefined
          lastMove = battle.attackToken
        }
        if (id === 'spread' && (w || active)) {
          move.copy(battle.p).sub(battle.origin).setY(0)
          if (move.length() < 12) move.normalize()
          else move.set(0, 0, 0)
        } else if (id === 'spiral' && (late || active)) {
          stepSide.set(Math.cos(battle.bossYaw), 0, -Math.sin(battle.bossYaw))
          const across = move.copy(battle.p).sub(battle.origin).dot(stepSide)
          if (Math.abs(across) < 7.6) move.copy(stepSide).multiplyScalar(across < 0 ? -1 : 1)
          else move.set(0, 0, 0)
        } else if (id === 'drop' && (battle.airborne || late) && distance < 11) {
          move.copy(battle.p).sub(battle.landingPoint).setY(0)
          if (move.lengthSq() < .1) move.set(1, 0, 0)
          if (move.length() < 4.1) move.normalize()
          else move.set(0, 0, 0)
        } else if (hunter !== 'flare' && w && !late && distance >= 3.2 && distance < 6.2 &&
          id !== 'wave' && id !== 'slam' && id !== 'drop') {
          if (skilled && battle.playerState === 'free' && battle.stamina >= 57 && approachFor !== id) {
            actions.add('dodge')
            approachFor = id
          }
        } else if ((tailTell || danger || late) && distance < 8.7 &&
          (!battle.airborne || id === 'reverse' && battle.bt < duration(id, 'active', battle.rage) * .40)) {
          if ((id === 'wave' && distance >= 6 || id === 'slam' && distance > 4.3) &&
            battle.playerState === 'free' && (skilled || !active)) {
            move.set(move.z, 0, -move.x)
            if (late && skilled && sidestepFor !== id && battle.stamina > 48) {
              actions.add('dodge')
              sidestepFor = id
            }
          } else if (battle.stamina >= 15) {
            guard = true
            if (hunter === 'flare' || distance <= desired) move.set(0, 0, 0)
          }
        } else if (distance <= desired || battle.drinking) move.set(0, 0, 0)
        if (battle.playerState === 'charge' && battle.chargeValue >= (skilled ? 1 : .55)) release = true
        cooldown = Math.max(0, cooldown - step)
        const restRemaining = rest ? (battle.continuation ? Math.min(.72, battle.restLength) : battle.restLength) - battle.bt : 0
        const opening = !battle.airborne && !guard && (restRemaining >= (hunter === 'greatsword' ? .37 : .30) ||
          battle.phase === 'ready' && (hunter === 'flare' && distance > 4 || distance < 2.55) ||
          w && !tailTell && !late && hunter === 'flare' && distance > 6.7)
        const safePotion = restRemaining >= (hunter === 'reaper' ? 1.10 : 1.54) || distance > 12
        if (battle.canDrinkPotion && battle.hp < (hunter === 'reaper' ? battle.weapon.hp - 39 : 78) && safePotion) actions.add('potion')
        else if (opening && cooldown === 0 && (battle.playerState === 'free' || skilled && battle.playerState === 'swing')) {
          if (hunter === 'flare' && distance < 6.9) {
            if (battle.flare.energy >= 295 && distance <= 5.5 && (rest || skilled)) actions.add('charge')
            else actions.add('attack')
            cooldown = skilled ? .66 : 1.11
          } else if (hunter === 'greatsword' && distance <= 2.75) {
            if (restRemaining > (skilled ? 1.62 : 1.25) && battle.playerState === 'free') {
              charge = true
              actions.add('charge')
            } else actions.add('attack')
            cooldown = skilled ? .40 : .86
          } else if (hunter === 'reaper' && distance <= 2.68) {
            if (battle.reaper.ready && rest) actions.add('deathline')
            else if (battle.hp <= battle.weapon.hp - 12 && rest) actions.add('siphon')
            else {
              if (skilled && rest && battle.hp > 45) actions.add('blood')
              actions.add('attack')
            }
            cooldown = skilled ? .36 : .69
          }
        }
        tick()
      }
      runs.push({ hunter, skilled, outcome: battle.outcome, time: +battle.elapsed.toFixed(1), gap: +battle.p.distanceTo(battle.m).toFixed(1), air: +air.toFixed(1),
        ice: +ice.toFixed(1), playerHp: battle.hp, bossHp: battle.bossHp })
    }
    Math.random = originalRandom
    return { attackResults, runs }
  })
  console.log(JSON.stringify(result, null, 2))
  assert.ok(result.runs.every(run => run.outcome === 'victory'), 'all three hunting styles can clear')
  assert.ok(result.runs.every(run => run.time <= 140), 'guarding and dodging leave enough time to counter')

  await page.goto(origin + '/?test=1')
  await page.locator('[data-cmd="quest-menu"]').click({ timeout: 35_000 })
  await page.locator('[data-cmd="normal-entry"]').click({ timeout: 35_000 })
  await page.locator('[data-story=emperor-rule]').click()
  await page.locator('[data-boss="manbunwaldo"]').click()
  await page.getByRole('heading', { name: '灰を降らせる勅令' }).waitFor()
  await page.locator('[data-cmd="start"]').click()
  await page.locator('[data-hunter="reaper"]').click()
  await page.waitForFunction(() => window.huntTest?.battle.monster.data.id === 'manbunwaldo' &&
    !document.querySelector('#attention').hidden, null, { timeout: 40_000 })
  assert.equal(await page.locator('#attention-fill').getAttribute('aria-valuenow'), '0')
  assert.equal(await page.evaluate(() => window.huntTest.battle.field.data.name), '平安廃墟')
  const music = await page.evaluate(() => {
    const track = window.huntTracks.find(track => track.src.endsWith('/seijin-shikkaku.m4a'))
    return { chosen: !!track, loop: track?.loop, support: track?.canPlayType('audio/mp4; codecs="mp4a.40.2"') }
  })
  assert.equal(music.chosen, true)
  assert.equal(music.loop, true)
  if (music.support) {
    await page.waitForFunction(() => window.huntTracks.some(track =>
      track.src.endsWith('/seijin-shikkaku.m4a') && track.currentTime > .05 && !track.paused), null, { timeout: 15000 })
  }
  console.log('Dedicated Manbunwaldo BGM:', music)
  const rendering = await page.evaluate(() => new Promise(resolve => {
    const samples = []
    let previous = performance.now()
    function frame(now) {
      samples.push(now - previous)
      previous = now
      if (samples.length < 30) requestAnimationFrame(frame)
      else {
        samples.sort((a, b) => a - b)
        resolve({ medianMs: samples[15], p95Ms: samples[28],
          contextLost: window.huntTest.renderer.getContext().isContextLost(), width: innerWidth, height: innerHeight })
      }
    }
    requestAnimationFrame(frame)
  }))
  assert.equal(rendering.contextLost, false)
  const originalTrack = await page.evaluateHandle(() => window.huntTracks.find(track => track.src.endsWith('/seijin-shikkaku.m4a')))
  await page.locator('#pause').click()
  const pausedAt = await originalTrack.evaluate(track => {
    if (!track.paused) throw new Error('pause must stop the BGM')
    return track.currentTime
  })
  await page.locator('[data-cmd="resume"]').click()
  if (music.support) {
    await page.waitForFunction(({ track, pausedAt }) => !track.paused && track.currentTime > pausedAt + .05,
      { track: originalTrack, pausedAt }, { timeout: 15000 })
  }
  await page.locator('#pause').click()
  await page.locator('[data-cmd="title"]').click()
  await page.locator('[data-cmd="quest-menu"]').click()
  await page.locator('[data-cmd="normal-entry"]').click()
  await page.locator('[data-story=emperor-rule]').click()
  await page.locator('[data-boss="shikouki"]').click()
  await page.locator('[data-cmd="start"]').click()
  await page.locator('[data-hunter="greatsword"]').click()
  await page.waitForFunction(track => track.src.endsWith('/shadow-protocol.mp3'), originalTrack)
  assert.deepEqual(errors, [])
  console.log('Quest selection, Reaper, field, meter and WebGL:', rendering)
} finally {
  await browser.close()
}
