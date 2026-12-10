import { unlockedAt } from '../progression/rules'

export type Level = number | bigint | string

export function levelText(level: Level): string {
  if (typeof level === 'number' && !Number.isSafeInteger(level)) throw new RangeError('Use a decimal string for large levels')
  const text = String(level)
  if (!/^[1-9][0-9]*$/.test(text)) throw new RangeError('Expected a positive investigation level')
  return text
}

export interface Unlocks {
  fieldCommon: boolean
  fieldSpecific: boolean
  monsterTier: 0 | 1 | 2 | 3
  multiple: boolean
}
export interface ProgressionRules {
  version: string
  unlocks(difficultyLevel: number): Unlocks
}

export const progressionRules: ProgressionRules = {
  version: 'progression-1',
  unlocks(level) {
    const gates = unlockedAt(level)
    return {
      fieldCommon: gates.includes('common-field-anomaly'), fieldSpecific: gates.includes('field-specific-anomaly'),
      multiple: gates.includes('multi-target'), monsterTier: gates.includes('supreme-monster-anomaly') ? 3
        : gates.includes('advanced-monster-anomaly') ? 2 : gates.includes('monster-anomaly') ? 1 : 0,
    }
  },
}

export function difficulty(level: number, rules: ProgressionRules) {
  const fraction = (level - 1) / 999
  return {
    level, fraction, unlocks: rules.unlocks(level),
    maxCommon: 1 + Math.floor(fraction * 5),
    maxDanger: Math.min(5, 1 + Math.floor(fraction * 5)),
    strength: Math.min(3, 1 + Math.floor(fraction * 3)),
    budget: 2 + Math.floor(38 * fraction),
  }
}
export type Difficulty = ReturnType<typeof difficulty>
