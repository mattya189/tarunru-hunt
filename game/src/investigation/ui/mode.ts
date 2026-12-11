import {extensionRegistries} from '../extensions/registry'
import { openQuestBoard } from '../quest-generation/board'
import { investigationMonster } from '../quest-generation/catalog'
import { QuestTimer } from '../quest-generation/timer'
import { getInvestigationProfile } from '../progression/storage'
import type { Outcome } from '../progression/rules'
import type { HunterId } from '../../rankings'
import { boardScreen } from './board'
import { resultScreen } from './result'
import { investigationHud } from './hud'
import './style.css'
import { previousWeatherRegistry, weatherRegistry } from '../weather/stage5'
import { terrainRegistry } from '../terrain/stage5'

import {woodRegistry,spaceRegistry} from '../space/stage5'

export async function investigationMode(volume:()=>number) {
  const [{playableRegistry}]=await Promise.all([import('../quest-generation/live'),import('../specific/adapter')])
  const personal=playableRegistry.questRegistry()
  const verified=personal.definitions.filter(a=>personal.implemented.has(a.id+'@'+a.revision))
  const versions=extensionRegistries({...woodRegistry,version:woodRegistry.version+'-personal-1',
    definitions:[...woodRegistry.definitions,...verified.map(a=>({...a,exclusiveWithKinds:['common','fieldCommon','fieldSpecific'] as const}))],
    implemented:new Set([...woodRegistry.implemented,...personal.implemented])})
  const session=await openQuestBoard(versions.current,[...versions.previous,woodRegistry,spaceRegistry,terrainRegistry,weatherRegistry,previousWeatherRegistry])
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
  const [board,profile]=await Promise.all([session.view(),getInvestigationProfile()])
  const hud=investigationHud(volume)
  const seenKey='megane-investigation-ui-last-seen'
  let index=-1, saving=false
  let run:{id:string;timer:QuestTimer}|undefined, resume:(()=>void)|undefined
  window.addEventListener('pagehide',()=>{
    if(run && !saving) void session.finish(run.id,'abandoned',0).catch(()=>{})
    hud.stop();session.close()
  },{once:true})
  const selected=()=>board.slots[index]?.quest
  return {
    selected, monsters:()=>selected().battleIds.map(investigationMonster),
    get active(){return !!run},
    normalElapsedSeconds:()=>run?.timer.normalElapsedSeconds(),
    elapsedSeconds:()=>run?(selected().limitSeconds-run.timer.update().remainingMs/1000):undefined,
    render(panel:HTMLElement,choose:()=>void) {
      const list=()=>boardScreen(panel,board,profile,i=>{index=i;choose()})
      if(board.report && board.last && localStorage.getItem(seenKey)!==board.last.runId) {
        const receipt=board.last
        resultScreen(panel,receipt,board.report,()=>{localStorage.setItem(seenKey,receipt.runId);list()})
      } else list()
    },
    async begin(hunter:HunterId) {
      const slot=board.slots[index]
      const id=await session.begin(index,slot.quest.id,slot.used,hunter)
      run={id,timer:new QuestTimer(slot.quest.limitSeconds)}
      hud.start(slot.quest)
      hud.update(run.timer.start().remainingMs)
    },
    pause(paused:boolean) {
      if(!run)return
      if(paused && !resume) resume=run.timer.pause()
      if(!paused && resume){resume();resume=undefined}
    },
    timedOut() {
      if(!run)return false
      const snap=run.timer.update()
      hud.update(snap.remainingMs)
      return snap.status==='failed'
    },
    async finish(outcome:Outcome) {
      if(!run||saving)return
      saving=true
      try {
        const snap=outcome==='clear'?run.timer.clear():run.timer.update()
        await session.finish(run.id,snap.status==='failed'?'timeout':outcome,Math.floor(selected().limitSeconds*1000-snap.remainingMs))
        hud.stop();run=undefined
        location.reload()
      } finally {saving=false}
    },
  }
}
