import { clamp } from './math'

export type Point = { x: number; y: number }
export type JoystickSettings = {
  mode: 'fixed' | 'semiFloating'
  size: number
  sensitivity: number
  opacity: number
  deadZone: number
  position: Point
  activationArea: 'narrow' | 'standard' | 'wide'
  followFinger: boolean
}

export const defaultJoystick: JoystickSettings = {
  mode: 'semiFloating',
  size: 1,
  sensitivity: 1,
  opacity: .6,
  deadZone: .05,
  position: { x: .18, y: .72 },
  activationArea: 'standard',
  followFinger: true,
}

const storageKey = 'shiosai-joystick'
const existingLayouts = ['shiosai-control-layout-landscape', 'shiosai-control-layout']

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}

function number(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback
}

export function normalizeJoystick(value: unknown): JoystickSettings {
  const settings = record(value), position = record(settings.position)
  return {
    mode: settings.mode === 'fixed' ? 'fixed' : defaultJoystick.mode,
    size: number(settings.size, defaultJoystick.size, .6, 1.5),
    sensitivity: number(settings.sensitivity, defaultJoystick.sensitivity, .5, 1.5),
    opacity: number(settings.opacity, defaultJoystick.opacity, .1, 1),
    deadZone: number(settings.deadZone, defaultJoystick.deadZone, 0, .2),
    position: {
      x: number(position.x, defaultJoystick.position.x, 0, 1),
      y: number(position.y, defaultJoystick.position.y, 0, 1),
    },
    activationArea: settings.activationArea === 'narrow' || settings.activationArea === 'wide'
      ? settings.activationArea : defaultJoystick.activationArea,
    followFinger: typeof settings.followFinger === 'boolean' ? settings.followFinger : defaultJoystick.followFinger,
  }
}

function read(key: string): Record<string, unknown> {
  try { return record(JSON.parse(localStorage.getItem(key) ?? 'null')) }
  catch { return {} }
}

export class JoystickPreferences {
  value: JoystickSettings

  constructor() {
    const stored = read(storageKey)
    if ('joystick' in stored) {
      this.value = normalizeJoystick(stored.joystick)
      return
    }
    for (const key of existingLayouts) {
      const stick = record(read(key).stick)
      if (!Number.isFinite(stick.x) || !Number.isFinite(stick.y)) continue
      this.value = normalizeJoystick({ position: stick, size: stick.scale })
      return
    }
    this.value = normalizeJoystick(defaultJoystick)
  }

  save(value: JoystickSettings) {
    this.value = normalizeJoystick(value)
    try { localStorage.setItem(storageKey, JSON.stringify({ joystick: this.value })) }
    catch { /* Keep the settings in memory when storage is unavailable. */ }
  }
}
