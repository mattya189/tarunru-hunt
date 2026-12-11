import type { Anomaly } from '../quest-generation/anomalies'

export const MAX_COMMON_ANOMALIES = 6
export const MAX_ANOMALY_DIFFICULTY = 1000
export type QuestLevel = string | number | bigint

export type Trigger = 'opening' | 'attack-started' | 'attack-ended' | 'monster-hit' |
  'player-hit' | 'phase-changed' | 'interval' | 'monster-defeated'
export interface CombatSignal {
  readonly trigger: Trigger
  readonly sourceSlot?: number
  readonly monsterHpRatio?: number
}

export interface Safety {
  /** A safe response independent of guard timing remains available. */
  readonly dodge: boolean
  readonly reposition: boolean
  /** The effect interferes with when the player can safely deal damage. */
  readonly pressuresOpening: boolean
  /** Minimum repeatable offensive opportunity certified by the handler. */
  readonly openingMs: number
  /** Exclusive families shared with monster/field anomalies. */
  readonly tags: readonly string[]
  readonly excludesTags: readonly string[]
}
export interface Compatibility {
  readonly id: string
  readonly excludes?: readonly string[]
  readonly safety: Safety
}

export interface CommonAnomaly extends Readonly<Omit<Anomaly, 'kind' | 'tier'>> {
  readonly kind: 'common'
  readonly name: string
  readonly description: string
  readonly status: 'draft' | 'implemented'
  readonly activation: Readonly<{
    trigger: Trigger
    probability: number
    maxMonsterHpRatio?: number
    cooldownMs: number
    durationMs: number
  }>
  readonly damage: Readonly<{ base: number; radiusM: number }>
  readonly scaling: Readonly<{
    damageAtCap: number
    radiusAtCap: number
    durationAtCap: number
    chanceBonusAtCap: number
    rankStep: number
  }>
  readonly defense: Readonly<{ guard: boolean; justGuard: boolean; dodge: boolean }>
  readonly safety: Safety
  readonly presentation: Readonly<{ warning: string; warningMs: number; effectKey: string }>
  readonly xpMultiplier: number
}

export interface ResolvedCommon {
  readonly definition: CommonAnomaly
  readonly level: number
  readonly rank: 1 | 2 | 3
  readonly damage: number
  readonly radiusM: number
  readonly probability: number
  readonly durationMs: number
}

export type Cleanup = () => void
export const MOBILE_LIMITS = Object.freeze({ attack: 4, clone: 1, particle: 48, hazard: 3 })
export type ResourceKind = keyof typeof MOBILE_LIMITS
export type ResourceCounts = Partial<Record<ResourceKind, number>>

export interface ResourceScope {
  /** Reserve before mounting anything. setup owns rollback if it throws before returning cleanup. */
  spawn(counts: ResourceCounts, setup: () => Cleanup): Cleanup | undefined
  /** Release non-spawn state (buffs, subscriptions, AI overrides) with the activation. */
  own(cleanup: Cleanup): void
}

export interface CommonHandler {
  readonly id: string
  readonly revision: number
  /** Synchronous. Route damage through existing combat resolution, never raw HP. */
  readonly start: (effect: ResolvedCommon, signal: CombatSignal, scope: ResourceScope) => void
}

export interface AnomalyEvent {
  readonly phase: 'warning' | 'activated' | 'ended' | 'cancelled'
  readonly id: string
  readonly revision: number
  readonly name: string
  readonly timeMs: number
  readonly sourceSlot?: number
  readonly effectKey: string
  readonly warning: string
  readonly warningMs: number
}
