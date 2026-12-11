import type { Field, Target } from './catalog'
import type { Difficulty } from './policy'
import { shuffled } from './random'

export interface Anomaly {
  id: string
  revision: number
  kind: 'common' | 'monster' | 'fieldCommon' | 'fieldSpecific'
  minLevel: number
  danger: number
  cost: number
  tier?: 1 | 2 | 3
  singleTargetOnly?:boolean
  maxTargets?: 1 | 2 | 3
  exclusiveWithKinds?: readonly Anomaly['kind'][]
  dangerFollowsUnlock?: boolean
  monsters?: readonly string[]
  fields?: readonly Field['id'][]
  forbiddenMechanics?: Target['mechanics']
  compatible?:(field:string,team:readonly string[])=>boolean
  excludes?: readonly string[]
}
export interface Applied {
  id: string
  revision: number
  kind: Anomaly['kind']
  /** Only personal anomalies have an owner. Zero is the first objective. */
  targetIndex: number | null
  strength: number
  danger: number
  cost: number
}
export interface Registry {
  includeNewFields?:boolean
  version: string
  definitions: readonly Anomaly[]
  /** Populated by the combat adapter with exact revisions having an active handler. */
  implemented: ReadonlySet<string>
}
export const handlerKey = (a: Pick<Anomaly,'id'|'revision'>) => a.id + '@' + a.revision
export const emptyRegistry: Registry = { version:'no-handlers-1', definitions:[], implemented:new Set() }

function positive(n: number) { return Number.isSafeInteger(n) && n > 0 }

export function registered(registry: Registry): Anomaly[] {
  const seen = new Set<string>()
  for (const a of registry.definitions) {
    if (!(/^[a-zA-Z0-9_-]+$/.test(a.id)||(a.kind==="fieldSpecific"&&/^field\.[0-9]{3}\.[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.id))) || seen.has(a.id) || !positive(a.revision)
        || !positive(a.cost) || !positive(a.danger) || a.danger > 5 || !positive(a.minLevel)
        || !['common','monster','fieldCommon','fieldSpecific'].includes(a.kind)
        || (a.kind === 'monster' && (!a.monsters?.length || ![1,2,3].includes(a.tier ?? 0)))
        || (a.kind === 'fieldSpecific' && !a.fields?.length)) {
      throw new Error('Invalid anomaly registration: ' + a.id)
    }
    seen.add(a.id)
  }
  return registry.definitions.filter(a => registry.implemented.has(handlerKey(a)))
}

export function drawAnomalies(entries: readonly Anomaly[], team: readonly Target[], field: Field, d: Difficulty, random: () => number) {
  const used: { entry: Anomaly; applied: Applied }[] = []
  let spent = 0
  const owners = team.map((_,i) => i)
  const commonLimit = 1 + Math.floor(random() * d.maxCommon)
  for (const a of shuffled(entries,random)) {
    if(a.singleTargetOnly&&team.length!==1)continue
    if (a.compatible&&!a.compatible(field.id,team.map(t=>t.id))) continue
    if (a.maxTargets && team.length>a.maxTargets) continue
    if (a.minLevel > d.level || (!a.dangerFollowsUnlock && a.danger > (a.kind==='monster'?Math.max(d.maxDanger,d.unlocks.monsterTier):d.maxDanger)) || (a.fields && !a.fields.includes(field.id))) continue
    if (a.kind === 'monster' && (a.tier ?? 1) > d.unlocks.monsterTier) continue
    if (a.kind === 'fieldCommon' && !d.unlocks.fieldCommon) continue
    if (a.kind === 'fieldSpecific' && !d.unlocks.fieldSpecific) continue
    if (used.some(u => a.excludes?.includes(u.entry.id) || u.entry.excludes?.includes(a.id)
      || a.exclusiveWithKinds?.includes(u.entry.kind) || u.entry.exclusiveWithKinds?.includes(a.kind))) continue
    if (a.kind === 'common' && used.filter(u => u.entry.kind === 'common').length >= commonLimit) continue
    if (a.kind.startsWith('field') && used.some(u => u.entry.kind.startsWith('field'))) continue

    const supported = (t: Target) => (!a.monsters || a.monsters.includes(t.id))
      && !a.forbiddenMechanics?.some(tag => t.mechanics.includes(tag))
    const candidates = a.kind === 'monster' ? shuffled(owners,random) : [null]
    for (const slot of candidates) {
      if (slot === null ? !team.every(supported) : !supported(team[slot])) continue
      if (slot !== null && used.some(u => u.applied.targetIndex === slot)) continue
      const affordable = Math.min(d.strength, Math.floor((d.budget - spent) / a.cost))
      if (affordable < 1) break
      const strength = 1 + Math.floor(random() * affordable)
      const cost = a.cost * strength
      used.push({ entry:a, applied:{ id:a.id, revision:a.revision, kind:a.kind, targetIndex:slot,
        strength, danger:a.danger, cost } })
      spent += cost
    }
  }
  return used.map(u => u.applied)
}
