import assert from 'node:assert/strict'

const { chromium, webkit, devices } = await import(process.env.HUNT_PLAYWRIGHT ?? 'playwright')
const useWebKit = process.env.HUNT_BROWSER === 'webkit'
const browser = useWebKit
  ? await webkit.launch({ executablePath: process.env.HUNT_WEBKIT })
  : await chromium.launch({ executablePath: process.env.HUNT_CHROMIUM,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const origin = process.env.HUNT_URL ?? 'http://127.0.0.1:5173'
const landscape = { width: 744, height: 320 }
const { defaultBrowserType, ...phone } = devices['iPhone 13']
const preferenceKey = 'shiosai-joystick'

try {
  const context = await browser.newContext({ ...phone, viewport: landscape })
  await context.route('https://*.supabase.co/**', route => route.fulfill({
    headers: { 'access-control-allow-origin': '*' }, json: [],
  }))
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(rank=>localStorage.setItem('megane-hunt-guild-v1',JSON.stringify({rank,cleared:[]})),3)
  await page.goto(origin + '/?test')
  const openEditor = async () => {
    await page.locator('[data-cmd="control-menu"]').tap()
    await page.locator('[data-cmd="joystick"]').tap()
    await page.getByRole('heading', { name: 'スティック調整' }).waitFor()
  }
  const setRange = (key, value) => page.locator('#joystick-' + key).evaluate((node, value) => {
    node.value = String(value)
    node.dispatchEvent(new Event('input', { bubbles: true }))
  }, value)
  const middle = async selector => {
    const { x, y, width, height } = await page.locator(selector).boundingBox()
    return { x: x + width / 2, y: y + height / 2 }
  }
  const getSettings = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)).joystick, preferenceKey)
  const stick = '.joystick-preview-surface .joystick-base'
  const zone = '.joystick-preview-surface .joystick-zone'
  const logicalCenter = () => page.locator(stick).evaluate(node => [node.style.left, node.style.top])
  const meter = () => page.locator('.joystick-reading meter').evaluate(node => node.value)
  const bearing = () => page.locator('.joystick-reading span').textContent()
  const steerPreview = async dx => {
    const { x, y } = await middle(stick)
    await page.mouse.move(x, y)
    await page.mouse.down()
    assert.equal(await meter(), 0, 'touchdown is neutral')
    await page.mouse.move(x + dx, y)
    const value = await meter()
    await page.mouse.up()
    assert.equal(await meter(), 0)
    return value
  }
  await openEditor()
  assert.equal(await page.locator('#panel').evaluate(node => node.scrollHeight - node.clientHeight), 0)
  const original = await page.locator(stick).boundingBox()
  const area = (await page.locator(zone).boundingBox()).width
  await setRange('size', 150)
  assert.ok(Math.abs((await page.locator(stick).boundingBox()).width / original.width - 1.5) < .015)
  assert.equal((await page.locator(zone).boundingBox()).width, area)
  await setRange('opacity', 30)
  assert.equal(await page.locator(stick).evaluate(node => getComputedStyle(node).opacity), '0.3')
  await page.locator('[data-preview="test"]').tap()
  assert.equal(await steerPreview(2), 0, 'sub-dead-zone finger drift must stay neutral')
  assert.ok((await steerPreview(5)) > .07, 'first short deliberate drag moves immediately')
  assert.ok((await steerPreview(10)) > .25 && (await steerPreview(10)) < .3)
  assert.ok((await steerPreview(30)) > .99, '30 CSS px reaches full speed at default sensitivity')
  assert.ok((await steerPreview(20)) > .6 && (await steerPreview(20)) < .68)
  const cancelled = await page.locator(zone).evaluate(node => {
    const {left,top,width,height} = node.getBoundingClientRect()
    const x=left+width/2, y=top+height/2
    const read=()=>Number(document.querySelector('.joystick-reading meter').value)
    const pointer=(target,type,clientX,id=101) => target.dispatchEvent(new PointerEvent(type,{
      pointerId:id,pointerType:'touch',button:0,buttons:1,clientX,clientY:y,bubbles:true,cancelable:true,
    }))
    const touch=(target,type,clientX,identifier=7) => {
      const event = new Event(type,{bubbles:true})
      Object.defineProperty(event,'changedTouches',{value:[{identifier, clientX, clientY:y}]})
      target.dispatchEvent(event)
    }
    pointer(node,'pointerdown',x)
    touch(node,'touchstart',x)
    pointer(window,'pointermove',x+45)
    const full=read()
    pointer(window,'pointercancel',x+45)
    const held=read()
    touch(window,'touchend',x+45,8)
    const otherEnded=read()
    touch(window,'touchmove',x+35)
    const steered=read()
    touch(window,'touchcancel',x+35)
    const stopped=read()
    pointer(node,'pointerdown',x,102)
    pointer(window,'pointermove',x+45,102)
    const unlinked=read()
    pointer(window,'pointercancel',x+45,102)
    return { full,held,otherEnded,steered,stopped,unlinked,unlinkedStopped:read() }
  })
  assert.ok(cancelled.full>.99 && cancelled.held>.99 && cancelled.otherEnded>.99)
  assert.ok(cancelled.steered>.6 && cancelled.steered<.68)
  assert.equal(cancelled.stopped,0)
  assert.ok(cancelled.unlinked>.99)
  assert.equal(cancelled.unlinkedStopped,0)
  await setRange('size', 60)
  assert.ok((await steerPreview(20)) > .6 && (await steerPreview(20)) < .68, 'display size does not change sensitivity')
  await setRange('sensitivity', 150)
  assert.ok((await steerPreview(20)) > .99)
  await setRange('sensitivity', 50)
  assert.ok((await steerPreview(40)) < .8)
  assert.ok((await steerPreview(50)) > .99, 'low sensitivity can still reach full speed inside the fixed radius')
  await setRange('deadZone', 20)
  assert.equal(await steerPreview(9), 0)
  await setRange('sensitivity', 100)
  await setRange('deadZone', 5)
  await page.locator('#joystick-follow').uncheck()
  const touchStart = await middle(stick)
  await page.mouse.move(touchStart.x, touchStart.y)
  await page.mouse.down()
  const stationary = await logicalCenter()
  await page.mouse.move(touchStart.x + 75, touchStart.y)
  assert.deepEqual(await logicalCenter(), stationary)
  assert.ok((await meter()) > .99)
  await page.mouse.move(touchStart.x + 65, touchStart.y)
  assert.ok((await meter()) > .6 && (await meter()) < .68, 'a small reversal slows immediately with follow disabled')
  await page.mouse.move(touchStart.x + 35, touchStart.y)
  assert.match(await bearing(), /^左 180°/, 'follow disabled must not retain excess travel')
  await page.mouse.up()
  await page.locator('#joystick-follow').check()
  await page.locator('#joystick-area').selectOption('wide')
  assert.ok((await page.locator(zone).boundingBox()).width > area)
  await page.locator('[data-preview="edit"]').tap()
  const home = await middle(stick)
  await page.mouse.move(home.x, home.y)
  await page.mouse.down()
  await page.mouse.move(home.x + 55, home.y - 25, { steps: 4 })
  await page.mouse.up()
  const moved = await middle(stick)
  assert.ok(moved.x > home.x + 40 && moved.y < home.y - 17)
  const action = await middle('.joystick-preview-buttons span:text-is("通常攻撃")')
  await page.mouse.move(moved.x, moved.y)
  await page.mouse.down()
  await page.mouse.move(action.x, action.y, { steps: 4 })
  await page.mouse.up()
  assert.equal(await page.locator(stick).evaluate(node => {
    const box = node.getBoundingClientRect()
    return [...document.querySelectorAll('.joystick-preview-buttons span')].some(button => {
      const other = button.getBoundingClientRect()
      return box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top
    })
  }), false, 'joystick cannot be placed over buttons')
  await page.locator('#joystick-mode').selectOption('fixed')
  assert.equal(await page.locator('#joystick-follow').isDisabled(), true)
  await page.locator('[data-preview="test"]').tap()
  const fixed = await middle(stick)
  const fixedCenter = await logicalCenter()
  await page.mouse.move(fixed.x, fixed.y)
  await page.mouse.down()
  await page.mouse.move(fixed.x - 90, fixed.y)
  assert.ok((await meter()) > .99)
  assert.deepEqual(await logicalCenter(), fixedCenter)
  await page.mouse.move(fixed.x - 80, fixed.y)
  assert.ok((await meter()) > .6 && (await meter()) < .68, 'fixed stick slows on the first small opposite delta')
  await page.mouse.move(fixed.x - 50, fixed.y)
  assert.match(await bearing(), /^右 0°/, 'the fixed stick can reverse before the finger crosses its start point')
  assert.deepEqual(await logicalCenter(), fixedCenter)
  await page.mouse.up()
  await setRange('sensitivity', 50)
  await setRange('deadZone', 20)
  await page.locator('[data-joystick="save"]').tap()
  const saved = await getSettings()
  assert.equal(saved.mode, 'fixed')
  assert.equal(saved.opacity, .3)
  assert.equal(saved.sensitivity, .5)
  assert.equal(saved.deadZone, .2)
  assert.equal(saved.activationArea, 'wide')
  assert.ok(saved.position.x > .25 && saved.position.x < 1)
  await page.reload()
  await openEditor()
  assert.equal(await page.locator('#joystick-mode').inputValue(), 'fixed')
  assert.deepEqual(await getSettings(), saved)
  await page.locator('[data-joystick="reset"]').tap()
  await page.locator('[data-joystick="save"]').tap()
  assert.equal((await getSettings()).mode, 'semiFloating')
  assert.equal((await getSettings()).deadZone, .05)
  const migration = await page.evaluate(async key => {
    const { JoystickPreferences, normalizeJoystick } = await import('/src/joystick-settings.ts')
    const previous = localStorage.getItem(key)
    localStorage.removeItem(key)
    localStorage.setItem('shiosai-control-layout-landscape', JSON.stringify({ stick: { x: .24, y: .67, scale: 1.6 } }))
    const saved = new JoystickPreferences().value
    localStorage.removeItem('shiosai-control-layout-landscape')
    localStorage.setItem(key, previous)
    return { saved, normalized: normalizeJoystick({ position: { x: -4 }, opacity: 'bad', sensitivity: 9, followFinger: false }) }
  }, preferenceKey)
  assert.deepEqual(migration.saved.position, { x: .24, y: .67 })
  assert.equal(migration.saved.size, 1.5)
  assert.deepEqual(migration.normalized.position, { x: 0, y: .72 })
  assert.equal(migration.normalized.opacity, .6)
  assert.equal(migration.normalized.sensitivity, 1.5)
  assert.equal(migration.normalized.followFinger, false)

  if (!useWebKit) {
    await page.locator('[data-cmd="back"]').tap()
    await page.locator('[data-cmd="quest-menu"]').tap()
    await page.locator('[data-cmd="normal-entry"]').tap()
    await page.locator('[data-story=emperor-rule]').tap()
    await page.locator('[data-boss="kouper-raven-duo"]').tap()
    await page.locator('[data-cmd="start"]').tap()
    await page.locator('[data-hunter="greatsword"]').tap()
    await page.locator('[data-cmd="deploy"]').tap()
    await page.locator('#target-controls button').first().waitFor()
    await page.evaluate(() => {
      const { battle, renderer } = huntTest
      // Isolate player-state transitions from the independently tested bosses' attack clocks.
      battle.updateBoss = () => {}
      renderer.render = () => {}
    })
    const cdp = await context.newCDPSession(page)
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const input = () => page.evaluate(() => {
      const out = {}; huntTest.input.movement(out); return out
    })
    const xInput = async (x, tolerance = .02) => {
      const value = await input()
      assert.ok(Math.abs(value.x - x) < tolerance, `expected x=${x}, got ${JSON.stringify(value)}`)
    }
    const joystick = await middle('#stick')
    let finger = { ...joystick, id: 1 }
    const touchArrived = ({ x, y }) => page.waitForFunction(({ x, y }) => {
      const active = huntTest.input.joystick.pointer
      return active && Math.hypot(active.x - x, active.y - y) < 1.5
    }, { x, y }, { timeout: 2500 })
    const steer = async (x, y) => {
      finger = { x, y, id: 1 }
      await touch('touchMove', finger)
      await touchArrived(finger)
    }
    const press = async selector => {
      const position = await middle(selector)
      const actionFinger = { ...position, id: 2 }
      await touch('touchStart', finger, actionFinger)
      await touch('touchEnd', actionFinger)
    }
    await touch('touchStart', finger)
    await xInput(0)
    await touch('touchMove', { ...finger, x: finger.x + 2 })
    await xInput(0)
    // Exercise the continuous circle before any center following begins.
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8
      await steer(joystick.x + 30 * Math.cos(angle), joystick.y + 30 * Math.sin(angle))
      const value = await input()
      assert.ok(Math.abs(value.x - Math.cos(angle)) < .04 && Math.abs(value.y - Math.sin(angle)) < .04, `circle sample ${i}: ${JSON.stringify(value)}`)
      assert.ok(Math.hypot(value.x, value.y) <= 1 + 1e-10)
    }
    await steer(joystick.x - 74, joystick.y)
    await xInput(-1)
    const boundary = await middle('#stick')
    assert.ok(boundary.x < joystick.x)
    await steer(joystick.x - 64, joystick.y)
    await xInput(-17.5/27.5)
    await steer(joystick.x - 34, joystick.y)
    assert.ok((await input()).x > .25, 'the stick reverses after a short drag back from the edge')
    await steer(joystick.x + 150, joystick.y)
    await xInput(1)
    const travel = await page.evaluate(async () => {
      const { battle, input } = huntTest
      const start = battle.p.clone()
      const value = {}
      for (let i = 0; i < 3600; i++) {
        input.movement(value)
        if (value.x < .99) return -1
      }
      await new Promise(resolve => setTimeout(resolve, 900))
      return start.distanceTo(battle.p)
    })
    assert.ok(travel > .75, 'held stationary finger continues moving during live battle frames')
    const target = '#target-controls button:first-child'
    const wasLocked=await page.evaluate(()=>!!huntTest.battle.selectedLockTarget)
    await press(target)
    await page.waitForFunction(previous=>!!huntTest.battle.selectedLockTarget!==previous,wasLocked)
    await xInput(1)
    await press('[data-action="attack"]')
    await page.waitForFunction(() => huntTest.battle.playerState === 'swing')
    await xInput(1)
    await page.waitForFunction(() => huntTest.battle.playerState === 'free')
    const guardFinger = {...await middle('[data-action="guard"]'),id:2}
    await touch('touchStart', finger, guardFinger)
    await page.waitForFunction(() => huntTest.battle.guard)
    await xInput(1)
    await touch('touchEnd', guardFinger)
    await page.waitForFunction(() => !huntTest.battle.guard)
    await xInput(1)
    const slopPoint = await page.locator('[data-action="dodge"]').evaluate(button => {
      const box=button.getBoundingClientRect()
      const candidates=[
        { x:box.left-5,y:box.top+box.height/2 },
        { x:box.right+5,y:box.top+box.height/2 },
        { x:box.left+box.width/2,y:box.top-5 },
      ]
      return candidates.find(({x,y}) => document.elementFromPoint(x,y)?.id==='view')
    })
    assert.ok(slopPoint, 'a point just beyond dodge hits the canvas before input handling')
    const dodgeFinger = {...slopPoint,id:2}
    await touch('touchStart', finger, dodgeFinger)
    await touch('touchEnd', dodgeFinger)
    await page.waitForFunction(() => huntTest.battle.playerState === 'dodge')
    assert.equal(await page.evaluate(() => huntTest.battle.dodgeBack), false)
    await xInput(1)
    await page.waitForFunction(() => huntTest.battle.playerState === 'free')

    const recovery = await page.evaluate(async () => {
      const { battle, input, camera } = huntTest
      const value = {}
      const dt = 1 / 60
      battle.selectLockTarget(battle.selectedLockTarget, true)
      const aim = () => {
        battle.p.set(0, 0, 9)
        camera.yaw = 0
      }
      const steps = n => { for (let i = 0; i < n; i++) battle.update(dt, input, 0) }
      const remainsHeld = () => { input.movement(value); return value.x > .99 }
      const press = action => input.press(action)
      aim()
      input.keys.add('KeyL')
      steps(2)
      const guard = battle.guard && remainsHeld()
      input.keys.delete('KeyL')
      aim()
      battle.hp = battle.weapon.hp - 40
      const potions = battle.remainingPotions
      press('potion')
      steps(1)
      const start = battle.p.clone()
      steps(20)
      const drink = battle.drinking && battle.p.distanceTo(start) === 0 &&
        battle.remainingPotions === potions - 1 && remainsHeld()
      for (let i = 0; i < 300 && battle.drinking; i++) steps(1)
      steps(1)
      const afterDrink = battle.p.x < start.x && remainsHeld()
      battle.guard = false
      battle.immune = 0
      const damaged = battle.damagePlayer({ damage: 10, knockdown: false }, battle.m)
      const hit = damaged && battle.playerState === 'hit' && remainsHeld()
      for (let i = 0; i < 90 && battle.playerState === 'hit'; i++) steps(1)
      const afterHit = battle.p.clone()
      steps(1)
      const resumedAfterHit = battle.p.x < afterHit.x && remainsHeld()
      const edge = -(battle.field.radius - .44)
      battle.p.set(edge, 0, 0)
      battle.update(dt, input, Math.PI / 4)
      const wallSlide = Math.abs(battle.p.x - edge) < 1e-6 && battle.p.z > 0
      const turnSteps = Math.PI - .02
      battle.hunter.root.rotation.y = 0
      battle.walkVisual = undefined
      const direction = battle.direction.set(Math.sin(turnSteps),0,Math.cos(turnSteps))
      battle.orientPlayerModel('run',direction,dt)
      const fastTurn = battle.hunter.root.rotation.y > Math.PI*.45
      return { guard, drink, afterDrink, hit, resumedAfterHit, wallSlide, fastTurn }
    })
    assert.deepEqual(recovery, { guard: true, drink: true, afterDrink: true, hit: true, resumedAfterHit: true, wallSlide: true, fastTurn: true })

    await page.evaluate(() => document.querySelector('#stick-zone').releasePointerCapture(huntTest.input.joystick.pointer.id))
    await steer(finger.x, finger.y - 30)
    const changed = await input()
    assert.ok(changed.y < -.25 && changed.x > .4, 'input keeps updating after capture loss')
    await page.setViewportSize({ width: landscape.height, height: landscape.width })
    await page.waitForFunction(() => huntTest.input.joystick.pointer === undefined && huntTest.input.enabled)
    assert.deepEqual(await input(), { x: 0, y: 0 })
    await touch('touchCancel')
    const portraitStick = await middle('#stick')
    await touch('touchStart', { ...portraitStick, id: 3 })
    await touch('touchMove', { ...portraitStick, y: portraitStick.y + 41, id: 3 })
    await xInput(1)
    await touch('touchEnd')
    await page.setViewportSize(landscape)
    await page.waitForFunction(() => huntTest.input.enabled)
    const rotated = await middle('#stick')
    await touch('touchStart', { ...rotated, id: 4 })
    const afterRotation = { ...rotated, x: rotated.x + 41, id: 4 }
    await touch('touchMove', afterRotation)
    await touchArrived(afterRotation)
    await xInput(1)
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    assert.deepEqual(await input(), { x: 0, y: 0 })
    await touch('touchEnd', afterRotation)

    const desktop = await browser.newContext({ viewport: { width: 900, height: 500 } })
    await desktop.route('https://*.supabase.co/**', route => route.fulfill({ json: [] }))
    const pc = await desktop.newPage()
    await pc.goto(origin + '/?test')
    await pc.locator('[data-cmd="quest-menu"]').click()
    await pc.locator('[data-cmd="normal-entry"]').click()
    await pc.locator('[data-story=emperor-rule]').click()
    await pc.locator('[data-boss="monster001"]').click()
    await pc.locator('[data-cmd="start"]').click()
    await pc.locator('[data-hunter="greatsword"]').click()
    await pc.locator('[data-cmd="deploy"]').click()
    await pc.waitForFunction(() => huntTest.input.enabled)
    await pc.waitForFunction(() => huntTest.input.enabled)
    await pc.keyboard.down('KeyW')
    await pc.keyboard.down('KeyD')
    const direction = await pc.evaluate(() => {
      const out = {}; huntTest.input.movement(out); return out
    })
    assert.ok(direction.x > .7 && direction.y < -.7)
    assert.ok(Math.abs(Math.hypot(direction.x, direction.y) - 1) < 1e-10)
    await pc.keyboard.up('KeyW')
    await pc.keyboard.up('KeyD')
    await pc.keyboard.press('Escape')
    await pc.getByRole('heading', { name: '一時停止' }).waitFor()
    await desktop.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
console.log(useWebKit ? 'WebKit preview and settings passed' : 'Chromium joystick and combat passed')
