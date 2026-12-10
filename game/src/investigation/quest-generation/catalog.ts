import { tidebeast, type MonsterData } from '../../config'
import { historicalInvestigationFields, investigationFieldVerified, registeredFieldIds, fieldFor, type FieldId } from '../../fields'
import { emperor } from '../../emperor/config'
import { kogobon } from '../../kogobon/config'
import { kogobonEmperor } from '../../kogobon/emperor-config'
import { sabottenanbon, sabottenanbonOvergrowth } from '../../sabottenanbon/config'
import { kouencho, enen, mr4Enen } from '../../kouencho/config'
import { ganmel } from '../../ganmel/config'
import { kabamagia } from '../../kabamagia/config'
import { revotenshi, variant, veteran } from '../../revotenshi/config'
import { raven, ravenEmperor, mr4RavenEmperor } from '../../raven/config'
import { shikouki } from '../../shikouki/config'
import { kouper } from '../../kouper/config'
import { manbunwaldo } from '../../manbunwaldo/config'
import { wanda } from '../../wanda/config'
import { dosPou } from '../../dos-pou/config'
import { utsumania } from '../../utsumania/config'
import { wraith } from '../../wraith/config'
import { galdhand } from '../../galdhand/config'
import { tarunruVariant } from '../../starfell/config'
import { darkFlare } from '../../dark-flare/config'
import { makuaPenguin, mr4Makua } from '../../makua/config'
import { mascuteData, mr4Mascute } from '../../mascute/config'
import { momimomi, mr4Momimomi } from '../../momimomi/config'
import { dokudoku, mr4Dokudoku } from '../../dokudoku/config'

type Mechanic = 'reserved-ground' | 'summons' | 'airborne' | 'armor'
export interface Target {
  id: string
  battleId: string
  radius: number
  stars: number
  slots: number
  minFieldRadius: number
  mechanics: readonly Mechanic[]
  /** A battle with its own scenery or layout contract may restrict fields. */
  fields?: readonly FieldId[]
}
const battleData = new Map<string,MonsterData>()
for (const data of [mr4Enen,mr4Makua,mr4Mascute,mr4Dokudoku,mr4Momimomi,mr4RavenEmperor]) battleData.set(data.id,data)
export function investigationMonster(id: string) {
  const data = battleData.get(id)
  if (!data) throw Error('Unknown investigation target: '+id)
  return data
}
function target(monster: MonsterData, stars: number, options: Partial<Omit<Target,'id'|'radius'|'stars'>> = {}): Target {
  battleData.set(monster.id,monster)
  return { id: monster.id, battleId: monster.id, radius: monster.radius, stars, slots: 1, minFieldRadius: 0, mechanics: [], ...options }
}

// Canonical huntable forms. Multi/wave quest IDs, mission HP overrides and temporary summons
// are not separate species. A slot reservation includes targetable dolls, clones and escorts.
export const targets: readonly Target[] = [
  target(sabottenanbon,1), target(sabottenanbonOvergrowth,2), target(kogobon,1), target(kogobonEmperor,4),
  target(tidebeast,2), target(emperor,4), target(tarunruVariant,3,{ mechanics:['reserved-ground'] }),
  target(kouencho,1,{ mechanics:['airborne'] }), target(enen,4,{ battleId:mr4Enen.id, mechanics:['airborne','reserved-ground'] }),
  target(ganmel,1), target(kabamagia,2), target(revotenshi,2,{ slots:3, mechanics:['summons'] }),
  target(veteran,4,{ slots:3, mechanics:['summons'] }), target(variant,2),
  target(raven,2), target(ravenEmperor,4,{ battleId:mr4RavenEmperor.id }), target(shikouki,3,{ mechanics:['airborne'] }),
  target(kouper,3), target(manbunwaldo,3,{ mechanics:['airborne'] }),
  target(wanda,4,{ mechanics:['airborne','reserved-ground'], fields:['FIELD_003'] }),
  target(dosPou,1,{ mechanics:['summons'], minFieldRadius:24 }),
  target(utsumania,2,{ slots:3, mechanics:['summons','reserved-ground'] }),
  target(wraith,2,{ mechanics:['reserved-ground'] }), target(galdhand,2),
  target(darkFlare,4,{ slots:3, mechanics:['summons','armor'], fields:['FIELD_008'] }),
  target(makuaPenguin,1,{ battleId:mr4Makua.id, mechanics:['reserved-ground'] }), target(mascuteData,2,{ battleId:mr4Mascute.id, mechanics:['armor'] }),
  target(dokudoku,3,{ battleId:mr4Dokudoku.id, mechanics:['airborne'] }),
  target(momimomi,4,{ battleId:mr4Momimomi.id, slots:3, minFieldRadius:30, mechanics:['summons','reserved-ground'] }),
]

// Keep the original seed ordering; newly added maps opt in after compatibility QA.
export const fields = registeredFieldIds.map(id=>fieldFor(id)).filter(investigationFieldVerified)
export const legacyFields=historicalInvestigationFields.map(id=>({...fieldFor(id),investigation:undefined}))
export type Field = typeof fields[number]

export function fits(team: readonly Target[], field: Field): boolean {
  if (!team.length || team.length > 3 || team.reduce((sum,t) => sum + t.slots, 0) > 3) return false
  if (field.investigation?.supportedMonsters && team.some(t=>!field.investigation!.supportedMonsters!.includes(t.id))) return false
  if (team.some(t => field.radius < t.minFieldRadius || (t.fields && !t.fields.includes(field.id)))) return false
  // Provisional maneuvering room per actor, allowing for approach, dodge and camera clearance.
  const required = team.reduce((sum,t) => sum + 5 + 4 * t.radius, 0)
  if (required > field.radius) return false
  return team.filter(t => t.mechanics.includes('reserved-ground')).length <= 1
}
