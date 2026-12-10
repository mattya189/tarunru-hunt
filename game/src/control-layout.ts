import type { Box, Joystick } from './joystick'
import { clamp } from './math'
import { maxTargetSlots } from './target-controls'
import type { JoystickPreferences } from './joystick-settings'

const labels = {
  analyze:'弱点解析（スナイパー）', condense:'毒素凝縮（長野玉）', deathline:'死神の死線断ち', attack:'斬撃', charge:'溜め斬り／フレア／血装', skill:'固有技',
  counter:'反撃斬り（大剣）', focus:'集火弾（フレア）', leap:'飛び噛み（ミミック）', scatter:'ばら撒き弾（スケベなガキ）', flight:'太刀・飛翔斬り', guard:'ガード', dodge:'回避', potion:'回復薬', lock:'照準', pause:'一時停止',
}
type Control = keyof typeof labels
const controls = Object.keys(labels) as Control[]
type Placement = { x: number; y: number; scale: number }
type Layout = Partial<Record<Control, Placement>> & { stick?: unknown }
type Orientation = 'portrait' | 'landscape'
type Dimensions = { width: number; height: number; gameWidth: number }
type ButtonPlacement = { id: Control; x: number; y: number; size: number; boxes: Box[] }
const storageKeys = { portrait: 'shiosai-control-layout', landscape: 'shiosai-control-layout-landscape' }
const minScale = .65
const maxScale = 1.60
const keyboardSteps: Record<string, readonly [number, number]> = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }

function readLayout(orientation: Orientation): Layout {
  const layout: Layout = {}
  try {
    const saved = JSON.parse(localStorage.getItem(storageKeys[orientation]) ?? '{}')
    // JoystickPreferences still reads this field for layouts saved before joystick settings existed.
    layout.stick = saved?.stick
    for (const id of controls) {
      const value = saved?.[id]
      if (!value || ![value.x, value.y, value.scale].every(Number.isFinite)) continue
      layout[id] = { x: clamp(value.x, 0, 1), y: clamp(value.y, 0, 1), scale: clamp(value.scale, minScale, maxScale) }
    }
  } catch { /* Storage is optional. */ }
  return layout
}

export class ControlLayout {
  private readonly surface = document.querySelector<HTMLElement>('#touch')!
  private readonly editor = document.querySelector<HTMLElement>('#control-editor')!
  private readonly grip = this.editor.querySelector<HTMLButtonElement>('#layout-grip')!
  private panelPosition = { x: 0, y: 0 }
  private panelDrag?: { pointer: number; offsetX: number; offsetY: number }
  private readonly panelToggle = this.editor.querySelector<HTMLButtonElement>('#layout-panel-toggle')!
  private readonly select = this.editor.querySelector<HTMLSelectElement>('#control-item')!
  private readonly range = this.editor.querySelector<HTMLInputElement>('#control-size')!
  private readonly output = this.editor.querySelector<HTMLOutputElement>('output')!
  private elements = new Map<Control,HTMLElement[]>()
  private syncElements() {
    for(const id of controls) this.elements.set(id,Array.from(this.surface.querySelectorAll<HTMLElement>(`[data-control="${id}"]`)))
  }
  private readonly game = document.querySelector<HTMLElement>('#game')!
  private orientation: Orientation = 'portrait'
  private saved = { portrait: readLayout('portrait'), landscape: readLayout('landscape') }
  private draft?: Record<Orientation, Layout>
  private selected: Control = 'attack'
  private drag?: { pointer: number; offsetX: number; offsetY: number }
  private readonly centers = new Map<Control, { x: number; y: number }>()

