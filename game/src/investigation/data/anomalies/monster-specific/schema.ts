import type { Anomaly } from '../../../quest-generation/anomalies'

export type Tier = 1 | 2 | 3
export type Trigger = 'attack-started' | 'attack-ended' | 'phase-changed' | 'monster-hit'
export type Tag = 'timing' | 'steering' | 'ground' | 'pressure' | 'summon' | 'armor' |
  'visibility' | 'control' | 'projectile' | 'major-warning' | 'protected-route'

export type Area =
  | Readonly<{ shape: 'circle' | 'outside-circle'; radiusM: number }>
  | Readonly<{ shape: 'ring'; innerM: number; radiusM: number }>
  | Readonly<{ shape: 'lane'; lengthM: number; widthM: number }>
  | Readonly<{ shape: 'fan'; radiusM: number; angleDeg: number }>
  | Readonly<{ shape: 'single-target'; reachM: number }>

export interface FormBinding {
  /** Exact MonsterData id. A story wrapper id is not an actor id. */
  readonly actorId: string
  /** Audit key in the source, normalized by the future actor adapter, never used as a property lookup. */
  readonly cues: readonly [string, string, string]
  readonly requirement?: string
}

export interface SpecificAnomaly extends Readonly<Omit<Anomaly, 'kind' | 'tier' | 'monsters'>> {
  readonly kind: 'monster'
  readonly status: 'draft'
  readonly tier: Tier
  readonly familyId: string
  readonly formBindings: readonly FormBinding[]
  readonly monsters: readonly string[]
  readonly name: string
  readonly description: string
  readonly activation: Readonly<{
    trigger: Trigger
    condition: string
    owner: 'primary-target-actor'
    skipIf: readonly ('owner-disabled' | 'conflicting-native-phase' | 'major-warning-busy' | 'protected-route-unreachable')[]
    probability: number
    cooldownMs: number
    durationMs: number
    maxActivationsPerActor?: 1
  }>
  readonly damage: Readonly<{
    mode: 'none' | 'replace' | 'inherit' | 'conditional'
    source: 'native-actor-cue' | 'specific-instance'
    /** Total raw player HP points over all anomaly-owned contacts in one activation. Null = inherit native resolution. */
    base: number | null
    maxHits: number | null
    hitDamage: readonly number[] | null
    area: Area
    /** Broad-phase estimate, or the protected radius for outside-circle. Never use as the hit shape. */
    radiusM: number
  }>
  readonly defense: Readonly<{ mode: 'inherit' | 'override'; guard: boolean; justGuard: boolean; dodge: boolean }>
  readonly presentation: Readonly<{ warning: string; warningMs: number; effectKey: string }>
  readonly safety: Readonly<{
    dodge: boolean
    reposition: true
    pressuresOpening: boolean
    openingMs: number
    tags: readonly Tag[]
    excludesTags: readonly Tag[]
  }>
  readonly counterplay: string
  readonly xpMultiplier: number
}

export type Draft = readonly [
  suffix: string, name: string, trigger: Trigger, probability: number, condition: string,
  effect: string, counterplay: string, warning: string,
  mode: SpecificAnomaly['damage']['mode'], damage: number | null, maxHits: number, area: Area,
  warningMs: number, durationMs: number, cooldownMs: number, openingMs: number,
  tags: readonly Tag[], options?: Readonly<{
    unguardable?: true
    positioningOnly?: true
    once?: true
    excludes?: readonly string[]
  }>,
]

export interface Family {
  readonly id: string
  readonly name: string
  readonly source: readonly string[]
  readonly nativeMechanics: string
  readonly targets: readonly string[]
  readonly forms: readonly FormBinding[]
  readonly rows: readonly [Draft, Draft, Draft]
}
