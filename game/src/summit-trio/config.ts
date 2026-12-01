import type { MonsterData } from '../config'
import { wanda } from '../wanda/config'
import { shikouki } from '../shikouki/config'
import { kabamagia } from '../kabamagia/config'

// Keep Wanda's solo HP and both phase gates. Budget the remaining health to
// target ~180 s at ~40 effective damage/s across the three targets.
const attackPower=.85
export const summitWanda:MonsterData={...wanda,power:wanda.power*attackPower}
export const summitShikouki:MonsterData={...shikouki, hp:2300,power:shikouki.power*attackPower}
export const summitKabamagia:MonsterData={...kabamagia, hp:1600, power:kabamagia.power*attackPower, fieldId:wanda.fieldId}
export const summitTrio:MonsterData={
  ...summitWanda, id:'summit-trio', name:'神頂に集う三つの災厄',
}
