import { pointOnSurface, gameVector } from './landscape-viewport'
import { clamp } from './math'
import type { JoystickSettings, Point } from './joystick-settings'

export type Box = { left: number; top: number; right: number; bottom: number }
type Surface = { width: number; height: number; buttons: readonly Box[] }
type Layout = { surface: Surface; area: Box; barriers: Box[]; home: Point; diameter: number }

const baseInputRadius = 50
const fullSpeed = .6
const activationDiameter = { narrow: 128, standard: 186, wide: 250 }

function fullSpeedDistance(sensitivity: number) {
  const ratio = sensitivity < 1
    ? fullSpeed + (1 - fullSpeed) * (1 - sensitivity) / .5
    : fullSpeed / sensitivity
  return baseInputRadius * ratio
}

const within = (point: Point, box: Box) =>
  point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom

const inside = (point: Point, box: Box) =>
  point.x > box.left && point.x < box.right && point.y > box.top && point.y < box.bottom

function nearestCenter(point: Point, area: Box, barriers: readonly Box[]): Point | undefined {
  const limitX = (x: number) => clamp(x, area.left, area.right)
  const limitY = (y: number) => clamp(y, area.top, area.bottom)
  const projected = { x: limitX(point.x), y: limitY(point.y) }
  if (!barriers.some(box => inside(projected, box))) return projected
  const xs = [projected.x, area.left, area.right]
  const ys = [projected.y, area.top, area.bottom]
  for (const box of barriers) {
    xs.push(limitX(box.left), limitX(box.right))
    ys.push(limitY(box.top), limitY(box.bottom))
  }
  let best: Point | undefined, distance = Infinity
  for (const x of xs) for (const y of ys) {
    const candidate = { x, y }
    const squared = (x - point.x) ** 2 + (y - point.y) ** 2
    if (squared >= distance || barriers.some(box => inside(candidate, box))) continue
    best = candidate; distance = squared
  }
  return best
}

export function joystickLayout(surface: Surface, settings: JoystickSettings, baseDiameter: number): Layout | undefined {
  const { width, height, buttons } = surface
  const requested = { x: settings.position.x * width, y: settings.position.y * height }
  let diameter = Math.min(baseDiameter * settings.size, width, height)
  // Crowded custom layouts may require a smaller visual to leave a usable safe position.
  while (diameter >= 16) {
    const radius = diameter / 2, clearance = radius + 4
    const area = { left: radius, top: radius, right: width - radius, bottom: height - radius }
    const barriers = buttons.map(box => ({
      left: box.left - clearance, top: box.top - clearance,
      right: box.right + clearance, bottom: box.bottom + clearance,
    }))
    const home = nearestCenter(requested, area, barriers)
    if (home) return { surface, area, barriers, home, diameter }
    diameter *= .8
  }
}

// Sweep each axis so a large move cannot jump the visible base across another control.
function followCenter(point: Point, dx: number, dy: number, { area, barriers }: Layout): Point {
  let x = clamp(point.x + dx, area.left, area.right)
  let y = clamp(point.y + dy, area.top, area.bottom)
  for (const box of barriers) {
    if (point.y <= box.top || point.y >= box.bottom) continue
    if (dx > 0 && point.x <= box.left) x = Math.min(x, box.left)
    if (dx < 0 && point.x >= box.right) x = Math.max(x, box.right)
  }
  for (const box of barriers) {
    if (x <= box.left || x >= box.right) continue
    if (dy > 0 && point.y <= box.top) y = Math.min(y, box.top)
    if (dy < 0 && point.y >= box.bottom) y = Math.max(y, box.bottom)
  }
  return { x, y }
}

export class Joystick {
  readonly value: Point = { x: 0, y: 0 }
  private layout?: Layout
  private settings?: JoystickSettings
  private center?: Point
  private activation?: Box
  private pointer?: { id: number; x: number; y: number; captureLost: boolean; cancelled: boolean; touch?: number; type: string }
  private displacement: Point = { x: 0, y: 0 }
  private viewportScale = 1
  private maxTravel = fullSpeedDistance(1)

  constructor(
    private readonly surface: HTMLElement,
    private readonly zone: HTMLElement,
    private readonly visual: HTMLElement,
    private readonly enabled: () => boolean,
    private readonly changed?: (value: Point) => void,
  ) {
    this.knob = visual.querySelector('i')!
    zone.addEventListener('pointerdown', event => this.start(event))
    // Window listeners still receive this pointer if Safari drops capture during another touch.
    window.addEventListener('pointermove', event => this.move(event), { capture: true, passive: false })
    window.addEventListener('pointerup', event => this.end(event), true)
    window.addEventListener('pointercancel', event => {
      const pointer = this.pointer
      if (!pointer || pointer.id !== event.pointerId) return
      if (pointer.touch === undefined) this.reset()
      else {
        // An actual native touchend/touchcancel still clears the stick. Until then
        // WebKit can keep sending native touch events after cancelling the pointer.
        pointer.captureLost = pointer.cancelled = true
      }
    }, true)
    zone.addEventListener('lostpointercapture', event => {
      if (this.pointer?.id === event.pointerId) this.pointer.captureLost = true
    })
    // Link the native touch only as a fallback for WebKit dropping a held pointer's stream.
    zone.addEventListener('touchstart', event => {
      const pointer = this.pointer
      if (!pointer || pointer.type !== 'touch' || pointer.touch !== undefined) return
      const touch = Array.from(event.changedTouches).find(point =>
        Math.hypot(point.clientX - pointer.x, point.clientY - pointer.y) <= 2)
      if (touch) pointer.touch = touch.identifier
    }, { passive: true })
    window.addEventListener('touchmove', event => {
      if (!this.pointer?.captureLost) return
      const touch = this.matchTouch(event)
      if (touch) this.steer(touch.clientX, touch.clientY)
    }, { capture: true, passive: true })
    const endTouch = (event: TouchEvent) => { if (this.matchTouch(event)) this.reset() }
    window.addEventListener('touchend', endTouch, true)
    window.addEventListener('touchcancel', endTouch, true)
  }

