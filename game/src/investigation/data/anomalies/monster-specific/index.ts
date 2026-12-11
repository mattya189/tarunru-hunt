import { coreFamilies } from './families-core'
import { extendedFamilies } from './families-extended'
import { phasedFamilies } from './families-phased'
import type { Area, Draft, Family, SpecificAnomaly, Tag } from './schema'
export type { SpecificAnomaly, Family, FormBinding } from './schema'

/** Data version only. Not an enabled registry and not imported by production entry points. */
export const SPECIFIC_ANOMALY_VERSION = 'monster-specific-stage7-v1'
export const SPECIFIC_TIERS = freeze([
  { tier: 1, name: '変質型異変', minLevel: 30, danger: 1, cost: 2, xpMultiplier: 1.05 },
  { tier: 2, name: '進化型異変', minLevel: 60, danger: 2, cost: 3, xpMultiplier: 1.10 },
  { tier: 3, name: '極限型異変', minLevel: 90, danger: 3, cost: 4, xpMultiplier: 1.17 },
] as const)

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}

export const MONSTER_ANOMALY_FAMILIES: readonly Family[] = freeze([
  ...coreFamilies, ...extendedFamilies, ...phasedFamilies,
])

function radius(area: Area): number {
  if (area.shape === 'lane') return Math.hypot(area.lengthM, area.widthM / 2)
  if (area.shape === 'single-target') return area.reachM
  return area.radiusM
}

function define(family: Family, row: Draft, spec: typeof SPECIFIC_TIERS[number]): SpecificAnomaly {
  const [suffix, name, trigger, probability, condition, description, counterplay, warning,
    mode, base, maxHits, area, warningMs, durationMs, cooldownMs, openingMs, tags, opts] = row
  const { tier, danger, cost, minLevel, xpMultiplier } = spec
  const id = 'specific-' + family.id + '-' + suffix
  const canGuard = !opts?.unguardable && !opts?.positioningOnly
  const dodge = !opts?.positioningOnly
  const excludesTags = new Set<Tag>(tags)
  if (tags.includes('protected-route')) {
    excludesTags.add('ground')
    excludesTags.add('control')
    excludesTags.add('visibility')
  }
  if (tags.includes('major-warning')) {
    excludesTags.add('pressure')
    excludesTags.add('timing')
  }
  const hitDamage = base === null ? null : Array.from({ length: maxHits }, (_, i) =>
    Math.floor(base / maxHits) + (i >= maxHits - (base % maxHits) ? 1 : 0))
  return {
    id, name, description, counterplay, familyId: family.id, status:'draft',
    kind:'monster', tier, revision:1, danger, cost, minLevel, xpMultiplier,
    monsters:family.targets, formBindings:family.forms,
    activation: {
      trigger, condition, probability, durationMs, cooldownMs, owner: 'primary-target-actor',
      skipIf: ['owner-disabled', 'conflicting-native-phase', 'major-warning-busy', 'protected-route-unreachable'],
      ...(opts?.once ? { maxActivationsPerActor: 1 } : {}),
    },
    damage:{mode, base, source:mode === 'inherit' ? 'native-actor-cue' : 'specific-instance', maxHits: base === null ? null : maxHits, hitDamage, area, radiusM:radius(area)},
    defense:{mode:mode === 'inherit' ? 'inherit' : 'override', guard:canGuard, justGuard:canGuard, dodge},
    presentation:{warning, warningMs, effectKey:id},
    safety:{dodge, reposition:true, pressuresOpening:tags.includes('pressure'), openingMs, tags, excludesTags:[...excludesTags]},
    excludes:opts?.excludes ?? [],
  }
}

export const SPECIFIC_ANOMALIES: readonly SpecificAnomaly[] = freeze(
  MONSTER_ANOMALY_FAMILIES.flatMap(family => SPECIFIC_TIERS.map((spec, i) => define(family, family.rows[i], spec))),
)

/**
 * Story wrappers do not get another three entries on top of those of their actors.
 * Mounted quests still need owner/slot checks in a future adapter.
 */
export const COMPOSITE_ENCOUNTERS = freeze({
  'earth-ganmel-trio': ['ganmel'],
  'earth-tarunru-duo': ['tarunru'],
  'earth-kaba-waves': ['kabamagia'],
  'kouper-raven-duo': ['kouper', 'raven'],
  'cactus-revenge': ['sabottenanbon'],
  'summit-trio': ['wanda', 'shikouki', 'kabamagia'],
  'emperor-mr4-shore-trio': ['sabottenanbon', 'utsumania', 'kogobon'],
  'emperor-mr4-shore-duo': ['wraith', 'shikouki'],
  'emperor-mr4-temple-paper': ['kouper'],
  'emperor-mr4-heian-duo': ['revotenshi', 'galdhand'],
  'emperor-mr4-jungle-wings': ['revotenshi'],
} as const)

export function cueForActor(anomaly: SpecificAnomaly, actorId: string): string | undefined {
  return anomaly.formBindings.find(form => form.actorId === actorId)?.cues[anomaly.tier - 1]
}
