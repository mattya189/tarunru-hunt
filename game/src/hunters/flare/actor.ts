import type { PrepareHunter } from '../registry'

export const prepare:PrepareHunter=async ({ flare })=>{
  const model=await flare()
  return battle=>battle.selectHunter(model)
}
