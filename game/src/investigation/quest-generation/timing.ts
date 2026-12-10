import type { Field, Target } from './catalog'
import type { Applied } from './anomalies'
import type { Difficulty } from './policy'

export const timePercent = { normal:100, rapid:80, tense:65, extreme:50, extended:130 } as const
export type TimeCondition = keyof typeof timePercent

export interface BalanceInput {
  team: readonly Target[]
  field: Field
  difficultyLevel: number
  anomalies: readonly Applied[]
}
export interface Balance {
  version: string
  /** Total active-clock seconds including defense, openings and field effects.
   * Return null for unsupported encounters. A measured adapter replaces the entire estimate. */
  estimate(input: BalanceInput): number | null
}

export const provisionalBalance: Balance = {
  version: 'estimated-times-1',
  estimate({team,field,difficultyLevel,anomalies}) {
    const progress = (difficultyLevel - 1) / 999
    const seconds = team.reduce((sum,t,index) => {
      const base = [0,50,55,60,75][t.stars]
      const defense = t.mechanics.includes('armor') ? 1.16 : 1
      const opening = t.mechanics.includes('airborne') ? 0.83 : t.mechanics.includes('summons') ? 0.86 : 0.95
      const pressure = anomalies.reduce((n,a) => {
        if (a.targetIndex !== null && a.targetIndex !== index) return n
        const costInTime = a.kind.startsWith('field') ? 0.024 : 0.012
        return n + costInTime * a.danger * a.strength
      }, 1)
      return sum + base / opening * defense * pressure
    },0)
    const crowding = (team.length - 1) * 0.025 * 24 / field.radius
    return seconds * (1 + 0.23 * progress) * (1 + crowding)
  },
}

export function timeOptions(estimate: number | null, d: Difficulty) {
  if (estimate === null || !Number.isFinite(estimate) || estimate <= 0) return []
  const expectedSeconds = Math.ceil(estimate)
  const minimum = Math.ceil(expectedSeconds * 1.10)
  if (minimum > 300) return []
  const baseSeconds = Math.min(240, Math.max(120, Math.ceil(expectedSeconds * (1.70 - 0.35 * d.fraction))))
  return (Object.keys(timePercent) as TimeCondition[]).flatMap(condition => {
    const limitSeconds = Math.min(300, Math.max(60, Math.ceil(baseSeconds * timePercent[condition] / 100)))
    return limitSeconds >= minimum ? [{condition, baseSeconds, limitSeconds, expectedSeconds}] : []
  })
}
