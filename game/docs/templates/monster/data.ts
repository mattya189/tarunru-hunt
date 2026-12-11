// Place all three TS/JSON declarations for the encounter in src/encounters/sample-shore-form/.
import {tidebeast,type MonsterData} from '../../config'

export const sampleForm:MonsterData={
  ...tidebeast,
  id:'sample-shore-form',
  name:'石浜の試験個体',
  fieldId:'FIELD_001',
}
