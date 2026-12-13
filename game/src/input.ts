import { rotatedViewport } from './landscape-viewport'
import type { BranchButton, ReaperIntent } from './reaper/combat'
import type { Joystick } from './joystick'

export function bindEditorButton(button: HTMLButtonElement, activate: () => void) {
  let touch: { id: number; x: number; y: number } | undefined
  button.addEventListener('click', event => {
    if (!('pointerType' in event) || event.pointerType !== 'touch') activate()
  })
  // Handle a tap even when the browser suppresses the click after a drag.
  button.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') touch = { id: event.pointerId, x: event.clientX, y: event.clientY }
  })
  button.addEventListener('pointercancel', () => { touch = undefined })
  button.addEventListener('pointerup', event => {
    if (touch?.id !== event.pointerId) return
    const traveled = Math.hypot(event.clientX - touch.x, event.clientY - touch.y)
    touch = undefined
    if (traveled <= 10 && button.contains(document.elementFromPoint(event.clientX, event.clientY))) activate()
  })
}

export const actions = ['attack','charge','skill','focus','analyze','condense','scatter','mark','dodge','guard','lock','pause','potion'] as const
export type Action = (typeof actions)[number]
type Gesture = 'blood' | 'deathline' | 'siphon'
type BufferedAction = Action | Gesture
const reaperHolds = { attack:{ duration:300, long:'siphon' }, charge:{ duration:350, long:'deathline' } } as const
type HoldAction = keyof typeof reaperHolds
const mapping: Record<string, Action> = { KeyJ: 'attack', KeyK: 'charge', KeyE: 'skill', KeyR: 'mark', Space: 'dodge', KeyL: 'guard', KeyQ: 'lock', Escape: 'pause', KeyP: 'pause', KeyH: 'potion' }
const movement = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])
const combatBufferMs = 200
const touchButtonSlop = 8
type ActionButton = { button: HTMLButtonElement; action: Action }

function actionAvailable({button, action}: ActionButton) {
  return !button.disabled &&
    ((action!=='potion' && (action!=='mark' || ['counter','flight','leap'].includes(button.dataset.control??''))) || button.getAttribute('aria-disabled')!=='true')
}

export class Controls {
  enabled = false
  coarse = matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0
  private keys = new Set<string>()
  private pointers = new Map<number, ActionButton>()
  private pressed = new Set<BufferedAction>()
  private buffered = new Map<BufferedAction, number>()
  private holds = new Map<HoldAction,number>()
  greatswordMode = false
  flareInput?: (action:'charge'|'skill'|'focus'|'guard'|'dodge')=>boolean
  mimicMode = false
  private mimicPress=0
  private mimicRelease?:number
  chargeAge() {return Math.max(0,((this.mimicRelease??performance.now())-this.mimicPress)/1000)}
  sniperMode = false
  tamaMode = false
  private mapped(code:string):Action|undefined {
    if(code==='KeyR') return this.tamaMode?'condense':this.pranksterMode?'scatter':'mark'
    if(code==='KeyF') return this.sniperMode?'analyze':this.flareInput?'focus':undefined
    return mapping[code]
  }
  tachiMode = false
  reaperMode = false
  captureReaper?: (button:BranchButton)=>ReaperIntent|undefined
  private intents=new Map<BranchButton,ReaperIntent|undefined>()
  reaperIntent(button:BranchButton) { return this.intents.get(button) }

  private buffer(action:BufferedAction,now:number) {
    this.buffered.set(action,now+combatBufferMs)
    if(this.reaperMode && (action==='skill'||action==='mark'||action==='blood'))
      this.intents.set(action,this.captureReaper?.(action))
  }
  pranksterMode = false
  private chargeCancelled = false
  private chargeReleased = false
  private lookId: number | null = null
  lookX = 0
  private lastX = 0

