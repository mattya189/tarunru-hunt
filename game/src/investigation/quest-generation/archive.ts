import type { Generator, Quest } from './generator'

/** Read the pre-attempt archive once, only when no persistent board exists.
 * Old snapshots cannot be submitted to begin a run or reinserted into a live board. */
export function previousQuests(storage: Storage, generator: Generator, level: string): Quest[] {
  const prefix = 'megane-hunt-investigation:quest:1:'
  const result: Quest[] = []
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key?.startsWith(prefix)) continue
    const old = JSON.parse(storage.getItem(key)!)
    if (old.versions?.generator !== 'quest-v1' || old.versions.progression !== 'provisional-gates-1') {
      throw new Error('未対応の旧調査データ')
    }
    const q = generator.generate({level:old.level, reachedLevel:level, seed:old.seed})
    const {maxAttempts: omitted, ...snapshot} = q
    snapshot.versions = {...q.versions, generator:'quest-v1', progression:'provisional-gates-1'}
    snapshot.id = [...Object.values(snapshot.versions),q.level,q.seed].join(':')
    if (key !== prefix + snapshot.id || JSON.stringify(snapshot) !== JSON.stringify(old)) throw new Error('旧調査データが一致しない')
    result.push(q)
  }
  return result
}
