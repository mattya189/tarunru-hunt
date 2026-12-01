import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const executablePath = process.env.CHROMIUM_PATH
const browser = await chromium.launch(executablePath ? { executablePath, args: ['--no-sandbox'] } : {})
const origin = process.env.GAME_URL ?? 'http://127.0.0.1:5173'
try {
  const page = await browser.newPage({ hasTouch: true })
  await page.route('**/just-guard-test', route => route.fulfill({
    contentType: 'text/html',
    body: '<button data-action="guard">ガード</button><canvas></canvas>',
  }))
  await page.goto(origin + '/just-guard-test')
  const results = await page.evaluate(async () => {
    const [{ Battle, battleStep }, { Controls }, { greatsword }, { MimicCombat }, { BattleAudio }, { Vector3, Group }] = await Promise.all([
      import('/src/battle.ts'), import('/src/input.ts'), import('/src/config.ts'),
      import('/src/mimic/combat.ts'), import('/src/battle-audio.ts'), import('/node_modules/three/build/three.module.js'),
    ])
    const button = document.querySelector('button')
    button.setPointerCapture = () => {}
    const input = new Controls(document.querySelector('canvas'), { value: { x: 0, y: 0 }, reset() {} })
    input.enabled = true
    const key = (type, repeat = false) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyL', repeat, cancelable: true }))
    const touch = type => button.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', cancelable: true }))
    class TestBattle extends Battle { updateBoss() {} }
    const hitLog = []
    const fx = { clear() {}, sound() {}, ring() {}, endBlade() {}, hit(_p, damage, label, _color, _heavy, _player, sound) { hitLog.push({ damage, label, sound }) } }
    const hunter = { root: new Group(), pose() {}, blade() {} }
    const boss = { root: new Group(), data: { hp: 100, radius: 1, power: 1 }, setEnraged() {}, animate() {} }
    const arena = { data: { playerSpawn: [0, 0], monsterSpawn: [0, -5] }, resolve() {} }
    const battle = new TestBattle(boss, hunter, arena, fx, greatsword)
    const reset = (mimic = false) => {
      input.clear()
      battle.mimic = mimic ? new MimicCombat({}, new Group()) : undefined
      battle.reset()
      hitLog.length = 0
    }
    const tick = (count = 1) => {
      for (let i = 0; i < count; i++) { battle.update(battleStep, input, 0); input.endFrame() }
    }
    const hit = (data = {}, effect, [x, z] = [0, -5]) => {
      const before = battle.stamina
      const result = battle.resolvePlayerDamage({ damage: 50, knockdown: false, ...data }, new Vector3(x, 0, z), 1, 1, effect)
      return { result, ...hitLog.at(-1), cost: before - battle.stamina }
    }

    reset()
    key('keydown')
    tick(14) // 13 steps since the press: still within 0.22 s.
    const just = hit()
    const followup = hit({}, 'ignore-hit-immunity')
    reset()
    key('keydown')
    tick()
    hit()
    key('keyup')
    key('keydown')
    tick()
    const rearmAfterSuccess = hit({}, 'ignore-hit-immunity')
    const afterMiss = (wait, mimic = false) => {
      reset(mimic)
      touch('pointerdown')
      tick()
      touch('pointerup')
      touch('pointerdown')
      tick() // Release and re-press in a single frame must still count as a miss.
      if (wait === 0) return hit()
      for (let i = 1; i < wait; i++) {
        touch('pointerup')
        touch('pointerdown')
        tick()
      }
      touch('pointerup')
      touch('pointerdown')
      tick()
      return hit()
    }
    const spamFirst = afterMiss(0)
    const spamDuringCooldown = afterMiss(14)
    const spamAfterCooldown = afterMiss(15)
    const mimicSpamDuringCooldown = afterMiss(14, true)
    const mimicSpamAfterCooldown = afterMiss(15, true)
    const afterTimeout = (wait, repress = true) => {
      reset()
      key('keydown')
      tick(wait)
      if (repress) {
        key('keyup')
        key('keydown')
      }
      tick()
      return hit()
    }
    const timeoutLock = afterTimeout(28)
    const timeoutRecovered = afterTimeout(29)
    const timeoutStillHeld = afterTimeout(30, false)
    reset()
    key('keydown')
    tick(14)
    key('keydown', true)
    touch('pointerdown')
    tick() // 14 steps since the press: already outside 0.22 s.
    const held = hit()
    reset()
    touch('pointerdown')
    touch('pointerup')
    tick()
    const tapped = hit({ guardDamage: 5 })
    reset()
    touch('pointerdown')
    touch('pointercancel')
    tick()
    const cancelled = hit()
    const otherDirections = Object.fromEntries(Object.entries({ behind: [0, 5], left: [-5, 0], right: [5, 0] }).map(([name, source]) => {
      reset()
      key('keydown')
      tick()
      const precise = hit({}, undefined, source)
      reset()
      key('keydown')
      tick(15) // Beyond the just-guard window; held guard should still work.
      const normal = hit({}, undefined, source)
      return [name, { precise, normal }]
    }))
    reset()
    key('keydown')
    tick()
    const unblockable = hit({ unblockable: true, guardDamage: 0 })
    reset()
    key('keydown')
    tick()
    const status = hit({}, 'status-expiry')
    reset()
    key('keydown')
    tick()
    const minimum = hit({ damage: 2 })
    reset()
    key('keydown')
    tick()
    battle.stamina = 2
    const broken = { ...hit(), state: battle.playerState }
    reset(true)
    battle.mimic.points = 29
    key('keydown')
    tick(56)
    const mimic = { ...hit(), points: battle.mimic.points }
    reset(true)
    key('keydown')
    tick(62)
    const mimicExpired = { ...hit(), points: battle.mimic.points }

    const audio = new BattleAudio()
    button.onclick = () => {
      audio.unlock()
      window.justGuardAudioCheck = (async () => {
        await audio.ready()
        await audio.preparing
        audio.play('just-guard')
        return audio.isPlaying('just-guard')
      })()
    }
    return {
      just, followup, held, tapped, cancelled, otherDirections, unblockable, status, minimum, broken, mimic, mimicExpired,
      rearmAfterSuccess, spamFirst, spamDuringCooldown, spamAfterCooldown, mimicSpamDuringCooldown, mimicSpamAfterCooldown,
      timeoutLock, timeoutRecovered, timeoutStillHeld,
      maxStamina: greatsword.stamina,
    }
  })
  const { maxStamina, just, followup, held, tapped, cancelled, otherDirections, unblockable, status, minimum, broken, mimic, mimicExpired } = results
  assert.deepEqual(just, { result: 'guarded', damage: 6, label: 'ジャストガード', sound: 'just-guard', cost: maxStamina * .1 })
  assert.deepEqual(held, { result: 'guarded', damage: 12, label: '防御', sound: 'guard-hit', cost: maxStamina * .4 })
  assert.deepEqual(followup, held)
  assert.deepEqual(results.rearmAfterSuccess, just)
  for (const name of ['spamFirst', 'spamDuringCooldown', 'mimicSpamDuringCooldown', 'timeoutLock', 'timeoutStillHeld']) {
    assert.deepEqual(results[name], held, name)
  }
  for (const name of ['spamAfterCooldown', 'mimicSpamAfterCooldown', 'timeoutRecovered']) {
    assert.deepEqual(results[name], just, name)
  }
  assert.equal(tapped.sound, 'just-guard')
  assert.equal(tapped.damage, 2)
  for (const [direction, { precise, normal }] of Object.entries(otherDirections)) {
    assert.deepEqual(precise, just, direction)
    assert.deepEqual(normal, held, direction)
  }
  for (const hit of [cancelled, unblockable, status]) {
    assert.equal(hit.sound, 'hit-player')
    assert.equal(hit.cost, 0)
    assert.equal(hit.damage, 50)
  }
  assert.equal(minimum.damage, 1)
  assert.equal(broken.sound, 'just-guard')
  assert.equal(broken.state, 'guardBreak')
  assert.equal(mimic.sound, 'just-guard')
  assert.equal(mimic.points, 30)
  assert.equal(mimicExpired.sound, 'guard-hit')
  assert.equal(mimicExpired.points, 0)

  // Start Web Audio from a real browser gesture and verify the dedicated asset plays.
  await page.locator('button').click()
  const playing = await page.evaluate(() => window.justGuardAudioCheck)
  assert.equal(playing, true)
  console.log('Just guard gameplay, keyboard/touch inputs and success audio passed.')
} finally {
  await browser.close()
}