  constructor(back: () => void, private readonly preferences: JoystickPreferences, private readonly joystick: Joystick) {
    for (const id of controls) this.select.add(new Option(labels[id], id))
    this.select.addEventListener('change', () => this.selectControl(this.select.value as Control))
    this.range.addEventListener('input', () => {
      const scale = this.range.valueAsNumber / 100
      const screen=this.dimensions(), center=this.centers.get(this.selected)
      const choice=this.placement(this.selected,screen)
      this.change(center?{x:center.x/screen.width,y:center.y/screen.height,scale}:{...choice,scale})
      if(this.selected==='flight'){
        const flight=this.buttonPlacements(screen,maxTargetSlots,true).find(item=>item.id==='flight')
        if(flight)this.change({x:flight.x/screen.width,y:flight.y/screen.height,scale})
      }
    })
    this.grip.addEventListener('pointerdown', event => {
      if (!this.draft || this.panelDrag || this.drag || event.button !== 0) return
      event.preventDefault()
      this.grip.focus({ preventScroll: true })
      this.panelDrag = { pointer: event.pointerId, offsetX: event.clientX - this.panelPosition.x, offsetY: event.clientY - this.panelPosition.y }
      this.grip.setPointerCapture(event.pointerId)
    })
    this.grip.addEventListener('pointermove', event => {
      if (event.pointerId === this.panelDrag?.pointer) {
        this.movePanel(event.clientX - this.panelDrag.offsetX, event.clientY - this.panelDrag.offsetY)
      }
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.grip.addEventListener(type, event => {
        if (event.pointerId === this.panelDrag?.pointer) this.endPanelDrag()
      })
    }
    this.grip.addEventListener('keydown', event => {
      const step = keyboardSteps[event.key]
      if (!step || event.altKey) return
      event.preventDefault()
      this.movePanel(this.panelPosition.x + step[0] * 5, this.panelPosition.y + step[1] * 5)
    })
    this.bindButton('layout-panel-toggle', () => {
      this.collapsePanel(this.editor.dataset.collapsed !== 'true')
    })
    this.bindButton('layout-default', () => {
      const { stick } = this.draft![this.orientation]
      this.draft![this.orientation] = { stick }
      this.refresh()
    })
    this.bindButton('layout-cancel', back)
    this.bindButton('layout-save', () => {
      this.saved = this.draft!
      try {
        localStorage.setItem(storageKeys.portrait, JSON.stringify(this.saved.portrait))
        localStorage.setItem(storageKeys.landscape, JSON.stringify(this.saved.landscape))
      } catch { /* Use the layout for this session. */ }
      back()
    })
    this.surface.addEventListener('pointerdown', event => this.beginDrag(event))
    this.surface.addEventListener('pointermove', event => {
      if (event.pointerId !== this.drag?.pointer) return
      const point = this.pointerPosition(event)
      this.placeAt(point.x + this.drag.offsetX, point.y + this.drag.offsetY)
    })
    for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.surface.addEventListener(eventName, event => {
        if (event.pointerId !== this.drag?.pointer) return
        this.cancelDrag()
      })
    }
    this.editor.addEventListener('keydown', event => {
      const offset = keyboardSteps[event.key]
      if (!this.draft || !offset || !event.altKey) return
      event.preventDefault()
      const center = this.centers.get(this.selected)
      if (!center) return
      this.placeAt(center.x + offset[0] * 5, center.y + offset[1] * 5)
    })
  }

  open() {
    this.draft = { portrait: { ...this.saved.portrait }, landscape: { ...this.saved.landscape } }
    this.editor.hidden = false
    this.collapsePanel(false)
    this.surface.classList.add('editing')
    this.selectControl(this.selected)
    this.grip.focus({ preventScroll: true })
  }

  close() {
    if (!this.draft) return
    this.draft = undefined
    this.endPanelDrag()
    this.cancelDrag()
    this.surface.classList.remove('editing')
    this.editor.hidden = true
  }

  setLandscape(landscape: boolean) {
    this.endPanelDrag()
    this.cancelDrag()
    this.orientation=landscape?'landscape':'portrait'
  }

  private cancelDrag() {
    const pointer = this.drag?.pointer
    this.drag = undefined
    this.editor.classList.remove('dragging')
    if (pointer !== undefined && this.surface.hasPointerCapture(pointer)) this.surface.releasePointerCapture(pointer)
  }

  refresh() {
    const screen = this.dimensions()
    if (!screen.width || !screen.height || this.surface.hidden) return
    this.syncElements()
    const targetCount = Math.max(1, this.elements.get('lock')![0].childElementCount)
    const placements = this.buttonPlacements(screen, targetCount)
    for (const { id, x, y, size } of placements) {
      this.centers.set(id, { x, y })
      for (const node of this.elements.get(id)!) {
        node.style.setProperty('--control-size', `${size}px`)
        node.style.left = `${x}px`
        node.style.top = `${y}px`
        node.classList.toggle('selected-control', !!this.draft && id === this.selected)
      }
    }
    const geometry = this.joystickGeometry(screen, placements)
    this.joystick.configure(this.preferences.value, geometry.surface, geometry.base)
    if (this.draft) {
      this.movePanel(this.panelPosition.x, this.panelPosition.y)
      const percent = Math.round(this.placement(this.selected, screen).scale * 100)
      this.range.value = String(percent)
      this.output.value = `${percent}%`
    }
  }

