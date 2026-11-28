const actions = ['attack','charge','skill','dodge','guard','lock','pause','potion'] as const
export type Action = (typeof actions)[number]
const mapping: Record<string, Action> = { KeyJ: 'attack', KeyK: 'charge', KeyE: 'skill', Space: 'dodge', KeyL: 'guard', KeyQ: 'lock', Escape: 'pause', KeyP: 'pause', KeyH: 'potion' }
const movement = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])
const combatBufferMs = 200
type StickPoint = { clientX: number; clientY: number }

export class Controls {
  enabled = false
  coarse = matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0
  private keys = new Set<string>()
  private pointers = new Map<number, Action>()
  private pressed = new Set<Action>()
  private buffered = new Map<Action, number>()
  private chargeCancelled = false
  private chargeReleased = false
  private stickInput: { kind: 'touch' | 'pointer'; id: number } | null = null
  private lookId: number | null = null
  private stickX = 0
  private stickY = 0
  private stickOriginX = 0
  private stickOriginY = 0
  private stickRange = 30
  lookX = 0
  private stick: HTMLElement
  private knob: HTMLElement
  private lastX = 0

  constructor(canvas: HTMLCanvasElement) {
    this.stick = document.querySelector('#stick')!
    this.knob = this.stick.querySelector('i')!
    const stickZone = document.querySelector<HTMLElement>('#stick-zone')!
    addEventListener('keydown', e => {
      if (mapping[e.code] === 'pause' && !e.repeat) { this.pressed.add('pause'); e.preventDefault(); return }
      if (!this.enabled || !(mapping[e.code] || movement.has(e.code))) return
      e.preventDefault()
      const action = mapping[e.code]
      if (action && !e.repeat) this.press(action)
      this.keys.add(e.code)
    })
    addEventListener('keyup', e => {
      if (this.keys.delete(e.code) && mapping[e.code]==='charge' && !this.held('charge')) this.chargeReleased=true
    })
    addEventListener('blur', () => {
      if (this.enabled) { this.clear(); this.pressed.add('pause') }
    })
    document.addEventListener('visibilitychange', () => {
      if (this.enabled && document.hidden) { this.clear(); this.pressed.add('pause') }
    })
    document.addEventListener('contextmenu', e => { if (this.enabled) e.preventDefault() })
    document.addEventListener('gesturestart', e => { if (this.enabled) e.preventDefault() }, { passive: false })
    // A held finger still sends Touch Events if its Pointer Events capture is lost.
    const useTouchEvents = 'ontouchstart' in window
    if (useTouchEvents) {
      stickZone.addEventListener('touchstart', e => {
        const touch = e.changedTouches[0]
        if (!this.enabled || this.stickInput || !touch) return
        if (e.cancelable) e.preventDefault()
        this.stickInput = { kind: 'touch', id: touch.identifier }
        this.startStick(stickZone,touch)
      }, { passive: false })
      stickZone.addEventListener('touchmove', e => {
        const touch = this.changedStickTouch(e)
        if (!touch) return
        if (e.cancelable) e.preventDefault()
        this.steer(touch)
      }, { passive: false })
      const endTouch = (e: TouchEvent) => { if (this.changedStickTouch(e)) this.resetStick() }
      stickZone.addEventListener('touchend',endTouch)
      stickZone.addEventListener('touchcancel',endTouch)
    }
    const matchesPointer = (e: PointerEvent) =>
      this.stickInput?.kind === 'pointer' && e.pointerId === this.stickInput.id
    stickZone.onpointerdown = e => {
      if (!this.enabled || this.stickInput || (useTouchEvents && e.pointerType === 'touch')) return
      stickZone.setPointerCapture(e.pointerId)
      this.stickInput = { kind: 'pointer', id: e.pointerId }
      this.startStick(stickZone,e)
    }
    stickZone.onpointermove = e => { if (matchesPointer(e)) this.steer(e) }
    const endStick = (e: PointerEvent) => { if (matchesPointer(e)) this.resetStick() }
    stickZone.onpointerup = stickZone.onpointercancel = stickZone.onlostpointercapture = endStick
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-action]')) {
      const action = button.dataset.action as Action
      if (action==='potion') button.onclick = e => {
        if (this.enabled && e.detail===0 && button.getAttribute('aria-disabled')!=='true') this.press(action)
      }
      button.onpointerdown = e => {
        if (!this.enabled) return
        e.preventDefault()
        if (action==='potion' && button.getAttribute('aria-disabled')==='true') return
        button.setPointerCapture(e.pointerId)
        this.pointers.set(e.pointerId,action)
        this.press(action)
        button.classList.add('held')
      }
      const release = (e: PointerEvent) => {
        if (this.pointers.get(e.pointerId) !== action) return
        this.pointers.delete(e.pointerId)
        if (this.held(action)) return
        button.classList.remove('held')
        if (e.type === 'pointerup') {
          if (action === 'charge') this.chargeReleased = true
        } else {
          this.buffered.delete(action)
          this.pressed.delete(action)
          if (action === 'charge') this.chargeCancelled = true
        }
      }
      button.onpointerup = button.onpointercancel = button.onlostpointercapture = release
    }
    canvas.onpointerdown = e => {
      if (!this.enabled || this.lookId !== null || (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2)) return
      this.lookId = e.pointerId
      this.lastX = e.clientX
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove = e => {
      if (this.lookId !== e.pointerId) return
      this.lookX += e.clientX - this.lastX
      this.lastX = e.clientX
    }
    const endLook = (e: PointerEvent) => { if (this.lookId === e.pointerId) this.lookId = null }
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = endLook
  }

  private changedStickTouch(e: TouchEvent) {
    const stick = this.stickInput
    if (stick?.kind !== 'touch') return
    for (let i=0; i<e.changedTouches.length; i++) {
      const touch = e.changedTouches[i]
      if (touch.identifier === stick.id) return touch
    }
  }

  private startStick(stickZone: HTMLElement, point: StickPoint) {
    const { clientX, clientY } = point
    const bounds = this.stick.getBoundingClientRect()
    const zone = stickZone.getBoundingClientRect()
    const radius = bounds.width / 2
    const centerX = bounds.left + radius, centerY = bounds.top + radius
    const onStick = Math.hypot(clientX-centerX,clientY-centerY)<=radius
    this.stickOriginX = onStick ? centerX : clientX
    this.stickOriginY = onStick ? centerY : clientY
    this.stickRange = Math.max(24,radius*.49)
    if (!onStick) {
      const viewport = stickZone.parentElement!.getBoundingClientRect()
      const x = Math.max(Math.max(zone.left,viewport.left)+radius,Math.min(Math.min(zone.right,viewport.right)-radius,clientX))
      const y = Math.max(Math.max(zone.top,viewport.top)+radius,Math.min(Math.min(zone.bottom,viewport.bottom)-radius,clientY))
      this.stick.style.translate = `${x-centerX}px ${y-centerY}px`
    }
    this.stick.classList.add('steering')
    this.steer(point)
  }

  private steer(e: StickPoint) {
    const x=e.clientX-this.stickOriginX, y=e.clientY-this.stickOriginY
    const length=Math.hypot(x,y)
    const strength=Math.min(1,Math.max(0,(length-3)/(this.stickRange-3)))
    const response=strength ** .82
    this.stickX = length ? x/length*response : 0
    this.stickY = length ? y/length*response : 0
    this.knob.style.translate = `${this.stickX*this.stickRange}px ${this.stickY*this.stickRange}px`
  }
  private resetStick() {
    this.stickInput = null
    this.stickX = this.stickY = 0
    this.stick.classList.remove('steering')
    this.stick.style.translate = ''
    this.knob.style.translate = ''
  }
  movement(out: {x: number; y: number}) {
    const has = (a: string,b: string) => Number(this.keys.has(a) || this.keys.has(b))
    const x = this.stickX + has('KeyD','ArrowRight') - has('KeyA','ArrowLeft')
    const y = this.stickY + has('KeyS','ArrowDown') - has('KeyW','ArrowUp')
    const size = Math.max(1,Math.hypot(x,y))
    out.x=x/size; out.y=y/size
  }
  private press(action: Action) {
    if (action==='attack' || action==='charge' || action==='dodge') {
      this.buffered.set(action,performance.now()+combatBufferMs)
    } else this.pressed.add(action)
  }
  has(action: Action) {
    const deadline=this.buffered.get(action)
    if (deadline===undefined) return this.pressed.has(action)
    if (performance.now()<=deadline) return true
    this.buffered.delete(action)
    return false
  }
  take(action: Action) {
    if (!this.has(action)) return false
    this.buffered.delete(action)
    this.pressed.delete(action)
    return true
  }
  takeChargeCancel() {
    const cancelled=this.chargeCancelled
    this.chargeCancelled=false
    return cancelled
  }
  takeChargeRelease() {
    const released=this.chargeReleased
    this.chargeReleased=false
    return released
  }
  clearCombatBuffer() { this.buffered.clear() }
  held(action: Action) {
    for (const key of this.keys) if (mapping[key] === action) return true
    for (const value of this.pointers.values()) if (value === action) return true
    return false
  }
  endFrame() { this.pressed.clear(); this.lookX=0 }
  clear() {
    this.endFrame()
    this.clearCombatBuffer()
    this.chargeCancelled=true
    this.chargeReleased=false
    this.keys.clear(); this.pointers.clear()
    this.lookId = null
    this.resetStick()
    for (const button of document.querySelectorAll('.held')) button.classList.remove('held')
  }
}
