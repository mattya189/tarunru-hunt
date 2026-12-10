import type { PrepareHunter } from '../registry'

export const prepare:PrepareHunter=async ({ hunter })=>{
  await hunter.prepareSniper()
  return battle=>battle.selectHunter(undefined,undefined,false,undefined,true)
}