  // Remote seats use exactly the same gestures, buffer deadlines and release logic.
  edge?: (action:Action,down:boolean)=>void
  private remoteHeld=new Set<Action>()
  remoteMove={x:0,y:0}
  remote(action:Action,down:boolean){
    if(this.remoteHeld.has(action)===down||action==='pause')return
    if(down){this.press(action);this.remoteHeld.add(action)}
    else {this.remoteHeld.delete(action);this.release(action)}
  }
  constructor(canvas?: HTMLCanvasElement, private readonly joystick?: Joystick) {
    if(!canvas)return
    addEventListener('keydown', e => {
      if (this.mapped(e.code) === 'pause' && !e.repeat) { this.pressed.add('pause'); e.preventDefault(); return }
      if (!this.enabled || !(this.mapped(e.code) || movement.has(e.code))) return
      e.preventDefault()
      const action = this.mapped(e.code)
      if (action && !e.repeat) this.press(action)
      this.keys.add(e.code)
    })
    addEventListener('keyup', e => {
      const action=this.mapped(e.code)
      if (this.keys.delete(e.code) && action && !this.held(action)) this.release(action)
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
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-action]'),
      button => ({button, action:button.dataset.action as Action}))
    const pressButton = (e: PointerEvent, entry: ActionButton) => {
      if (!this.enabled || !actionAvailable(entry)) return false
      e.preventDefault()
      // The action is valid even if the browser refuses capture for this pointer.
      try { entry.button.setPointerCapture(e.pointerId) } catch { /* Window still sees release. */ }
      this.press(entry.action)
      this.pointers.set(e.pointerId,entry)
      entry.button.classList.add('held')
      return true
    }
    for (const entry of buttons) {
      const {button, action} = entry
      if (action==='potion' || action==='mark') button.onclick = e => {
        if (this.enabled && e.detail===0 && actionAvailable(entry)) this.press(action)
      }
      button.onpointerdown = e => { pressButton(e,entry) }
      button.addEventListener('lostpointercapture',e=>{
        if(this.pranksterMode && this.pointers.get(e.pointerId)===entry) releaseButton(e)
      })
    }
    const releaseButton = (e: PointerEvent) => {
      const entry = this.pointers.get(e.pointerId)
      if (!entry) return
      const {button, action} = entry
      this.pointers.delete(e.pointerId)
      if (this.held(action)) return
      button.classList.remove('held')
      if (e.type === 'pointerup') this.release(action)
      else {
        this.edge?.(action,false)
        this.buffered.delete(action)
        this.pressed.delete(action)
        if (action==='attack' || action==='charge') {
          this.holds.delete(action)
          this.buffered.delete(reaperHolds[action].long)
        }
        if (action === 'charge') this.chargeCancelled = true
      }
    }
    for (const {button} of buttons) button.addEventListener('lostpointercapture', releaseButton)
    window.addEventListener('pointerup', releaseButton, true)
    window.addEventListener('pointercancel', releaseButton, true)
    window.addEventListener('lostpointercapture', releaseButton, true)
    canvas.onpointerdown = e => {
      if (!this.enabled || (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2)) return
      // Only claim gaps on the canvas, so real buttons, reticles and the stick
      // keep priority even when the player rearranges the control layout.
      if (e.pointerType === 'touch') {
        let nearest: ActionButton | undefined, best = touchButtonSlop
        for (const entry of buttons) {
          if (!actionAvailable(entry) || !entry.button.getClientRects().length) continue
          const box = entry.button.getBoundingClientRect()
          const dx = Math.max(0,box.left-e.clientX,e.clientX-box.right)
          const dy = Math.max(0,box.top-e.clientY,e.clientY-box.bottom)
          const distance = Math.hypot(dx,dy)
          if (distance <= touchButtonSlop && (!nearest || distance < best)) { nearest=entry; best=distance }
        }
        if (nearest && pressButton(e,nearest)) return
      }
      if (this.lookId !== null) return
      this.lookId = e.pointerId
      this.lastX = rotatedViewport.matches ? e.clientY : e.clientX
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove = e => {
      if (this.lookId !== e.pointerId) return
      const x = rotatedViewport.matches ? e.clientY : e.clientX
      this.lookX += x - this.lastX
      this.lastX = x
    }
    const endLook = (e: PointerEvent) => { if (this.lookId === e.pointerId) this.lookId = null }
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = endLook
  }

  movement(out: {x: number; y: number}) {
    if(!this.joystick){Object.assign(out,this.remoteMove);return}
    const has = (a: string,b: string) => Number(this.keys.has(a) || this.keys.has(b))
    const x = this.joystick.value.x + has('KeyD','ArrowRight') - has('KeyA','ArrowLeft')
    const y = this.joystick.value.y + has('KeyS','ArrowDown') - has('KeyW','ArrowUp')
    const size = Math.max(1,Math.hypot(x,y))
    out.x=x/size; out.y=y/size
  }
  private stepTime?:number
  atStep(time?:number) { this.stepTime=this.greatswordMode?time:undefined }
  private press(action: Action) {
    this.edge?.(action,true)
    if(action==='focus' && !this.flareInput)return
    if((action==='charge'||action==='skill'||action==='focus'||action==='guard'||action==='dodge') && this.flareInput?.(action))return
    if (action==='condense' && !this.tamaMode)return
    if(this.greatswordMode && action==='charge') this.chargeCancelled=false
    if(action==='mark' && !(this.reaperMode||this.greatswordMode||this.mimicMode||this.tachiMode) || action==='analyze' && !this.sniperMode || action==='scatter' && !this.pranksterMode)return
    if(this.pranksterMode && (action==='charge'||action==='skill'||action==='scatter')) {
      if(this.held(action)) return
      for(const other of ['charge','skill','scatter'] as const) this.buffered.delete(other)
      this.buffer(action,performance.now());return
    }
    if (action==='guard' && this.held('guard')) return
    if(this.mimicMode && action==='charge') {
      if(this.held(action))return
      this.mimicPress=performance.now();this.mimicRelease=undefined
    }
    if (this.reaperMode && (action==='attack' || action==='charge')) {
      if(!this.holds.has(action) && !this.held(action)) this.holds.set(action,performance.now())
      return
    }
    if (action==='attack' || action==='charge' || action==='dodge' || action==='mark' || action==='analyze' || action==='condense' || ((this.tachiMode||this.reaperMode||this.greatswordMode||this.mimicMode||this.sniperMode) && action==='skill') || (!!this.flareInput && (action==='skill'||action==='focus'||action==='guard'))) {
      this.buffer(action,performance.now())
    } else this.pressed.add(action)
  }
  private release(action:Action) {
    this.edge?.(action,false)
    if(this.mimicMode && action==='charge') this.mimicRelease=performance.now()
    if(this.reaperMode && (action==='attack' || action==='charge')) {
      const start=this.holds.get(action)
      this.holds.delete(action)
      if(start===undefined) return
      const hold=reaperHolds[action]
      const now=performance.now()
      this.buffer(now-start>=hold.duration?hold.long:action==='attack'?'attack':'blood',now)
    } else if(action==='charge') this.chargeReleased=true
  }
  updateGestures() {
    const now=performance.now()
    for(const [action,start] of this.holds) {
      const hold=reaperHolds[action]
      if(now-start<hold.duration) continue
      this.holds.delete(action)
      this.buffer(hold.long,now)
    }
  }
  has(action: BufferedAction) {
    const deadline=this.buffered.get(action)
    if (deadline===undefined) return this.pressed.has(action)
    const now=this.stepTime??performance.now()
    if(this.greatswordMode && now+1e-3<deadline-combatBufferMs) return false
    if (now<=deadline+1e-3) return true
    this.buffered.delete(action)
    return false
  }
  bufferAge(action:BufferedAction) {
    const end=this.buffered.get(action)
    return end===undefined?0:Math.max(0,(performance.now()-(end-combatBufferMs))/1000)
  }
  take(action: BufferedAction) {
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
  freezeMimicBuffer(seconds:number) {
    if(!this.mimicMode)return
    for(const [action,until] of this.buffered)this.buffered.set(action,until+seconds*1000)
  }
  clearCombatBuffer() { this.buffered.clear(); this.intents.clear() }
  cancelGestures() { this.holds.clear() }
  held(action: Action) {
    if(this.remoteHeld.has(action))return true
    for (const key of this.keys) if (this.mapped(key) === action) return true
    for (const value of this.pointers.values()) if (value.action === action) return true
    return false
  }
  endFrame() { this.pressed.clear(); this.lookX=0 }
  clear() {
    this.stepTime=undefined
    this.endFrame()
    this.clearCombatBuffer()
    this.holds.clear()
    this.chargeCancelled=true
    this.chargeReleased=false
    this.keys.clear(); this.pointers.clear()
    this.lookId = null
    this.remoteHeld.clear();this.remoteMove.x=this.remoteMove.y=0
    if(!this.joystick)return
    this.joystick.reset()
    for (const button of document.querySelectorAll('.held')) button.classList.remove('held')
  }
}
