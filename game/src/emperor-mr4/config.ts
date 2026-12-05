import type { MonsterData } from '../config'
import { defaultFieldId } from '../fields'
import { kogobon } from '../kogobon/config'
import { sabottenanbonOvergrowth } from '../sabottenanbon/config'
import { utsumania } from '../utsumania/config'

export const mr4Cactus:MonsterData={...sabottenanbonOvergrowth,hp:1250,fieldId:defaultFieldId}
export const mr4Curse:MonsterData={...utsumania,hp:1050,fieldId:defaultFieldId}
export const mr4Brute:MonsterData={...kogobon,hp:1150,fieldId:defaultFieldId}
export const mr4ShoreTrio:MonsterData={
  ...mr4Cactus,id:'emperor-mr4-shore-trio',name:'石浜に戻る影',
}
