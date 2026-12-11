import type { MonsterData } from '../config'
import type { HunterId } from '../rankings'
import profiles from './profiles.json'
import { contactRule, telegraphedImpact } from './contacts'

export type InvestigationLevel = number | bigint | string
export type InvestigationModifiers = Readonly<{
  monsterHealth?: number
  monsterAttack?: number
  partResponse?: Readonly<Record<string, number>>
}>
interface EncounterBalance {
  referenceHp: number
  baseHp: number
  attackPressure: number
  targetSeconds: number
  hunter: Record<HunterId,number>
}
export const investigationProfiles: Readonly<Record<string, EncounterBalance>> = profiles

export function levelScales(level: InvestigationLevel) {
  if (typeof level === 'number' && !Number.isSafeInteger(level)) throw new RangeError('Use a decimal string for a large investigation level')
  if (typeof level === 'string' && !/^[1-9]\d*$/.test(level)) throw new RangeError('Invalid investigation level')
  // Only the first three decimal digits ever need converting. This keeps very
  // large saved levels cheap and independent of the numeric precision of JS.
  const capped = typeof level === 'string' ? (level.length > 3 ? 1000 : Number(level))
    : level >= 1000 ? 1000 : Number(level)
  if (capped < 1) throw new RangeError('Investigation starts at level 1')
  const progress = (capped - 1) / 999
  return {hp: 1 + .4 * progress, attack: 1 + .3 * progress}
}

function positiveFactor(value = 1) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError('Invalid investigation modifier')
  return value
}

export class InvestigationBalance {
  readonly profile: EncounterBalance
  readonly scales: ReturnType<typeof levelScales>
  private readonly hpScale: number
  private readonly attackScale: number
  private readonly attackModifier: number
  private readonly partResponse: Readonly<Record<string,number>>

  constructor(readonly encounter: string, level: InvestigationLevel, modifiers: InvestigationModifiers = {}) {
    if (!Object.hasOwn(profiles,encounter)) throw new Error('Unknown investigation encounter: '+encounter)
    this.profile = investigationProfiles[encounter]
    this.scales = levelScales(level)
    this.hpScale = this.scales.hp * positiveFactor(modifiers.monsterHealth)
    this.attackModifier = positiveFactor(modifiers.monsterAttack)
    this.attackScale = this.scales.attack * this.attackModifier
    this.partResponse = {...modifiers.partResponse}
    for (const value of Object.values(this.partResponse)) positiveFactor(value)
  }

  // Fresh root data for one investigation target. Native attack and part definitions remain read-only.
  prepare(data: MonsterData): MonsterData {
    if (data.investigation === this) return data
    if (data.investigation) throw new Error('Investigation model already belongs to another run')
    if (data.id !== this.encounter) throw new Error('Investigation target mismatch: '+data.id)
    const hp = Math.max(1, Math.round(this.profile.baseHp * this.hpScale))
    return {...data, hp, investigation: this}
  }

  playerHit(damage: number, hunter: HunterId, part: string) {
    return Math.round(damage * (this.profile.hunter[hunter]??1) * (this.partResponse[part] ?? 1))
  }

  // raw is expressed in HP points after the native move, phase and encounter factors.
  // Budget is for the sequence, rather than allowing every projectile the entire budget.
  resolveContact(raw: number, move: string, sourceId: string, guardChip = false) {
    if (raw <= 0) return 0
    const impact = guardChip ? undefined : telegraphedImpact[sourceId]?.[move]
    if (impact) {
      const [start,end] = impact
      const progress = (this.scales.hp - 1) / .4
      return Math.max(1, Math.round((start + (end - start) * progress) * this.attackModifier))
    }
    const rule = contactRule(move,sourceId)
    const cap = rule.budget / rule.hits
    const points = Math.min(cap, raw * rule.factor) * this.profile.attackPressure
    return Math.max(1, Math.round(points * this.attackScale))
  }
}
