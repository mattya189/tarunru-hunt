import type { Box, Joystick } from './joystick'
import { clamp } from './math'
import { defaultJoystick, type JoystickPreferences, type JoystickSettings } from './joystick-settings'

const labels = {
  stick: '移動スティック', attack: '斬撃', charge: '溜め斬り／フレア／血装', skill: '踏み込み／残火', mark: '断命の刻印（死神）',
  guard: 'ガード', dodge: '回避', potion: '回復薬', lock: '照準', pause: '一時停止',
}
type Control = keyof typeof labels
const controls = Object.keys(labels) as Control[]
type Placement = { x: number; y: number; scale: number }
type Layout = Partial<Record<Control, Placement>>
type Orientation = 'portrait' | 'landscape'
type Dimensions = { width: number; height: number; gameWidth: number }
type ButtonPlacement = { id: ActionControl; x: number; y: number; size: number; boxes: Box[] }
type ActionControl = Exclude<Control, 'stick'>
const storageKeys = { portrait: 'shiosai-control-layout', landscape: 'shiosai-control-layout-landscape' }
const minScale = .65
const maxScale = 1.60
const keyboardSteps: Record<string, readonly [number, number]> = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }

function readLayout(orientation: Orientation): Layout {
  const layout: Layout = {}
  try {
    const saved = JSON.parse(localStorage.getItem(storageKeys[orientation]) ?? '{}')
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
  private readonly panelSide = this.editor.querySelector<HTMLButtonElement>('#layout-panel-side')!
  private readonly panelToggle = this.editor.querySelector<HTMLButtonElement>('#layout-panel-toggle')!
  private readonly select = this.editor.querySelector<HTMLSelectElement>('#control-item')!
  private readonly range = this.editor.querySelector<HTMLInputElement>('#control-size')!
  private readonly output = this.editor.querySelector<HTMLOutputElement>('output')!
  private readonly elements = new Map(controls.map(id => [id, this.surface.querySelector<HTMLElement>(`[data-control="${id}"]`)!]))
  private readonly game = document.querySelector<HTMLElement>('#game')!
  private orientation: Orientation = 'portrait'
  private saved = { portrait: readLayout('portrait'), landscape: readLayout('landscape') }
  private draft?: Record<Orientation, Layout>
  private joystickDraft?: JoystickSettings
  private selected: Control = 'stick'
  private drag?: { pointer: number; offsetX: number; offsetY: number }
  private readonly centers = new Map<Control, { x: number; y: number }>()

  constructor(back: () => void, private readonly preferences: JoystickPreferences, private readonly joystick: Joystick) {
    for (const id of controls) this.select.add(new Option(labels[id], id))
    this.select.addEventListener('change', () => this.selectControl(this.select.value as Control))
    this.range.addEventListener('input', () => {
      const scale = this.range.valueAsNumber / 100
      this.change({ ...this.placement(this.selected, this.dimensions()), scale })
    })
    this.bindButton('layout-panel-side', () => this.placePanel(this.editor.dataset.edge === 'top' ? 'bottom' : 'top'))
    this.bindButton('layout-panel-toggle', () => {
      this.collapsePanel(this.editor.dataset.collapsed !== 'true')
      this.keepPanelClear()
    })
    this.bindButton('layout-default', () => {
      this.draft![this.orientation] = {}
      this.joystickDraft = { ...this.joystickDraft!, size: defaultJoystick.size, position: defaultJoystick.position }
      this.refresh()
      this.keepPanelClear()
    })
    this.bindButton('layout-cancel', back)
    this.bindButton('layout-save', () => {
      this.saved = this.draft!
      this.preferences.save(this.joystickDraft!)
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
        this.keepPanelClear()
      })
    }
    this.editor.addEventListener('keydown', event => {
      const offset = keyboardSteps[event.key]
      if (!this.draft || !offset || !event.altKey) return
      event.preventDefault()
      const center = this.centers.get(this.selected)
      if (!center) return
      this.placeAt(center.x + offset[0] * 5, center.y + offset[1] * 5)
      this.keepPanelClear()
    })
  }

  open() {
    this.draft = { portrait: { ...this.saved.portrait }, landscape: { ...this.saved.landscape } }
    this.joystickDraft = this.preferences.value
    this.editor.hidden = false
    this.placePanel('top')
    this.collapsePanel(false)
    this.surface.classList.add('editing')
    this.selectControl(this.selected)
    this.editor.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true })
  }

  close() {
    if (!this.draft) return
    this.draft = undefined
    this.joystickDraft = undefined
    this.cancelDrag()
    this.surface.classList.remove('editing')
    this.editor.hidden = true
  }

  setLandscape(landscape: boolean) {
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
    const targetCount = Math.max(1, this.elements.get('lock')!.childElementCount)
    const placements = this.buttonPlacements(screen, targetCount)
    for (const { id, x, y, size } of placements) {
      const node = this.elements.get(id)!
      node.style.setProperty('--control-size', `${size}px`)
      this.centers.set(id, { x, y })
      node.style.left = `${x}px`
      node.style.top = `${y}px`
      node.classList.toggle('selected-control', !!this.draft && id === this.selected)
    }
    const settings = this.joystickDraft ?? this.preferences.value
    const geometry = this.joystickGeometry(screen, placements)
    const home = this.joystick.configure(settings, geometry.surface, geometry.base)
    if (home) this.centers.set('stick', home)
    else this.centers.delete('stick')
    this.surface.querySelector('#stick')!.classList.toggle('selected-control', !!this.draft && this.selected === 'stick')
    if (this.draft) {
      const percent = Math.round(this.placement(this.selected, screen).scale * 100)
      this.range.min = this.selected === 'stick' ? '60' : '65'
      this.range.max = this.selected === 'stick' ? '150' : '160'
      this.range.value = String(percent)
      this.output.value = `${percent}%`
    }
  }

  preview(targetCount: number) {
    const screen = this.dimensions()
    const placements = this.buttonPlacements(screen, targetCount).filter(button => button.id !== 'mark' || !this.elements.get('mark')!.hidden)
    return { placements, ...this.joystickGeometry(screen, placements) }
  }

  private joystickGeometry(screen: Dimensions, placements: ButtonPlacement[]) {
    return {
      base: this.baseSize('stick', screen.gameWidth),
      surface: { width: screen.width, height: screen.height, buttons: placements.filter(button => button.id !== 'mark' || !this.elements.get('mark')!.hidden).flatMap(button => button.boxes) },
    }
  }

  private buttonPlacements(screen: Dimensions, targetCount: number): ButtonPlacement[] {
    return controls.filter((id): id is ActionControl => id !== 'stick').map(id => {
      const choice = this.placement(id, screen)
      const size = Math.min(screen.width, screen.height, this.baseSize(id, screen.gameWidth) * choice.scale)
      const radius = size / 2
      const count = id === 'lock' ? targetCount : 1
      const extraHeight = (count - 1) * (size + 6)
      const x = clamp(choice.x * screen.width, radius, screen.width - radius)
      const y = clamp(choice.y * screen.height, radius, Math.max(radius, screen.height - radius - extraHeight))
      const boxes = Array.from({ length: count }, (_, index) => {
        const top = y - radius + index * (size + 6)
        return { left: x - radius, top, right: x + radius, bottom: top + size }
      })
      return { id, x, y, size, boxes }
    })
  }

  private bindButton(id: string, action: () => void) {
    const button = this.editor.querySelector<HTMLButtonElement>('#' + id)!
    let touch: { id: number; x: number; y: number } | undefined
    const activate = () => { if (this.draft) action() }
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

  private baseSize(id: Control, width: number) {
    const base = clamp(width * .16, 49, 70)
    return { stick: clamp(width * .31, 102, 142), attack: base, guard: .93 * base,
      dodge: 1.06 * base, skill: base, mark: base, charge: 1.19 * base, potion: .92 * base, lock: 48, pause: 44 }[id]
  }

  private placement(id: Control, {width: w, height: h, gameWidth}: Dimensions): Placement {
    if (id === 'stick') {
      const { position, size } = this.joystickDraft ?? this.preferences.value
      return { ...position, scale: size }
    }
    const chosen = (this.draft ?? this.saved)[this.orientation][id]
    if (chosen) return chosen
    const base = this.baseSize('attack', gameWidth)
    const radius = this.baseSize(id, gameWidth) * .5
    const defaults: Record<ActionControl, [number, number]> = {
      attack: [w - radius, h - 1.22 * base - radius],
      guard: [w - 1.18 * base - radius, h - 1.10 * base - radius],
      dodge: [w - 1.38 * base - radius, h - radius],
      charge: [w - radius, h - radius],
      skill: [w - 1.18 * base - radius, h - 2.24 * base - radius],
      mark: [w - 2.36 * base - radius, h - 2.24 * base - radius],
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
    this.keepPanelClear()
  }

  private placePanel(edge: 'top' | 'bottom') {
    this.editor.dataset.edge = edge
    this.panelSide.textContent = edge === 'top' ? 'パネルを下へ' : 'パネルを上へ'
  }

  private collapsePanel(collapsed: boolean) {
    this.editor.dataset.collapsed = String(collapsed)
    this.panelToggle.setAttribute('aria-expanded', String(!collapsed))
    this.panelToggle.textContent = collapsed ? '設定を開く' : 'たたむ'
  }

  private keepPanelClear() {
    const control = this.elements.get(this.selected)!
    const bounds = (this.selected === 'stick' ? this.surface.querySelector('#stick')! : control).getBoundingClientRect()
    const panel = this.editor.getBoundingClientRect()
    if (bounds.top < panel.bottom && bounds.bottom > panel.top) {
      const game = this.game.getBoundingClientRect()
      this.placePanel((bounds.top + bounds.bottom) / 2 < game.top + game.height / 2 ? 'bottom' : 'top')
    }
  }

  private beginDrag(event: PointerEvent) {
    if (!this.draft || this.drag || event.button !== 0) return
    const target = event.target as HTMLElement
    const id = (target.closest('#stick') ? 'stick' : target.closest<HTMLElement>('[data-control]')?.dataset.control) as Control | undefined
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
    if (this.selected === 'stick') {
      const { x, y, scale } = placement
      this.joystickDraft = { ...this.joystickDraft!, position: { x, y }, size: scale }
    } else this.draft[this.orientation][this.selected] = placement
    this.refresh()
    if (this.selected === 'stick') {
      const home = this.centers.get('stick')
      const { width, height } = this.dimensions()
      if (home && width && height) this.joystickDraft!.position = { x: home.x / width, y: home.y / height }
    }
  }
}
