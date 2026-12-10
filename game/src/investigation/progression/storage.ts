import {
  evaluateReward, natural, positiveLevel, progressFromTotal, totalAtLevel, unlockedAt, validId,
} from './rules'
import type { Grade, InvestigationQuest, Outcome } from './rules'

const database = 'megane-hunt-investigation-progression'
const profileKey = 'player'
type Counts = Record<string, string>

// Decimal strings are exact, JSON-safe and can be passed to a future UI without special serialization.
export interface InvestigationProfile {
  version: 1
  level: string
  xp: string
  totalXp: string
  clears: string
  failures: string
  highestClearedLevel: string
  monsterKills: Counts
  hunterClears: Counts
  unlocks: string[]
}
export interface InvestigationResult {
  runId: string // Generate once per attempt and reuse on every retry of its settlement.
  hunterId: string
  quest: InvestigationQuest
  outcome: Outcome
  elapsedMs: number
  defeatedOnFailure?: readonly string[] // Only mandatory targets actually defeated before failure.
}
export interface Receipt {
  runId: string
  outcome: Outcome
  grade: Grade | null
  gainedXp: number
  levelBefore: string
  levelAfter: string
  xpAfter: string
  newlyUnlocked: string[]
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid investigation save')
  return value as Record<string, unknown>
}
function counts(value: unknown): Counts {
  const result: Counts = Object.create(null)
  for (const [key, amount] of Object.entries(record(value))) {
    validId(key)
    result[key] = natural(amount).toString()
  }
  return result
}
function progress(total: bigint) {
  const { level, xp } = progressFromTotal(total)
  return { level: String(level), xp: String(xp), totalXp: String(total), unlocks: unlockedAt(level) }
}
function readProfile(raw: unknown): InvestigationProfile {
  const data = record(raw === undefined ? {} : raw)
  const legacy = data.version === undefined || data.version === 0
  if (!legacy && data.version !== 1) throw new Error('Unsupported investigation save version')
  const field = (key: string, fallback: unknown) => legacy && data[key] === undefined ? fallback : data[key]
  // Legacy partial profiles may have only level + remainder or only cumulative XP.
  // Validate any supplied values before replacing the redundant level / XP cache.
  const level = natural(field('level', 1))
  positiveLevel(level)
  const xp = natural(field('xp', 0))
  const total = legacy && data.totalXp === undefined ? totalAtLevel(level) + xp : natural(data.totalXp)
  const derived = progress(total)
  if (!legacy && (derived.level !== String(level) || derived.xp !== String(xp))) {
    throw new Error('Inconsistent investigation save')
  }
  return {
    version: 1, ...derived,
    clears: String(natural(field('clears', 0))),
    failures: String(natural(field('failures', 0))),
    highestClearedLevel: String(natural(field('highestClearedLevel', 0))),
    monsterKills: counts(field('monsterKills', {})), hunterClears: counts(field('hunterClears', {})),
  }
}
function increment(map: Counts, key: string) {
  map[key] = String(BigInt(map[key] ?? '0') + 1n)
}
function settle(profile: InvestigationProfile, result: InvestigationResult): Receipt {
  const { quest, hunterId } = result
  validId(hunterId)
  const reward = evaluateReward(quest, profile.level, result.outcome, result.elapsedMs)
  const before = profile.level
  const oldUnlocks = new Set(profile.unlocks)
  if (reward.outcome === 'clear') {
    profile.clears = String(BigInt(profile.clears) + 1n)
    increment(profile.hunterClears, hunterId)
    const cleared = positiveLevel(quest.level)
    if (cleared > BigInt(profile.highestClearedLevel)) profile.highestClearedLevel = String(cleared)
    for (const target of quest.targets) increment(profile.monsterKills, target.monsterId)
    Object.assign(profile, progress(BigInt(profile.totalXp) + BigInt(reward.xp)))
  } else {
    profile.failures = String(BigInt(profile.failures) + 1n)
    const remaining = new Map<string, number>()
    for (const { monsterId } of quest.targets) remaining.set(monsterId, (remaining.get(monsterId) ?? 0) + 1)
    const defeated = result.defeatedOnFailure ?? []
    if (!Array.isArray(defeated)) throw new TypeError('Expected a target list')
    for (const id of defeated) {
      const count = remaining.get(id) ?? 0
      if (!count) throw new RangeError('Defeated target exceeds quest roster')
      remaining.set(id, count - 1)
      increment(profile.monsterKills, id)
    }
  }
  return {
    runId: result.runId, outcome: reward.outcome, grade: reward.grade, gainedXp: reward.xp,
    levelBefore: before, levelAfter: profile.level, xpAfter: profile.xp,
    newlyUnlocked: profile.unlocks.filter(id => !oldUnlocks.has(id)),
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('profile')
      request.result.createObjectStore('runs', { keyPath: 'runId' })
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}
export async function transact<T>(stores: string[], operation: (tx: IDBTransaction) => Promise<T>): Promise<T> {
  const db = await openDatabase()
  try {
    const tx = db.transaction(stores, 'readwrite')
    const commit = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('Investigation transaction aborted'))
    })
    const work = operation(tx).catch(error => {
      try { tx.abort() } catch { /* Browser already aborted the transaction. */ }
      throw error
    })
    const [value] = await Promise.all([work, commit])
    return value
  } finally {
    db.close()
  }
}
export function get(store: IDBObjectStore, key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = store.get(key)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export function getInvestigationProfile(): Promise<InvestigationProfile> {
  return transact(['profile'], async tx => {
    const store = tx.objectStore('profile')
    const profile = readProfile(await get(store, profileKey))
    store.put(profile, profileKey)
    return profile
  })
}
export async function profileInTransaction(tx: IDBTransaction) {
  return readProfile(await get(tx.objectStore('profile'), profileKey))
}

export async function settleInTransaction(tx: IDBTransaction, result: InvestigationResult): Promise<Receipt> {
  validId(result.runId)
  const runs = tx.objectStore('runs')
  const existing = await get(runs, result.runId)
  if (existing !== undefined) return existing as Receipt
  const profile = await profileInTransaction(tx)
  const receipt = settle(profile, result)
  tx.objectStore('profile').put(profile, profileKey)
  runs.add(receipt)
  return receipt
}

export async function settleInvestigation(input: InvestigationResult): Promise<Receipt> {
  const result = structuredClone(input)
  if (result.runId.startsWith('board.')) throw new Error('Managed runs require board settlement')
  return transact(['runs', 'profile'], tx => settleInTransaction(tx, result))
}
