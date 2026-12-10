import type { MonsterData } from './config'
import { mr4DokudokuQuest, mr4EnenQuest, mr4MakuaQuest, mr4MascuteQuest, mr4MomimomiEmergency, mr4RavenQuest, quests, veteranQuest } from './quests'

// Each key is the existing hunt ID (save/unlock identity), not a stage's actor ID.
// Each value names the current normal solo encounter, including its latest tuning.
// Repeated entries remain separate objectives; each stage loads its own battle state.
const lineups = new Map<string,readonly string[]>([
  ['emperor-mr4-shore-trio',['MON_001_OVERGROWTH','earth-utsumania','kogobon']],
  ['emperor-mr4-shore-duo',['earth-wraith','shikouki']],
  ['emperor-mr4-heian-duo',['revotenshi','earth-galdhand']],
  ['emperor-mr4-jungle-wings',['revotenshi-variant','revotenshi-variant','revotenshi-variant']],
  ['kouper-raven-duo',['kouper-toiper','terracular-raven']],
  ['summit-trio',['wanda-butterfly-king','shikouki','kabamagia']],
  ['earth-tarunru-duo',['monster001','monster001']],
  ['earth-ganmel-trio',['ganmel','ganmel','ganmel']],
  ['earth-kaba-waves',['kabamagia','kabamagia','kabamagia','kabamagia','kabamagia','kabamagia']],
  ['cactus-revenge',['MON_001','MON_001','MON_001']],
])

const soloById=new Map([
  ...quests.filter(q=>!q.event&&q.monster.soloImpactTuned),
  veteranQuest,mr4DokudokuQuest,mr4EnenQuest,mr4MakuaQuest,mr4MascuteQuest,mr4MomimomiEmergency,mr4RavenQuest,
].map(q=>[q.monster.id,q.monster]))

export function sequentialMembers(data:MonsterData): readonly MonsterData[] | undefined {
  return lineups.get(data.id)?.map(id=>{
    const solo=soloById.get(id)
    if(!solo)throw new Error('Missing solo combat template for '+id)
    // All stages take place on the original group's field (never the solo quest map).
    return {...solo,fieldId:data.fieldId??solo.fieldId}
  })
}