  preview(targetCount: number) {
    const screen = this.dimensions()
    const placements = this.buttonPlacements(screen, targetCount)
    return { placements, ...this.joystickGeometry(screen, placements) }
  }

  private joystickGeometry(screen: Dimensions, placements: ButtonPlacement[]) {
    return {
      base: this.baseSize('stick', screen.gameWidth),
      surface: { width: screen.width, height: screen.height, buttons: placements.filter(button => button.id!=='scatter' || !this.elements.get('scatter')![0].hidden).flatMap(button => button.boxes) },
    }
  }

  private buttonPlacements(screen: Dimensions, targetCount: number, fitFlight=false): ButtonPlacement[] {
    const extras=new Set<Control>(['flight','counter','focus','deathline','leap','analyze','condense','scatter'])
    const placements=controls.filter(id=>this.elements.get(id)?.length && (!extras.has(id)||!!this.draft||!this.elements.get(id)![0].hidden)).map(id => {
      const choice = this.placement(id, screen)
      const count = id === 'lock' ? clamp(targetCount,1,maxTargetSlots) : 1
      const gap = 6
      const size = Math.min((screen.width-gap*(count-1))/count, screen.height, this.baseSize(id, screen.gameWidth) * choice.scale)
      const radius = size / 2
      const extraWidth = (count-1)*(size+gap)
      const x = clamp(choice.x * screen.width, radius+extraWidth, screen.width-radius)
      const y = clamp(choice.y * screen.height, radius, screen.height-radius)
      const boxes = Array.from({ length: count }, (_, index) => {
        const left = x - radius - extraWidth + index*(size+gap), top = y-radius
        return { left, top, right:left+size, bottom:top+size }
      })
      return { id, x, y, size, boxes }
    })
    for(const slot of placements) {
      if(!extras.has(slot.id) || (this.draft??this.saved)[this.orientation][slot.id] && !(fitFlight&&slot.id==='flight'))continue
      const r=slot.size/2, others=placements.filter(p=>p!==slot).flatMap(p=>p.boxes)
      const clear=(x:number,y:number)=>others.every(b=>x+r+3<=b.left||x-r-3>=b.right||y+r+3<=b.top||y-r-3>=b.bottom)
      if(clear(slot.x,slot.y))continue
      const xs=[slot.x,...others.flatMap(b=>[b.left-r-4,b.right+r+4])]
      const ys=[slot.y,...others.flatMap(b=>[b.top-r-4,b.bottom+r+4])]
      let distance=Infinity
      let bestX=slot.x,bestY=slot.y
      for(const x of xs)for(const y of ys){
        const d=(x-slot.x)**2+(y-slot.y)**2
        if(d<distance && x>=r && x<=screen.width-r && y>=r && y<=screen.height-r && clear(x,y)){
          distance=d;bestX=x;bestY=y
        }
      }
      slot.x=bestX;slot.y=bestY;slot.boxes=[{left:bestX-r,top:bestY-r,right:bestX+r,bottom:bestY+r}]
    }
    return placements
  }

  private bindButton(id: string, action: () => void) {
    const button = this.editor.querySelector<HTMLButtonElement>('#' + id)!
    button.addEventListener('click', () => { if (this.draft) action() })
  }

  private dimensions(): Dimensions {
    const gameWidth = this.game.clientWidth
    if (!this.surface.hidden) return { width: this.surface.clientWidth, height: this.surface.clientHeight, gameWidth }
    // The preview uses the same safe-area insets while the battle layer is hidden.
    const { left, right, top, bottom } = getComputedStyle(this.surface)
    return {
      width: Math.max(0, gameWidth - parseFloat(left) - parseFloat(right)),
      height: Math.max(0, this.game.clientHeight - parseFloat(top) - parseFloat(bottom)),
      gameWidth,
    }
  }

  private baseSize(id: Control | 'stick', width: number) {
    const base = clamp(width * .16, 49, 70)
    if(this.surface.classList.contains('tachi-controls') && id!=='stick' && !(this.draft??this.saved)[this.orientation][id]){
      if(id==='attack')return Math.min(74,base+4)
      if(id==='skill'||id==='flight'||id==='charge')return Math.min(62,base)
      if(id==='dodge')return base
    }
    return { flight:Math.min(62,base), counter:base*62/70, focus:clamp(width*.12,50,62), deathline:base, leap:base*.95, scatter:base*.85, analyze:base*.9, condense:base*.85, stick:clamp(width*.31,102,142), attack:this.surface.classList.contains('mimic-controls')?base*1.23:base, guard:.93*base,
      dodge: 1.06 * base, skill: base, charge: 1.19 * base, potion: .92 * base, lock: 48, pause: 44 }[id]
  }

