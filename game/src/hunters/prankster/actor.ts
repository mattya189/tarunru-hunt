import type { PrepareHunter } from '../registry'

export const prepare:PrepareHunter=async ()=>{
  return battle=>battle.selectHunter(undefined,undefined,true)
}
