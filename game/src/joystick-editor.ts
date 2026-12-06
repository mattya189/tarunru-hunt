import type { ControlLayout } from './control-layout'
import { bindEditorButton } from './input'
import { Joystick, joystickLayout } from './joystick'
import { defaultJoystick, type JoystickPreferences, type JoystickSettings, type Point } from './joystick-settings'

const ranges = {
  size: ['表示サイズ', 60, 150],
  sensitivity: ['移動感度', 50, 150],
  opacity: ['不透明度', 10, 100],
  deadZone: ['デッドゾーン', 0, 20],
} as const
type Range = keyof typeof ranges
const directions = ['右', '右下', '下', '左下', '左', '左上', '上', '右上']
const previewLabels = { counter:'反撃斬り', focus:'集火弾', deathline:'死線', leap:'飛び噛み', scatter:'ばら撒き弾', analyze:'弱点解析', condense:'毒素凝縮', flight:'飛翔斬り', attack:'斬撃', charge:'溜め斬り', skill:'踏み込み', guard:'ガード',
  dodge: '回避', potion: '回復薬', lock: '照準', pause: '停止' }

export class JoystickEditor {
  private readonly root = document.createElement('section')
  private readonly viewport: HTMLElement
  private readonly surface: HTMLElement
  private readonly visual: HTMLElement
  private readonly buttons: HTMLElement
  private readonly readings: HTMLOutputElement
  private readonly bearing: HTMLElement
  private readonly strength: HTMLMeterElement
  private readonly joystick: Joystick
  private readonly choices: HTMLButtonElement[]
  private readonly mode: HTMLSelectElement
  private readonly area: HTMLSelectElement
  private readonly follow: HTMLInputElement
  private readonly sliders: [Range, HTMLInputElement, HTMLOutputElement][]
  private readonly hint: HTMLElement
  private draft = defaultJoystick
  private editPosition = true
  private targetCount = 1
  private scale = 1
  private drag?: { id: number; offset: Point }
  private active = false

