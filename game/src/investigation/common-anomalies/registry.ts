import type { Anomaly, Applied, Registry } from '../quest-generation/anomalies'
import type { Field, Target } from '../quest-generation/catalog'
import { COMMON_ANOMALIES } from './catalog'
import { MAX_ANOMALY_DIFFICULTY, MAX_COMMON_ANOMALIES, type CommonAnomaly, type CommonHandler,
  type Compatibility, type QuestLevel, type ResolvedCommon } from './types'

export type ExternalAnomaly = Readonly<Anomaly> & Compatibility & { readonly kind: Exclude<Anomaly['kind'], 'common'> }
export interface Encounter {
  readonly level: QuestLevel
  readonly team: readonly Pick<Target, 'id' | 'mechanics'>[]
  readonly fieldId: Field['id']
  readonly anomalies: readonly Applied[]
}
export const MIN_OPENING_MS = 800
const token = /^[a-zA-Z0-9_-]+$/
const triggers = ['opening','attack-started','attack-ended','monster-hit','player-hit','phase-changed','interval','monster-defeated']
const finiteRange = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max
const intRange = (n: number, min: number, max: number) => Number.isSafeInteger(n) && finiteRange(n, min, max)
const key = ({ id, revision }: Pick<Anomaly, 'id' | 'revision'>) => id + '@' + revision

function immutable<T>(data: T): T {
  if (data && typeof data === 'object') {
    for (const child of Object.values(data)) immutable(child)
    Object.freeze(data)
  }
  return data
}

export function clampAnomalyLevel(level: QuestLevel): number {
  const s = String(level)
  if ((typeof level === 'number' && !Number.isSafeInteger(level)) || !/^[1-9][0-9]*$/.test(s)) {
    throw new RangeError('Invalid investigation level')
  }
  return s.length > 3 ? MAX_ANOMALY_DIFFICULTY : Number(s)
}

export function resolveCommon(definition: CommonAnomaly, level: QuestLevel, rank: 1 | 2 | 3): ResolvedCommon {
  if (!intRange(rank, 1, 3)) throw new RangeError('Invalid anomaly rank')
  const d = clampAnomalyLevel(level)
  const t = (d - 1) / (MAX_ANOMALY_DIFFICULTY - 1)
  const { damageAtCap, radiusAtCap, durationAtCap, chanceBonusAtCap, rankStep } = definition.scaling
  const ranked = 1 + (rank - 1) * rankStep
  const ratio = (end: number) => 1 + (end - 1) * t
  return Object.freeze({
    definition, level: d, rank,
    damage: Math.round(definition.damage.base * ratio(damageAtCap) * ranked),
    radiusM: definition.damage.radiusM * ratio(radiusAtCap),
    probability: Math.min(1, definition.activation.probability + t * chanceBonusAtCap),
    durationMs: Math.round(definition.activation.durationMs * ratio(durationAtCap)),
  })
}

/** Pairwise rules deliberately forbid stacking two escape restrictions or opening pressures. */
export function conflict(a: Compatibility, b: Compatibility): string | undefined {
  const x = a.safety, y = b.safety
  if (a.excludes?.includes(b.id) || b.excludes?.includes(a.id)) return 'explicit-exclusion'
  if (x.excludesTags.some(tag => y.tags.includes(tag)) || y.excludesTags.some(tag => x.tags.includes(tag))) return 'exclusive-mechanic'
  if ((!x.dodge || !x.reposition) && (!y.dodge || !y.reposition)) {
    return (!x.dodge || !y.dodge) && (!x.reposition || !y.reposition) ? 'no-escape' : 'escape-overlap'
  }
  if (x.pressuresOpening && y.pressuresOpening) return 'opening-overlap'
}

