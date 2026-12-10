import { fields as allFields,legacyFields, fits, targets, type Field, type Target } from './catalog'
import { drawAnomalies, emptyRegistry, registered, type Applied, type Registry } from './anomalies'
import { difficulty, levelText, progressionRules, type Level, type ProgressionRules } from './policy'
import { randomFor, shuffled } from './random'
import { provisionalBalance, timeOptions, type Balance } from './timing'

export interface GenerateRequest { level: Level; reachedLevel: Level; seed?: string }
export interface Dependencies { progression?: ProgressionRules; balance?: Balance; registry?: Registry }
export const generatorVersion = 'quest-v2'
export function maxAttemptsForRoll(percentile: number) {
  if (!Number.isInteger(percentile) || percentile < 0 || percentile >= 100) throw new RangeError('Invalid percentile')
  if (percentile < 10) return 1
  if (percentile < 35) return 2
  if (percentile < 65) return 3
  if (percentile < 90) return 4
  return 5
}
export class NoEligibleQuest extends Error {}

export function createGenerator({progression = progressionRules, balance = provisionalBalance, registry = emptyRegistry}: Dependencies = {}) {
  const fields=registry.includeNewFields?allFields:legacyFields
  const entries = registered(registry)
  const versions = { generator:generatorVersion, progression:progression.version, balance:balance.version, catalog:registry.version }
  if (Object.values(versions).some(v => !/^[A-Za-z0-9._-]+$/.test(v))) throw new Error('Missing or invalid ruleset version')
  function generate(request: GenerateRequest) {
    const level = levelText(request.level)
    if (BigInt(level) > BigInt(levelText(request.reachedLevel))) throw new RangeError('Investigation level is locked')
    const seed = request.seed === undefined ? crypto.randomUUID() : request.seed
    if (typeof seed !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(seed)) throw new RangeError('Invalid quest seed')
    const d = difficulty(level.length > 3 ? 1000 : Number(level), progression)
    const maxAttempts = maxAttemptsForRoll(Math.floor(randomFor(seed + ":attempts")() * 100))
    const random = randomFor(seed)
    const build = (team: Target[], field: Field, anomalies: Applied[], fallback: boolean) => {
      const expected = balance.estimate({team, field, difficultyLevel:d.level, anomalies})
      const options = timeOptions(expected,d)
      if (!options.length) return null
      const time = fallback ? options.find(t => t.condition === 'normal') ?? options[options.length-1]
        : options[Math.floor(random() * options.length)]
      const targetIds = team.map(t => t.id)
      const anomalyCost = anomalies.reduce((sum,a) => sum + a.cost, 0)
      const xpInputs = { level, difficultyLevel:d.level, targetCount:team.length, stars:team.map(t => t.stars),
        anomalyCost, danger:anomalies.reduce((sum,a) => sum + a.danger * a.strength,0),
        condition:time.condition, expectedSeconds:time.expectedSeconds, limitSeconds:time.limitSeconds }
      return { id:[...Object.values(versions),level,seed].join(':'), versions:{...versions}, level,
        difficultyLevel:d.level, seed, maxAttempts, fieldId:field.id, targetIds, battleIds:team.map(t => t.battleId), targetCount:team.length,
        anomalies, anomalyCost, costBudget:d.budget, ...time, xpInputs, fallback }
    }
    for (let attempt = 0; attempt < 64; attempt++) {
      const field = fields[Math.floor(random() * fields.length)]
      const count = d.unlocks.multiple ? 1 + Math.floor(random() * 3) : 1
      const team: Target[] = []
      for (let slot = 0; slot < count; slot++) {
        const candidates = targets.filter(t => fits([...team,t],field))
        if (!candidates.length) break
        team.push(candidates[Math.floor(random() * candidates.length)])
      }
      if (team.length !== count) continue
      const anomalies = drawAnomalies(entries,team,field,d,random)
      const quest = build(team,field,anomalies,false)
      if (quest) return quest
    }
    // Exhaust the compatible singles. Never hand out a clamped, impossible timer.
    for (const field of shuffled(fields,random)) {
      for (const target of targets) {
        if (!fits([target],field)) continue
        const quest = build([target],field,[],true)
        if (quest) return quest
      }
    }
    throw new NoEligibleQuest('No supported encounter fits the time limit')
  }
  return {generate, versions}
}
export type Generator = ReturnType<typeof createGenerator>
export type Quest = ReturnType<Generator['generate']>
