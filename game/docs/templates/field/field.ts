import type {FieldData} from '../../../fields'

export default {
  name:'検証用の石浜', radius:24, playerSpawn:[0,8], monsterSpawn:[0,-2],
  background:'#a0afb0', fog:{color:'#a6ada5',density:.018},
  lighting:{sky:0xe2f4ff,ground:0xa9937d,fill:1.45},
  landscape:'shore',
} satisfies FieldData