  private readonly knob: HTMLElement

  configure(settings: JoystickSettings, surface: Surface, baseDiameter: number, viewportScale = 1) {
    const layout = joystickLayout(surface, settings, baseDiameter)
    if (!layout) this.reset()
    this.layout = layout
    this.settings = settings
    this.viewportScale = viewportScale
    this.maxTravel = fullSpeedDistance(settings.sensitivity)
    this.visual.hidden = this.zone.hidden = !layout
    if (!layout) return
    this.center = this.pointer && this.center && settings.mode === 'semiFloating'
      ? nearestCenter(this.center, layout.area, layout.barriers)! : layout.home
    const { home, diameter } = layout
    const half = activationDiameter[settings.activationArea] / 2
    this.activation = {
      left: Math.max(0, home.x - half), top: Math.max(0, home.y - half),
      right: Math.min(surface.width, home.x + half), bottom: Math.min(surface.height, home.y + half),
    }
    const { left, top, right, bottom } = this.activation
    Object.assign(this.zone.style, { left: left + 'px', top: top + 'px', width: right - left + 'px', height: bottom - top + 'px' })
    this.visual.style.width = diameter + 'px'
    this.visual.style.opacity = String(settings.opacity)
    this.draw()
    return layout.home
  }

  reset() {
    const pointer = this.pointer
    if (!pointer) return
    this.pointer = undefined
    this.center = this.layout?.home
    this.displacement = { x: 0, y: 0 }
    this.value.x = this.value.y = 0
    this.visual.classList.remove('steering')
    if (this.zone.hasPointerCapture(pointer.id)) this.zone.releasePointerCapture(pointer.id)
    this.draw()
    this.changed?.(this.value)
  }

  private start(event: PointerEvent) {
    const { layout, settings, activation } = this
    if (!this.enabled() || this.pointer || event.button !== 0 || !layout || !settings || !activation) return
    const local = pointOnSurface(this.surface, event)
    const point = { x: local.x / this.viewportScale, y: local.y / this.viewportScale }
    if (!within(point, activation) || layout.surface.buttons.some(button => within(point, button))) return
    event.preventDefault()
    this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, captureLost: false, cancelled: false, type: event.pointerType }
    this.capture(event.pointerId)
    if (settings.mode === 'semiFloating') this.center = nearestCenter(point, layout.area, layout.barriers)!
    this.visual.classList.add('steering')
    this.draw()
  }

  private capture(id: number) {
    try { this.zone.setPointerCapture(id) }
    catch { if (this.pointer?.id === id) this.pointer.captureLost = true }
  }

  private move(event: PointerEvent) {
    const pointer = this.pointer
    if (!pointer || pointer.id !== event.pointerId || pointer.cancelled) return
    if (event.pointerType === 'mouse' && event.buttons === 0) { this.reset(); return }
    if (event.cancelable) event.preventDefault()
    if (pointer.captureLost) {
      pointer.captureLost = false
      this.capture(pointer.id)
    }
    this.steer(event.clientX, event.clientY)
  }

  private matchTouch(event: TouchEvent) {
    const id = this.pointer?.touch
    if (id === undefined) return
    for (let i = 0; i < event.changedTouches.length; i++) {
      const touch = event.changedTouches[i]
      if (touch.identifier === id) return touch
    }
  }

  private steer(x: number, y: number) {
    const { pointer, layout, settings, center } = this
    if (!pointer || !layout || !settings || !center) return
    const delta = gameVector(x - pointer.x, y - pointer.y)
    const dx = this.displacement.x + delta.x
    const dy = this.displacement.y + delta.y
    pointer.x = x; pointer.y = y
    const distance = Math.hypot(dx, dy)
    // Discard overtravel even when the visible base is fixed or blocked at the edge.
    // The next opposite delta can then reduce speed immediately.
    const travel = Math.min(distance, this.maxTravel)
    const fraction = distance ? travel / distance : 0
    this.displacement.x = dx * fraction
    this.displacement.y = dy * fraction
    const deadTravel = settings.deadZone * baseInputRadius
    const strength = clamp((travel - deadTravel) / (this.maxTravel - deadTravel), 0, 1)
    this.value.x = distance ? dx / distance * strength : 0
    this.value.y = distance ? dy / distance * strength : 0
    if (settings.mode === 'semiFloating' && settings.followFinger && distance > this.maxTravel) {
      this.center = followCenter(center, (dx - this.displacement.x) / this.viewportScale,
        (dy - this.displacement.y) / this.viewportScale, layout)
    }
    this.draw()
    this.changed?.(this.value)
  }

  private end(event: PointerEvent) {
    if (this.pointer?.id === event.pointerId) this.reset()
  }

  private draw() {
    const { center, layout } = this
    if (!center || !layout) return
    this.visual.style.left = center.x + 'px'
    this.visual.style.top = center.y + 'px'
    const travel = layout.diameter * .27 / this.maxTravel
    this.knob.style.transform = `translate(${this.displacement.x * travel}px, ${this.displacement.y * travel}px)`
  }
}
