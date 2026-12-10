import type { MonsterData } from '../config'
import { earthDosPou } from '../dos-pou/config'
import { kouper } from '../kouper/config'
import { soloPaceHp } from '../solo-pace-hp'

export const mr4TempleKouper:MonsterData={
  ...kouper,id:'emperor-mr4-temple-kouper',hp:soloPaceHp[kouper.id]??3400,soloImpactTuned:true,
}
export const mr4TemplePaper:MonsterData={
  ...mr4TempleKouper,id:'emperor-mr4-temple-paper',name:'紙の封印、二度の警報',
}
export const templeSoloPou:MonsterData={
  ...earthDosPou,fieldId:mr4TemplePaper.fieldId,hp:soloPaceHp[earthDosPou.id]??3700,soloImpactTuned:true,
}
export const templeReinforcements=[.70,.30] as const