  private placement(id: Control, {width: w, height: h, gameWidth}: Dimensions): Placement {
    const chosen = (this.draft ?? this.saved)[this.orientation][id]
    if (chosen) return chosen
    const base = clamp(gameWidth*.16,49,70)
    const radius = this.baseSize(id, gameWidth) * .5
    const defaults: Record<Control, [number, number]> = {
      counter: [w - radius, h - 2.35 * base - radius],
      focus: this.orientation==='landscape' ?
        [w - radius - (h - 2.36*base - radius < 108+radius ? 2.36*base : 0), h - 2.36 * base - radius] : [w - 1.18 * base - radius,h - 3.38 * base - radius],
      scatter: this.orientation==='landscape'
        ? [w-radius,h-2.34*base-radius]
        : [w-2.24*base-radius,h-2.24*base-radius],
      analyze: [w - 2.36 * base - radius, h - 2.22 * base - radius],
      condense: [w - 2.36 * base - radius, h - 2.25 * base - radius],
      attack: [w - radius, h - 1.22 * base - radius],
      guard: [w - 1.18 * base - radius, h - 1.10 * base - radius],
      dodge: [w - 1.38 * base - radius, h - radius],
      charge: [w - radius, h - radius],
      deathline: [w - 2.36 * base - radius, h - 2.24 * base - radius],
      leap: [w - radius, h - 2.49 * base - radius],
      flight: [w - radius, h - 2.32 * base - radius],
      skill: [w - 1.18 * base - radius, h - 2.24 * base - radius],
      potion: this.orientation==='landscape'
        ? [w - 2.36 * base - radius, h - 1.10 * base - radius]
        : [w - radius, h - 2.33 * base - radius],
      lock: [w - radius, 52 + radius],
      pause: [w - radius, radius],
    }
    const [x,y] = defaults[id]
    return { x: clamp(x / w, 0, 1), y: clamp(y / h, 0, 1), scale: 1 }
  }

  private selectControl(id: Control) {
    this.selected = id
    this.select.value = id
    this.refresh()
  }

  private movePanel(x: number, y: number) {
    this.panelPosition = {
      x: clamp(x, 0, Math.max(0, this.surface.clientWidth - this.editor.offsetWidth)),
      y: clamp(y, 0, Math.max(0, this.surface.clientHeight - this.editor.offsetHeight)),
    }
    this.editor.style.setProperty('--panel-x', this.panelPosition.x + 'px')
    this.editor.style.setProperty('--panel-y', this.panelPosition.y + 'px')
  }

  private endPanelDrag() {
    const pointer = this.panelDrag?.pointer
    this.panelDrag = undefined
    if (pointer !== undefined && this.grip.hasPointerCapture(pointer)) this.grip.releasePointerCapture(pointer)
  }

  private collapsePanel(collapsed: boolean) {
    this.editor.dataset.collapsed = String(collapsed)
    this.panelToggle.setAttribute('aria-expanded', String(!collapsed))
    this.panelToggle.textContent = collapsed ? '開く' : 'たたむ'
    this.movePanel(this.panelPosition.x, this.panelPosition.y)
  }

  private beginDrag(event: PointerEvent) {
    if (!this.draft || this.drag || this.panelDrag || event.button !== 0) return
    const target = event.target as HTMLElement
    const id = target.closest<HTMLElement>('[data-control]')?.dataset.control as Control | undefined
    if (!id) return
    event.preventDefault()
    this.selectControl(id)
    const center = this.centers.get(id)
    if (!center) return
    const point = this.pointerPosition(event)
    this.drag = { pointer: event.pointerId, offsetX: center.x - point.x, offsetY: center.y - point.y }
    this.editor.classList.add('dragging')
    this.surface.setPointerCapture(event.pointerId)
  }

  private pointerPosition(event: PointerEvent) {
    const rect = this.surface.getBoundingClientRect()
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    }
  }

  private placeAt(x: number, y: number) {
    const screen = this.dimensions()
    this.change({
      ...this.placement(this.selected, screen),
      x: clamp(x / screen.width, 0, 1),
      y: clamp(y / screen.height, 0, 1),
    })
  }

  private change(placement: Placement) {
    if (!this.draft) return
    this.draft[this.orientation][this.selected] = placement
    this.refresh()
  }
}
