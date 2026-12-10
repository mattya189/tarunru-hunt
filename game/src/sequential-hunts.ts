import type { MonsterData } from './config'
import { mr4DokudokuQuest, mr4EnenQuest, mr4MakuaQuest, mr4MascuteQuest, mr4MomimomiEmergency, mr4RavenQuest, quests, veteranQuest } from './quests'
import { dokudoku, mr4Dokudoku } from './dokudoku/config'
import { enen, mr4Enen } from './kouencho/config'
import { makuaPenguin, mr4Makua } from './makua/config'
import { mascuteData, mr4Mascute } from './mascute/config'
import { momimomi, mr4Momimomi } from './momimomi/config'
import { ravenEmperor, mr4RavenEmperor } from './raven/config'
import { dosPou, earthDosPou } from './dos-pou/config'
import { earthTarunruVariant, tarunruVariant } from './starfell/config'
import { earthUtsumania, utsumania } from './utsumania/config'
import { earthWraith, wraith } from './wraith/config'
import { earthGaldhand, galdhand } from './galdhand/config'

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

const soloAliases=new Map<string,string>([
  [dokudoku.id,mr4Dokudoku.id], [enen.id,mr4Enen.id], [makuaPenguin.id,mr4Makua.id],
  [mascuteData.id,mr4Mascute.id], [momimomi.id,mr4Momimomi.id], [ravenEmperor.id,mr4RavenEmperor.id],
  [dosPou.id,earthDosPou.id], [tarunruVariant.id,earthTarunruVariant.id],
  [utsumania.id,earthUtsumania.id], [wraith.id,earthWraith.id], [galdhand.id,earthGaldhand.id],
])

/** Use only for multi-target relay actors. Persisted investigation IDs stay in the quest. */
export function investigationSequentialMember(data:MonsterData):MonsterData {
  // Prefer exact template IDs over a fallback alias so distinct forms are never collapsed.
  const solo=soloById.get(data.id)??soloById.get(soloAliases.get(data.id)??'')
  return solo?{...solo,fieldId:data.fieldId??solo.fieldId}:{...data}
}

export function sequentialMembers(data:MonsterData): readonly MonsterData[] | undefined {
  return lineups.get(data.id)?.map(id=>{
    const solo=soloById.get(id)
    if(!solo)throw new Error('Missing solo combat template for '+id)
    // All stages take place on the original group's field (never the solo quest map).
    return {...solo,fieldId:data.fieldId??solo.fieldId}
  })
}
