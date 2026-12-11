import {sampleForm} from '../../../encounters/sample-shore-form/data'
import type {quests} from '../../../quests'

export default {
  name:'石浜の試験狩猟', monster:sampleForm, difficulty:2,
  icon:'ganmel', attacks:'腕薙ぎ、突進、回転攻撃、跳躍プレス、潮鳴り震波',
  advice:['跳躍プレスの着地点から離れよう。'],
} satisfies (typeof quests)[number]