function validateSafety(a: Compatibility) {
  const s = a.safety
  if (![s.dodge, s.reposition, s.pressuresOpening].every(v => typeof v === 'boolean') ||
      (!s.dodge && !s.reposition) || !intRange(s.openingMs, MIN_OPENING_MS, Number.MAX_SAFE_INTEGER) ||
      [...s.tags, ...s.excludesTags].some(tag => !token.test(tag))) throw new Error('Unsafe anomaly: ' + a.id)
}

function validateCommon(a: CommonAnomaly) {
  const { activation: p, presentation: v, scaling: s, damage, defense } = a
  if (!a.name.trim() || !a.description.trim() || !['draft', 'implemented'].includes(a.status) ||
      !triggers.includes(p.trigger) || !finiteRange(p.probability, 0, 1) ||
      (p.maxMonsterHpRatio !== undefined && !finiteRange(p.maxMonsterHpRatio, 0, 1)) ||
      !intRange(p.cooldownMs, MIN_OPENING_MS, 3600000) || !intRange(p.durationMs, 1, 3600000) ||
      !v.warning.trim() || !token.test(v.effectKey) || !intRange(v.warningMs, 0, 60000) ||
      ![defense.guard, defense.justGuard, defense.dodge].every(b => typeof b === 'boolean') ||
      (a.safety.dodge && !defense.dodge) || !finiteRange(damage.base, 0, 1e6) ||
      !finiteRange(damage.radiusM, 0, 1e4) || (damage.base > 0 && v.warningMs < 1) ||
      ![s.damageAtCap, s.radiusAtCap, s.durationAtCap].every(n => finiteRange(n, 1, 10)) ||
      !finiteRange(s.chanceBonusAtCap, 0, 1) || !finiteRange(s.rankStep, 0, 1) ||
      !finiteRange(a.xpMultiplier, 1, 2)) throw new Error('Invalid common anomaly: ' + a.id)
}

export interface CatalogOptions {
  readonly version?: string
  readonly common?: readonly CommonAnomaly[]
  readonly handlers?: readonly CommonHandler[]
  readonly external?: readonly ExternalAnomaly[]
  readonly externalImplemented?: ReadonlySet<string>
}

