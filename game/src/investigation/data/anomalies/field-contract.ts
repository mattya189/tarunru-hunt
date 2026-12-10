import type { FieldId } from '../../../fields'

export type { FieldId }
export type FieldPattern = 'periodic-floor' | 'moving-line' | 'shifting-refuge' | 'local-phenomenon'
export type Anchor = 'open-floor' | 'open-lane' | 'near-and-far' | 'open-rim'
  | 'coast' | 'sandbar' | 'temple-aisle' | 'temple-court' | 'ridge' | 'summit-seals'
  | 'heian-paving' | 'heian-gate' | 'heian-lantern-row' | 'forest-clearing' | 'forest-apron'
  | 'plaza' | 'plaza-frontage' | 'crosswalk' | 'road' | 'intersection'
  | 'bridge-deck' | 'bridge-approach' | 'night-tideline' | 'night-flats'
export type ConflictTag = 'persistent-ground-damage' | 'forced-movement' | 'visibility-denial'
  | 'single-route-required' | 'relocating-safe-zone' | 'high-vfx' | 'arena-wide-attack'
export type ProtectedWindow = 'native-safe-zone' | 'native-escape-route' | 'player-immobilized'
  | 'monster-interrupt-window' | 'monster-phase-transition' | 'wave-transition'
  | 'native-major-telegraph' | 'native-punish-window'

type Shape =
  | { readonly shape: 'disc'; readonly radiusM: number }
  | { readonly shape: 'annulus'; readonly innerRadiusM: number; readonly outerRadiusM: number }
  | { readonly shape: 'band'; readonly halfWidthM: number; readonly lengthM: number }
  | { readonly shape: 'refuge-pair'; readonly footprintRadiusM: number; readonly refugeRadiusM: number }

export type Range = Shape & {
  readonly anchor: Anchor
  readonly placement: 'fixed' | 'alternate' | 'sequence' | 'sweep' | 'sweep-return' | 'sweep-alternate' | 'snapshot-offset'
  readonly layout: 'ordered-anchor-slots' | 'anchor-axis' | 'opposite-sides' | 'diagonal' | 'clockwise'
  readonly maxZones: 1 | 2 | 3
  /** Move a band by this total distance along its anchor axis, starting after the warning. */
  readonly travelM?: number
  /** For snapshot-offset, a minimum offset from either original actor, in metres. */
  readonly targetOffsetM?: number
}

type Damage =
  | { readonly unit: 'points'; readonly base: number; readonly maxHitsPerActivation: 1 }
  | { readonly unit: 'tick'; readonly base: number; readonly maxHitsPerActivation: 2; readonly intervalS: number }
  | { readonly unit: 'statusOnly'; readonly base: 0; readonly maxHitsPerActivation: 0 }

export interface FieldAnomalyDef {
  readonly id: `field.${string}`
  readonly revision: 1
  readonly kind: 'field-common' | 'field-specific'
  readonly name: string
  readonly effect: string
  readonly counterplay: string
  readonly handler: FieldPattern
  readonly unlockLevel: number
  readonly fieldIds: readonly [FieldId, ...FieldId[]]
  readonly trigger: {
    readonly event: 'combat-elapsed'
    readonly firstEligibleS: number
    readonly minIntervalS: number
    readonly minIdleS: number
    readonly maxPending: 1
    readonly expireAfterS: number
  }
  readonly phases: {
    readonly telegraphS: number
    readonly activeS: number
    readonly pulses: 1 | 2 | 3
    readonly pulseIntervalS: number
  }
  readonly damage: Damage
  readonly range: Range
  readonly telegraphStyle: 'numbered-outline' | 'directional-stripes' | 'double-ring-refuges' | 'hatched-local'
  readonly status?: { readonly kind: 'move-speed'; readonly multiplier: number; readonly maxDurationS: number }
  readonly defense: { readonly guard: boolean; readonly justGuard: boolean; readonly evade: boolean }
  readonly danger: 1 | 2 | 3
  readonly cost: 2 | 3 | 4 | 5
  readonly conflicts: {
    readonly exclusionGroup: 'investigation.field'
    readonly forbiddenTags: readonly ConflictTag[]
    readonly requiresProtectedWindows: readonly ProtectedWindow[]
  }
  readonly mobile: { readonly movingZones: 0 | 1; readonly majorWarnings: 0 | 1 }
  readonly timeLimitMultiplier: number
  readonly xpMultiplier: number
  readonly enabled: false
}

export interface FieldAnomalyProfile {
  readonly fieldId: FieldId
  readonly boundary: { readonly shape: 'circle' | 'square'; readonly radiusM: number }
  readonly terrain: string
  readonly obstacles: string
  readonly camera: { readonly pitch: number; readonly landscapeDistanceM: number; readonly focusY: number; readonly notes: string }
  readonly lighting: { readonly fill: number; readonly sun: number; readonly notes: string }
  readonly fog: { readonly color: string; readonly density: number }
  readonly mobileRisk: 'medium' | 'high'
  readonly mobileNotes: string
  /** Candidate seeds only. Each slot is world-space X/Z; validate against the prepared arena before use. */
  readonly anchors: Readonly<Partial<Record<Anchor, { readonly axis: 'x' | 'z'; readonly slotsXZ: readonly (readonly [number, number])[] }>>>
}

export const FIELD_ANOMALY_RULES = {
  catalogRevision: 1,
  maxEquipped: 1,
  supportedStrengths: ['I'],
  universalForbiddenTags: ['single-route-required', 'relocating-safe-zone'],
  universalProtectedWindows: [
    'native-safe-zone', 'native-escape-route', 'player-immobilized', 'monster-interrupt-window',
    'monster-phase-transition', 'wave-transition', 'native-major-telegraph', 'native-punish-window',
  ],
  coexistence: {
    minSafeSpots: 2,
    minSafeRadiusM: 2,
    minEscapeWidthM: 2.8,
    minSpawnClearanceM: 3,
    minEdgeClearanceM: 1.25,
    maxFootprintRatio: .22,
    minClearAttackWindowS: 4.5,
    preserveMeleeAccess: true,
    preserveRangedLineOfSight: true,
    skipIfPlacementOrVisibilityUnverified: true,
    skipIfSlowestHunterCannotReachRefugeWithinWarning: true,
    cancelIfNativeReservationChanges: true,
    lockTelegraphedGeometry: true,
    damageRoute: 'existing-player-defense',
    useMonsterLevelDamageMultiplier: false,
    countHitsAcrossAllPulses: true,
    outcomeEndsHazards: true,
    triggersMonsterMechanics: false,
  },
  mobile: {
    maxMovingZones: 2,
    maxMajorWarnings: 1,
    maxFieldZones: 3,
    maxNewLights: 0,
    maxNewShadowCasters: 0,
    maxNewColliders: 0,
    maxFullscreenPasses: 0,
    qualityChangesGameplay: false,
  },
} as const