  constructor(private readonly preferences: JoystickPreferences, private readonly layout: ControlLayout,
    back: () => void) {
    this.root.className = 'joystick-editor'
    this.root.innerHTML = `
      <h2 id="joystick-heading" tabindex="-1">スティック調整</h2>
      <div class="joystick-editor-body">
        <div class="joystick-fields">
          <label>操作方式<select id="joystick-mode"><option value="semiFloating">半固定式</option><option value="fixed">固定式</option></select></label>
          ${(Object.keys(ranges) as Range[]).map(key => {
            const [label, min, max] = ranges[key]
            return `<label for="joystick-${key}">${label}<input id="joystick-${key}" type="range" min="${min}" max="${max}"><output for="joystick-${key}"></output></label>`
          }).join('')}
          <label>タッチ受付範囲<select id="joystick-area"><option value="narrow">狭い</option><option value="standard">標準</option><option value="wide">広い</option></select></label>
          <label class="joystick-follow">中心追従<input id="joystick-follow" type="checkbox"></label>
        </div>
        <div class="joystick-preview">
          <div class="joystick-preview-tabs" role="group" aria-label="プレビューの操作">
            <button type="button" class="secondary" data-preview="edit">配置編集</button>
            <button type="button" class="secondary" data-preview="test">操作テスト</button>
          </div>
          <div class="joystick-preview-viewport">
            <div class="joystick-preview-surface">
              <div class="joystick-zone"></div>
              <div class="joystick-base" aria-label="スティックの初期位置" role="img" tabindex="0"><i></i></div>
              <div class="joystick-preview-buttons" aria-hidden="true"></div>
            </div>
          </div>
          <small class="joystick-edit-hint" id="joystick-edit-hint">スティックをドラッグ、または矢印キーで移動</small>
          <output class="joystick-reading" hidden><span></span><meter min="0" max="1" value="0" aria-label="入力強度"></meter></output>
        </div>
      </div>
      <div class="joystick-editor-footer">
        <button type="button" class="secondary" data-joystick="reset">初期設定に戻す</button>
        <button type="button" class="secondary" data-joystick="cancel">キャンセル</button>
        <button type="button" class="primary" data-joystick="save">保存</button>
      </div>`
    this.viewport = this.root.querySelector('.joystick-preview-viewport')!
    this.surface = this.root.querySelector('.joystick-preview-surface')!
    this.visual = this.root.querySelector('.joystick-base')!
    this.buttons = this.root.querySelector('.joystick-preview-buttons')!
    this.hint = this.root.querySelector('.joystick-edit-hint')!
    this.readings = this.root.querySelector('.joystick-reading')!
    this.bearing = this.readings.querySelector('span')!
    this.strength = this.readings.querySelector('meter')!
    this.mode = this.root.querySelector('#joystick-mode')!
    this.area = this.root.querySelector('#joystick-area')!
    this.follow = this.root.querySelector('#joystick-follow')!
    this.choices = [...this.root.querySelectorAll<HTMLButtonElement>('[data-preview]')]
    this.sliders = (Object.keys(ranges) as Range[]).map(key =>
      [key, this.root.querySelector(`#joystick-${key}`)!, this.root.querySelector(`output[for="joystick-${key}"]`)!])
    this.joystick = new Joystick(this.surface, this.surface.querySelector('.joystick-zone')!, this.visual,
      () => this.active && !this.editPosition, value => this.showInput(value))

    for (const [key, input] of this.sliders) input.addEventListener('input', () => this.change({ [key]: input.valueAsNumber / 100 }))
    this.mode.addEventListener('change', () => this.change({ mode: this.mode.value as JoystickSettings['mode'] }))
    this.area.addEventListener('change', () => this.change({ activationArea: this.area.value as JoystickSettings['activationArea'] }))
    this.follow.addEventListener('change', () => this.change({ followFinger: this.follow.checked }))
    for (const button of this.choices) bindEditorButton(button, () => this.setPreview(button.dataset.preview === 'edit'))
    bindEditorButton(this.root.querySelector<HTMLButtonElement>('[data-joystick="reset"]')!, () => this.change(defaultJoystick))
    bindEditorButton(this.root.querySelector<HTMLButtonElement>('[data-joystick="cancel"]')!, back)
    bindEditorButton(this.root.querySelector<HTMLButtonElement>('[data-joystick="save"]')!, () => {
      this.preferences.save(this.draft)
      back()
    })
    this.visual.addEventListener('pointerdown', event => this.startDrag(event))
    this.visual.addEventListener('pointermove', event => {
      if (event.pointerId !== this.drag?.id) return
      const point = this.point(event)
      this.place({ x: point.x + this.drag.offset.x, y: point.y + this.drag.offset.y })
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.visual.addEventListener(type, event => { if (event.pointerId === this.drag?.id) this.resetInput() })
    }
    this.visual.addEventListener('keydown', event => {
      if (!this.editPosition) return
      const motion: Record<string, Point> = {
        ArrowLeft: { x: -8, y: 0 }, ArrowRight: { x: 8, y: 0 },
        ArrowUp: { x: 0, y: -8 }, ArrowDown: { x: 0, y: 8 },
      }
      const offset = motion[event.key]
      if (!offset) return
      const center = this.center()
      event.preventDefault()
      this.place({ x: center.x + offset.x, y: center.y + offset.y })
    })
    new ResizeObserver(() => this.refresh()).observe(this.viewport)
  }

  open(panel: HTMLElement, targetCount: number) {
    this.draft = this.preferences.value
    this.targetCount = targetCount
    this.active = true
    panel.append(this.root)
    this.setPreview(true)
    this.refresh()
    this.root.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true })
  }

  close() {
    if (!this.active) return
    this.resetInput()
    this.active = false
    this.root.remove()
  }

  resetInput() {
    const id = this.drag?.id
    this.drag = undefined
    if (id !== undefined && this.visual.hasPointerCapture(id)) this.visual.releasePointerCapture(id)
    this.joystick.reset()
  }

  refresh() {
    if (!this.active) return
    const { surface, base, placements } = this.layout.preview(this.targetCount)
    const { width, height } = surface
    const scale = Math.min(this.viewport.clientWidth / width, this.viewport.clientHeight / height, 1)
    if (!Number.isFinite(scale) || scale <= 0) return
    this.scale = scale
    Object.assign(this.surface.style, { width: width + 'px', height: height + 'px', scale: String(scale) })
    this.drawButtons(placements)
    this.joystick.configure(this.draft, surface, base, scale)
  }

  private drawButtons(placements: ReturnType<ControlLayout['preview']>['placements']) {
    const boxes = placements.flatMap(({ id, boxes }) => boxes.map(box => ({ id, box })))
    if (this.buttons.childElementCount !== boxes.length) {
      this.buttons.replaceChildren(...boxes.map(() => document.createElement('span')))
    }
    boxes.forEach(({ id, box }, i) => {
      const button = this.buttons.children[i] as HTMLElement
      button.textContent = previewLabels[id]
      Object.assign(button.style, {
        left: box.left + 'px', top: box.top + 'px', width: box.right - box.left + 'px', height: box.bottom - box.top + 'px',
      })
    })
  }

  private setPreview(edit: boolean) {
    this.resetInput()
    this.editPosition = edit
    this.surface.dataset.edit = String(edit)
    this.visual.tabIndex = edit ? 0 : -1
    this.visual.setAttribute('aria-describedby', edit ? this.hint.id : '')
    this.hint.hidden = !edit
    this.readings.hidden = edit
    this.showInput({ x: 0, y: 0 })
    for (const button of this.choices) button.setAttribute('aria-pressed', String((button.dataset.preview === 'edit') === edit))
    this.syncFields()
  }

  private showInput({ x, y }: Point) {
    const magnitude = Math.min(1, Math.hypot(x, y))
    this.strength.value = magnitude
    if (magnitude === 0) { this.bearing.textContent = '方向 ―　0%'; return }
    const degrees = (Math.round(Math.atan2(y, x) * 180 / Math.PI) + 360) % 360
    const direction = directions[Math.round(degrees / 45) % 8]
    this.bearing.textContent = `${direction} ${degrees}°　${Math.round(magnitude * 100)}%`
  }

  private syncFields() {
    this.mode.value = this.draft.mode
    this.area.value = this.draft.activationArea
    this.follow.checked = this.draft.followFinger
    this.follow.disabled = this.draft.mode === 'fixed'
    for (const [key, input, output] of this.sliders) {
      input.value = String(Math.round(this.draft[key] * 100))
      output.value = input.value + '%'
    }
  }

  private change(patch: Partial<JoystickSettings>) {
    this.resetInput()
    this.draft = { ...this.draft, ...patch }
    this.syncFields()
    this.refresh()
  }

  private point(event: PointerEvent): Point {
    const rect = this.surface.getBoundingClientRect()
    return { x: (event.clientX - rect.left) / this.scale, y: (event.clientY - rect.top) / this.scale }
  }

  private center(): Point {
    return { x: this.visual.offsetLeft, y: this.visual.offsetTop }
  }

  private startDrag(event: PointerEvent) {
    if (!this.editPosition || this.drag || event.button !== 0) return
    event.preventDefault()
    this.visual.focus({ preventScroll: true })
    const point = this.point(event), center = this.center()
    this.drag = { id: event.pointerId, offset: { x: center.x - point.x, y: center.y - point.y } }
    this.visual.setPointerCapture(event.pointerId)
  }

  private place(point: Point) {
    const { surface, base } = this.layout.preview(this.targetCount)
    if (!surface.width || !surface.height) return
    const requested = { x: point.x / surface.width, y: point.y / surface.height }
    const fit = joystickLayout(surface, { ...this.draft, position: requested }, base)
    if (!fit) return
    this.draft = { ...this.draft, position: { x: fit.home.x / surface.width, y: fit.home.y / surface.height } }
    this.refresh()
  }
}
