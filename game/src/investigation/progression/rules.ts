// Reward rules v1. A standard hunt is one same-level ★2 target with an A grade.
export const rules = {
  difficultyCap: 1000,
  baseXp: 100,
  xpPerDifficultyLevel: 1,
  // Linear interpolation between [level, standard hunts needed].
  pace: [[1, 1], [50, 2], [100, 2], [300, 3], [500, 3], [700, 4]],
  stars: [0.85, 1, 1.15, 1.35],
  extraTarget: 0.7,
  commonDanger: 0.03,
  commonCost: 0.02,
  monsterAnomaly: 0.08,
  fieldAnomaly: 0.06,
  timePressure: [1, 1.1, 1.25],
  grades: [
    { grade: 'SS', remaining: 0.50, factor: 1.25 },
    { grade: 'S', remaining: 0.35, factor: 1.12 },
    { grade: 'A', remaining: 0.15, factor: 1 },
    { grade: 'B', remaining: 0.05, factor: 0.95 },
    { grade: 'C', remaining: 0, factor: 0.90 },
  ],
  gapHalfLife: 20,
} as const

export const unlockRules = [
  [20, 'common-field-anomaly'], [30, 'monster-anomaly'], [40, 'field-specific-anomaly'],
  [60, 'advanced-monster-anomaly'], [90, 'supreme-monster-anomaly'],
  [200, 'extreme-combinations'], [300, 'multi-target'], [500, 'divine-disaster'],
  [700, 'end-times'], [900, 'world-collapse'], [1000, 'infinite-investigation'],
] as const

export type Integer = bigint | number | string
export function natural(value: unknown): bigint {
  if (typeof value === 'bigint' && value >= 0n) return value
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return BigInt(value)
  if (typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value)) return BigInt(value)
  throw new RangeError('Expected a nonnegative integer')
}
export function positiveLevel(value: Integer): bigint {
  const level = natural(value)
  if (!level) throw new RangeError('Investigation level starts at 1')
  return level
}
export function difficultyLevel(level: Integer): number {
  const value = positiveLevel(level)
  return value >= BigInt(rules.difficultyCap) ? rules.difficultyCap : Number(value)
}
function base(difficulty: number) {
  return rules.baseXp + (difficulty - 1) * rules.xpPerDifficultyLevel
}
function pace(level: number) {
  for (let i = 1; i < rules.pace.length; i++) {
    const [end, b] = rules.pace[i]
    const [start, a] = rules.pace[i - 1]
    if (level <= end) return a + (b - a) * (level - start) / (end - start)
  }
  return rules.pace[rules.pace.length - 1][1]
}
export function requiredXp(level: Integer): number {
  const d = difficultyLevel(level)
  return Math.round(base(d) * pace(d))
}

// prefix[i] is cumulative XP at level i+1; beyond the cap the price is constant.
const prefix = [0n]
for (let l = 1; l < rules.difficultyCap; l++) prefix.push(prefix[l - 1] + BigInt(requiredXp(l)))
const cap = BigInt(rules.difficultyCap)
const capThreshold = prefix[rules.difficultyCap - 1]
const capPrice = BigInt(requiredXp(cap))
export function totalAtLevel(level: Integer): bigint {
  const l = positiveLevel(level)
  return l >= cap ? capThreshold + (l - cap) * capPrice : prefix[Number(l) - 1]
}
export function progressFromTotal(value: Integer) {
  const total = natural(value)
  if (total >= capThreshold) {
    const excess = total - capThreshold
    return { level: cap + excess / capPrice, xp: excess % capPrice }
  }
  let lo = 0, hi = prefix.length - 1
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (prefix[mid] <= total) lo = mid
    else hi = mid
  }
  return { level: BigInt(lo + 1), xp: total - prefix[lo] }
}
export function unlockedAt(level: Integer) {
  const actual = positiveLevel(level)
  return unlockRules.filter(([threshold]) => actual >= threshold).map(([, id]) => id)
}

export interface InvestigationQuest {
  level: Integer
  targets: readonly { monsterId: string; stars: 1 | 2 | 3 | 4 }[]
  // Aggregate integer points across the generated quest, each on a 0..10 scale.
  commonDanger: number
  commonCost: number
  specificXpFactor?: number
  monsterAnomaly: number
  fieldAnomaly: number
  timePressure: 0 | 1 | 2
  timeLimitMs: number
}
export type Outcome = 'clear' | 'death' | 'timeout' | 'retire' | 'abandoned'
export type Grade = typeof rules.grades[number]['grade']

export function validId(id: unknown): asserts id is string {
  if (typeof id !== 'string' || !id.trim() || id.length > 128 ||
      ['__proto__', 'prototype', 'constructor'].includes(id)) throw new RangeError('Invalid ID')
}
function integerIn(n: number, min: number, max: number) {
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new RangeError('Invalid quest parameter')
  return n
}
export function evaluateReward(quest: InvestigationQuest, playerLevel: Integer, outcome: Outcome, elapsedMs: number) {
  const d = difficultyLevel(quest.level)
  const gap = Math.max(0, difficultyLevel(playerLevel) - d)
  integerIn(quest.timeLimitMs, 1, Number.MAX_SAFE_INTEGER)
  integerIn(elapsedMs, 0, Number.MAX_SAFE_INTEGER)
  if (!['clear', 'death', 'timeout', 'retire', 'abandoned'].includes(outcome)) throw new RangeError('Unknown outcome')
  if (!Array.isArray(quest.targets) || !quest.targets.length) throw new RangeError('Missing targets')
  let starSum = 0
  for (const target of quest.targets) {
    validId(target.monsterId)
    starSum += rules.stars[integerIn(target.stars, 1, 4) - 1]
  }
  const result: Outcome = outcome === 'clear' && elapsedMs >= quest.timeLimitMs ? 'timeout' : outcome
  const fraction = (quest.timeLimitMs - elapsedMs) / quest.timeLimitMs
  const rating = result === 'clear' ? rules.grades.find(row => fraction >= row.remaining) : undefined
  if(quest.specificXpFactor!==undefined && (!Number.isFinite(quest.specificXpFactor)||quest.specificXpFactor<1||quest.specificXpFactor>2))throw Error('Invalid specific XP multiplier')
  const monsterPoints=integerIn(quest.monsterAnomaly,0,10)
  const factors = {
    stars: starSum / quest.targets.length,
    targets: 1 + rules.extraTarget * (quest.targets.length - 1),
    commonDanger: 1 + rules.commonDanger * integerIn(quest.commonDanger, 0, 10),
    commonCost: 1 + rules.commonCost * integerIn(quest.commonCost, 0, 10),
    monsterAnomaly: quest.specificXpFactor ?? (1 + rules.monsterAnomaly * monsterPoints),
    fieldAnomaly: 1 + rules.fieldAnomaly * integerIn(quest.fieldAnomaly, 0, 10),
    timePressure: rules.timePressure[integerIn(quest.timePressure, 0, 2)],
    grade: rating?.factor ?? 0,
    levelGap: 2 ** (-gap / rules.gapHalfLife),
  }
  const xp = Math.round(Object.values(factors).reduce((amount, factor) => amount * factor, base(d)))
  return { outcome: result, grade: rating?.grade ?? null, xp, factors }
}
