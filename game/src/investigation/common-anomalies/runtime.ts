import { createResourceBudget, type ResourceBudget } from './resources'
import type { CommonRegistry, Encounter } from './registry'
import type { AnomalyEvent, CombatSignal, Trigger } from './types'

interface RuntimeOptions {
  /** Inject a shared battle budget when external monster/field handlers also spawn resources. */
  budget?: ResourceBudget
  random?: () => number
  onEvent?: (event: AnomalyEvent) => void
  onError?: (error: unknown) => void
}
type Scope = ReturnType<ResourceBudget['openScope']>

export function createCommonRuntime(registry: CommonRegistry, encounter: Encounter, {
  budget = createResourceBudget(), random = Math.random, onEvent, onError = console.error,
}: RuntimeOptions = {}) {
  const teamSize = encounter.team.length
  const slots = registry.resolve(encounter).map(entry => ({
    ...entry, readyAt: 0,
    state: null as null | { phase: 'pending'; due: number; signal: CombatSignal } |
      { phase: 'active'; due: number; signal: CombatSignal; resources: Scope },
  }))
  type Slot = (typeof slots)[number]
  const byTrigger = new Map<Trigger, Slot[]>()
  for (const slot of slots) {
    const trigger = slot.effect.definition.activation.trigger
    const bucket = byTrigger.get(trigger)
    if (bucket) bucket.push(slot)
    else byTrigger.set(trigger, [slot])
  }

  let now = 0, blocked = false, disposed = false, inCall = false
  let listener = onEvent
  function report(error: unknown) {
    try { onError(error) } catch (reportError) { console.error(reportError) }
  }
  function emit(slot: Slot, phase: AnomalyEvent['phase'], signal: CombatSignal) {
    if (!listener) return
    const { id, revision, name, presentation: { effectKey, warning, warningMs } } = slot.effect.definition
    try { listener({ phase, id, revision, name, timeMs: now, sourceSlot: signal.sourceSlot, effectKey, warning, warningMs }) }
    catch (error) { report(error) }
  }
  function finish(slot: Slot, phase: 'ended' | 'cancelled') {
    const state = slot.state
    if (!state) return
    slot.state = null
    slot.readyAt = now + slot.effect.definition.activation.cooldownMs
    if (state.phase === 'active') for (const error of state.resources.close()) report(error)
    emit(slot, phase, state.signal)
  }
  function start(slot: Slot, signal: CombatSignal) {
    const resources = budget.openScope()
    slot.state = { phase: 'active', due: now + slot.effect.durationMs, signal, resources }
    try { slot.start(slot.effect, signal, resources.scope) }
    catch (error) {
      finish(slot, 'cancelled')
      report(error)
      return
    }
    emit(slot, 'activated', signal)
  }
  function advance(timeMs: number, protectedWindow: boolean) {
    if (!Number.isFinite(timeMs) || timeMs < now || timeMs > Number.MAX_SAFE_INTEGER - 1e8) {
      throw new RangeError('Expected monotonic simulation time in ms')
    }
    now = timeMs
    blocked = protectedWindow
    // Finish/release everything due before trying to mount anything new at this tick.
    for (const slot of slots) {
      if (blocked) finish(slot, 'cancelled')
      else if (slot.state?.phase === 'active' && now >= slot.state.due) finish(slot, 'ended')
    }
    if (blocked) return
    for (const slot of slots) {
      if (slot.state?.phase === 'pending' && now >= slot.state.due) start(slot, slot.state.signal)
    }
  }
  function run(action: () => void) {
    if (disposed) return
    if (inCall) throw new Error('Anomaly runtime callbacks must not reenter runtime')
    inCall = true
    try { action() } finally { inCall = false }
  }

  return {
    /** Uses encounter simulation time (not wall time). Passing true marks a scripted protected window. */
    step: (timeMs: number, protectedWindow = false) => run(() => advance(timeMs, protectedWindow)),
    signal: (signal: CombatSignal, timeMs: number) => run(() => {
      const { sourceSlot, monsterHpRatio, trigger } = signal
      if (sourceSlot !== undefined && (!Number.isSafeInteger(sourceSlot) || sourceSlot < 0 || sourceSlot >= teamSize)) {
        throw new RangeError('Invalid anomaly signal owner')
      }
      if (monsterHpRatio !== undefined && (!Number.isFinite(monsterHpRatio) || monsterHpRatio < 0 || monsterHpRatio > 1)) {
        throw new RangeError('Invalid anomaly signal HP ratio')
      }
      advance(timeMs, blocked)
      if (blocked) return
      for (const slot of byTrigger.get(trigger) ?? []) {
        if (slot.state || now < slot.readyAt) continue
        const p = slot.effect.definition.activation
        if (p.maxMonsterHpRatio !== undefined &&
            (monsterHpRatio === undefined || monsterHpRatio > p.maxMonsterHpRatio)) continue
        if (slot.effect.probability <= 0) continue
        if (slot.effect.probability < 1) {
          const roll = random()
          if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new RangeError('Anomaly RNG must return [0,1)')
          if (roll >= slot.effect.probability) continue
        }
        const snapshot = Object.freeze({ trigger, sourceSlot, monsterHpRatio })
        const { warningMs } = slot.effect.definition.presentation
        if (warningMs > 0) {
          slot.state = { phase: 'pending', due: now + warningMs, signal: snapshot }
          emit(slot, 'warning', snapshot)
        } else start(slot, snapshot)
      }
    }),
    /** Safe to call repeatedly, including on aborted loads, retries and results transitions. */
    dispose: () => run(() => {
      disposed = true
      for (const slot of slots) finish(slot, 'cancelled')
      slots.length = 0
      byTrigger.clear()
      listener = undefined
    }),
    usage: budget.usage,
  }
}
