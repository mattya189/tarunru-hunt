import type { PrepareHunter } from '../registry'
import { loadMeganesama } from '../../mimic/meganesama'

export const prepare:PrepareHunter=async ()=>{
  const minions=await loadMeganesama()
  return battle=>battle.selectHunter(undefined,undefined,false,minions)
}
