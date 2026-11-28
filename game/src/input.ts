import type { Joystick } from './joystick'

const actions = ['attack','charge','skill','dodge','guard','lock','pause','potion'] as const
export type Action = (typeof actions)[number]
const mapping: Record<string, Action> = { KeyJ: 'attack', KeyK: 'charge', KeyE: 'skill', Space: 'dodge', KeyL: 'guard', KeyQ: 'lock', Escape: 'pause', KeyP: 'pause', KeyH: 'potion' }
const movement = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])
const combatBufferMs = 200

export class Controls {
  enabled = false
  coarse = matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0
  private keys = new Set<string>()
  private pointers = new Map<number, Action>()
  private pressed = new Set<Action>()
  private buffered = new Map<Action, number>()
  private chargeCancelled = false
  private chargeReleased = false
  private lookId: number | null = null
  lookX = 0
  private lastX = 0

  constructor(canvas: HTMLCanvasElement, private readonly joystick: Joystick) {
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
    window.addEventListener('pagehide', () => this.clear())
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

  movement(out: {x: number; y: number}) {
    const has = (a: string,b: string) => Number(this.keys.has(a) || this.keys.has(b))
    const x = this.joystick.value.x + has('KeyD','ArrowRight') - has('KeyA','ArrowLeft')
    const y = this.joystick.value.y + has('KeyS','ArrowDown') - has('KeyW','ArrowUp')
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
    this.joystick.reset()
    for (const button of document.querySelectorAll('.held')) button.classList.remove('held')
  }
}