export function createCommonRegistry({
  version = 'common-stage6-v1', common = COMMON_ANOMALIES, handlers = [],
  external = [], externalImplemented = new Set<string>(),
}: CatalogOptions = {}) {
  const all = [...common, ...external].map(a => immutable(structuredClone(a)))
  const byId = new Map(all.map(a => [a.id, a]))
  if (!/^[a-zA-Z0-9._-]+$/.test(version) || byId.size !== all.length) throw new Error('Invalid catalog version or duplicate anomaly ID')
  for (const a of all) {
    if (!token.test(a.id) || !intRange(a.revision, 1, Number.MAX_SAFE_INTEGER) ||
        !intRange(a.minLevel, 1, MAX_ANOMALY_DIFFICULTY) || !intRange(a.danger, 1, 5) ||
        !intRange(a.cost, 1, Number.MAX_SAFE_INTEGER) ||
        a.excludes?.some(id => !token.test(id)) ||
        !['common', 'monster', 'fieldCommon', 'fieldSpecific'].includes(a.kind) ||
        (a.kind === 'monster' && (!a.monsters?.length || !intRange(a.tier ?? 0, 1, 3))) ||
        (a.kind === 'fieldSpecific' && !a.fields?.length)) throw new Error('Invalid anomaly metadata: ' + a.id)
    validateSafety(a)
    if (a.kind === 'common') validateCommon(a)
  }

  const byHandler = new Map<string, CommonHandler['start']>()
  for (const h of handlers) {
    const a = byId.get(h.id)
    if (a?.kind !== 'common' || a.revision !== h.revision || typeof h.start !== 'function' || byHandler.has(key(h))) {
      throw new Error('Unknown, stale or duplicate common handler: ' + key(h))
    }
    byHandler.set(key(h), h.start)
  }
  const enabledKeys = all.filter(a => a.kind === 'common'
    ? a.status === 'implemented' && byHandler.has(key(a)) : externalImplemented.has(key(a))).map(key)
  const enabled = new Set(enabledKeys)
  const definitions: readonly Anomaly[] = Object.freeze(all.map(a => {
    const { kind, id, revision, minLevel, danger, cost, monsters, fields, forbiddenMechanics } = a
    const excludes = Array.from(new Set([...(a.excludes ?? []), ...all.filter(b => conflict(a, b)).map(b => b.id)]))
    return immutable({ kind, id, revision, minLevel, danger, cost, monsters, fields, forbiddenMechanics, excludes,
      singleTargetOnly: a.singleTargetOnly, tier: a.kind === 'common' ? undefined : a.tier })
  }))

  function resolve(encounter: Encounter) {
    const level = clampAnomalyLevel(encounter.level)
    if (!encounter.team.length) throw new Error('Missing anomaly encounter team')
    const picks = encounter.anomalies.map(pick => {
      const a = byId.get(pick.id)
      if (!a || a.revision !== pick.revision || a.kind !== pick.kind || !enabled.has(key(a)) ||
          a.minLevel > level || !intRange(pick.strength, 1, 3) || pick.danger !== a.danger ||
          pick.cost !== a.cost * pick.strength || (a.fields && !a.fields.includes(encounter.fieldId))) {
        throw new Error('Unknown, locked or invalid anomaly selection: ' + pick.id)
      }
      if (a.singleTargetOnly && encounter.team.length !== 1) throw new Error('Anomaly requires a solo objective: ' + a.id)
      let team = encounter.team
      if (a.kind === 'monster') {
        const slot = pick.targetIndex
        if (slot === null || !intRange(slot, 0, team.length - 1)) throw new Error('Invalid anomaly owner: ' + pick.id)
        team = [team[slot]]
      } else if (pick.targetIndex !== null) throw new Error('Unexpected anomaly owner: ' + pick.id)
      if (team.some(t => (a.monsters && !a.monsters.includes(t.id)) ||
                        a.forbiddenMechanics?.some(m => t.mechanics.includes(m)))) {
        throw new Error('Incompatible anomaly target: ' + pick.id)
      }
      return { a, pick }
    })

    if (picks.filter(({a}) => a.kind === 'common').length > MAX_COMMON_ANOMALIES) throw new Error('Too many common anomalies')
    if (picks.filter(({a}) => a.kind.startsWith('field')).length > 1) throw new Error('Too many field anomalies')
    for (let i = 0; i < picks.length; i++) for (let j = i + 1; j < picks.length; j++) {
      const lhs = picks[i], rhs = picks[j]
      if ((lhs.a.kind === 'common' && lhs.a.id === rhs.a.id) ||
          (lhs.pick.targetIndex !== null && lhs.pick.targetIndex === rhs.pick.targetIndex) || conflict(lhs.a, rhs.a)) {
        throw new Error('Conflicting anomalies: ' + lhs.a.id + '/' + rhs.a.id)
      }
    }
    return picks.flatMap(({a, pick}) => a.kind === 'common'
      ? [{ effect: resolveCommon(a, level, pick.strength as 1 | 2 | 3), start: byHandler.get(key(a))! }] : [])
  }

  return Object.freeze({
    list: Object.freeze(all.filter(a => a.kind === 'common')),
    get(id: string) {
      const entry = byId.get(id)
      return entry?.kind === 'common' ? entry : undefined
    },
    /** The Stage 4 generator consumes this projection. Drafts are never in `implemented`. */
    questRegistry: (): Registry => ({ version, definitions, implemented: new Set(enabled) }),
    resolve,
  })
}
export type CommonRegistry = ReturnType<typeof createCommonRegistry>

/** A future progression adapter can use this without charging Stage 4 danger/cost twice. */
export function commonXpMultiplier(effects: readonly ResolvedCommon[]): number {
  return effects.reduce((factor, effect) => factor * effect.definition.xpMultiplier, 1)
}
