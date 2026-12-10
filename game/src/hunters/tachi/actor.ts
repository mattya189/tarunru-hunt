import type { PrepareHunter } from '../registry'

export const prepare:PrepareHunter=async ({ hunter })=>{
  await hunter.prepareTachi()
  return battle=>battle.selectHunter(undefined,undefined,false,undefined,false,false,true)
}
