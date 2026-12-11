import type {PrepareHunter} from '../registry'
import {greatsword} from '../../config'
import {AbilityTimeline} from '../../content/abilities'

export const prepare:PrepareHunter=async ({moves})=>(battle)=>{
  battle.selectHunter()
  const timeline=new AbilityTimeline(),pulse=moves!.get('sample/pulse')!
  battle.installHunterBehavior({
    weapon:greatsword,
    step(actor,_dt,input){
      if(actor.playerState==='free'&&input.take('mark'))timeline.start(actor,pulse)
      return timeline.step()
    },
    reset:()=>timeline.reset(),
    dispose:()=>timeline.reset(),
  })
}
