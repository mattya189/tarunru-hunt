import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true, include: [] } })
const { difficultyLevel, requiredXp, totalAtLevel, progressFromTotal, unlockedAt, evaluateReward } =
  await server.ssrLoadModule('/src/investigation/progression/rules.ts')
await server.close()

const quest = {
  level: 100, targets: [{ monsterId: 'mascute', stars: 2 }], commonDanger: 0, commonCost: 0,
  monsterAnomaly: 0, fieldAnomaly: 0, timePressure: 0, timeLimitMs: 100000,
}
const reward = (overrides = {}, playerLevel = 100, elapsed = 80000, outcome = 'clear') =>
  evaluateReward({ ...quest, ...overrides }, playerLevel, outcome, elapsed)
for (const [level, price] of [[1,100], [100,398], [500,1797], [999,4392], [1000,4396], [1001,4396], [10000,4396]]) {
  assert.equal(requiredXp(level), price)
}
for (let level = 1; level <= 10000; level++) {
  const start = totalAtLevel(level)
  const cost = requiredXp(level)
  assert.equal(totalAtLevel(level + 1) - start, BigInt(cost))
  assert.deepEqual(progressFromTotal(start + BigInt(cost) - 1n), { level: BigInt(level), xp: BigInt(cost) - 1n })
  assert.equal(progressFromTotal(start).level, BigInt(level))
  assert.equal(difficultyLevel(level), Math.min(level, 1000))
  const ratio = cost / reward({ level }, level).xp
  const band = level < 50 ? [1,2] : level < 100 ? [2,2] : level < 300 ? [2,3] :
    level < 500 ? [3,3] : level < 700 ? [3,4] : [4,4]
  assert.ok(ratio >= band[0] && ratio <= band[1])
}
const hugeLevel = 10n ** 100n
assert.deepEqual(progressFromTotal(totalAtLevel(hugeLevel) + 19n), { level: hugeLevel, xp: 19n })
for (const v of [-1, 0, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '01', '3.1', null]) {
  assert.throws(() => requiredXp(v))
}
assert.equal(reward({}, 100).xp, 199)
assert.equal(reward({}, 120).xp, 100)
assert.equal(reward({}, 140).xp, 50)
assert.equal(reward({ level: 1000 }, hugeLevel).xp, 1099)
for (const [elapsed, grade] of [[0,'SS'], [50000,'SS'], [50001,'S'], [65000,'S'], [65001,'A'],
  [85000,'A'], [85001,'B'], [95000,'B'], [95001,'C'], [99999,'C']]) {
  assert.equal(reward({}, 100, elapsed).grade, grade)
}
for (const [outcome, elapsed] of [['clear',100000], ['clear',100001], ['death',100], ['timeout',100000]]) {
  assert.equal(reward({}, 100, elapsed, outcome).xp, 0)
  assert.equal(reward({}, 100, elapsed, outcome).grade, null)
}
for (const [key, factor] of [['commonDanger',1.03], ['commonCost',1.02],
  ['monsterAnomaly',1.08], ['fieldAnomaly',1.06], ['timePressure',1.10]]) {
  assert.deepEqual(reward({ [key]: 1 }).factors, { ...reward().factors, [key]: factor })
  assert.equal(reward({ [key]: 1 }).xp, Math.round(199 * factor))
}
const targets = [{ monsterId: 'mascute', stars: 1 }, { monsterId: 'momimomi_g', stars: 4 }]
assert.equal(reward({ targets }).xp, Math.round(199 * 1.1 * 1.7))
for (const overrides of [{ commonCost: -1 }, { fieldAnomaly: Infinity }, { timePressure: 3 },
  { targets: [] }, { targets: [{ monsterId: '__proto__', stars: 1 }] }, { timeLimitMs: 0 }]) {
  assert.throws(() => reward(overrides))
}
for (const [i, lv] of [20,30,40,60,90,200,300,500,700,900,1000].entries()) {
  assert.equal(unlockedAt(lv - 1).length, i)
  assert.equal(unlockedAt(lv).length, i + 1)
}
console.log('XP thresholds, pacing, gates, reward factors, outcomes and validation passed.')
