import type {PrepareHunter} from '../registry'
import {greatsword} from '../../config'

export const prepare:PrepareHunter=async ()=>(battle)=>{
  battle.selectHunter()
  battle.installHunterBehavior({weapon:greatsword})
}
