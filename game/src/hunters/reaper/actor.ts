import type { PrepareHunter } from '../registry'

export const prepare:PrepareHunter=async ({ reaper })=>{
  const model=await reaper()
  return battle=>battle.selectHunter(undefined,model)
}
