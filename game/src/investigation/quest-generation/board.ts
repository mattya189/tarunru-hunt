import { get, profileInTransaction, settleInTransaction, transact, type Receipt } from '../progression/storage'
import type { Outcome, InvestigationQuest } from '../progression/rules'
import { createGenerator, type Quest } from './generator'
import { previousQuests } from './archive'
import type { Registry } from './anomalies'

import { candidates } from '../specific/encounter'
import { liveGenerator,previousLiveGenerator } from './live'

const boardKey = 'quest-board-v2'
const legacyGenerator = createGenerator()
export interface Slot { quest: Quest; used: number; ticket: string }
interface Active { slot: number; id: string; runId: string; hunterId: string }
export interface Report { quest: Quest; elapsedMs: number; attemptsLeft: number; slot: number }
export interface Board { report?: Report; version: 2; slots: Slot[]; active: Active | null; last: Receipt | null }
const newSlot = (quest: Quest): Slot => ({quest, used:0, ticket:crypto.randomUUID()})
const fresh = (level: string, generator: typeof legacyGenerator) => newSlot(generator.generate({level,reachedLevel:level}))
export const remaining = (slot: Slot) => slot.quest.maxAttempts - slot.used

export function rewardQuest(q: Quest): InvestigationQuest {
  const points = (kind: string, cost=false) => Math.min(10,q.anomalies.filter(a=>a.kind===kind)
    .reduce((n,a)=>n+(cost?a.cost:a.danger*a.strength),0))
  const personal=q.anomalies.filter(a=>a.kind==='monster').map(p=>candidates.find(a=>a.id===p.id && a.revision===p.revision))
  const factor=personal.length && personal.every(a=>!!a) ? personal.reduce((n,a)=>n*a!.xpMultiplier,1) : undefined
  return {specificXpFactor:factor, level:q.level, targets:q.targetIds.map((monsterId,i)=>({monsterId,stars:q.xpInputs.stars[i] as 1|2|3|4})),
    commonDanger:points('common'),commonCost:points('common',true),monsterAnomaly:points('monster'),
    fieldAnomaly:Math.min(10,points('fieldCommon')+points('fieldSpecific')),
    timePressure:q.condition==='extreme'||q.condition==='tense'?2:q.condition==='rapid'?1:0,timeLimitMs:q.limitSeconds*1000 }
}

async function load(tx: IDBTransaction, generator: typeof legacyGenerator,prior:ReadonlyMap<string,typeof legacyGenerator>): Promise<Board> {
  const stored = await get(tx.objectStore('profile'),boardKey) as Board | undefined
  const {level} = await profileInTransaction(tx)
  if (!stored) {
    const slots = previousQuests(localStorage,legacyGenerator,level).map(newSlot)
    while (slots.length<3) slots.push(fresh(level,generator))
    return {version:2, slots, active:null, last:null}
  }
  if (stored.version!==2 || !Array.isArray(stored.slots) || !stored.slots.length) throw Error('調査枠を復元できない')
  for (const slot of stored.slots) {
    const q = slot.quest
    const snapshotGenerator=prior.get(q.versions.catalog)??generator
    if (JSON.stringify(snapshotGenerator.generate({level:q.level,reachedLevel:level,seed:q.seed}))!==JSON.stringify(q)
        || !Number.isInteger(slot.used) || slot.used<0 || remaining(slot)<0 || !slot.ticket) throw Error('調査枠の記録が一致しない')
  }
  return stored
}

type Update<T> = (board: Board, tx: IDBTransaction) => Promise<T>
function change<T>(generator:typeof legacyGenerator,prior:ReadonlyMap<string,typeof legacyGenerator>,fn: Update<T>) {
  return transact(['profile','runs'],async tx=>{
    const board = await load(tx,generator,prior)
    const result = await fn(board,tx)
    tx.objectStore('profile').put(board,boardKey)
    return result
  })
}
async function complete(board: Board, tx: IDBTransaction, runId: string, outcome: Outcome, elapsedMs: number,generator:typeof legacyGenerator) {
  const active = board.active
  if (!active || active.runId!==runId) {
    const prior = await get(tx.objectStore('runs'),runId) as Receipt | undefined
    if (prior) return prior
    throw Error('この挑戦は開始されていない')
  }
  const slot = board.slots[active.slot]
  if (slot.quest.id!==active.id || active.runId!=='board.'+slot.ticket+'.'+slot.used) throw Error('挑戦記録が一致しない')
  const receipt = await settleInTransaction(tx,{runId,hunterId:active.hunterId,quest:rewardQuest(slot.quest),outcome,elapsedMs})
  if (receipt.outcome==='clear' || remaining(slot)===0) board.slots[active.slot] = fresh(receipt.levelAfter,generator)
  board.report = { quest:slot.quest, elapsedMs, attemptsLeft:remaining(slot), slot:active.slot }
  board.active = null
  board.last = receipt
  return receipt
}

/** Hold the exclusive origin lock for the lifetime of this investigation page.
 * A different open tab cannot classify a live fight as abandoned. Browser teardown
 * releases the lock even if pagehide never fires. The next owner settles the journal. */
export function openQuestBoard(registry?:Registry,previous:readonly Registry[]=[]) {
  const generator=registry?createGenerator({registry}):legacyGenerator
  const prior=new Map([[previousLiveGenerator.versions.catalog,previousLiveGenerator],[liveGenerator.versions.catalog,liveGenerator],[legacyGenerator.versions.catalog,legacyGenerator],...previous.map(r=>[r.version,createGenerator({registry:r})] as const)])
  const update=<T>(fn:Update<T>)=>change(generator,prior,fn)
  let closed = false
  let release!: () => void
  const untilClosed = new Promise<void>(resolve=>{release=resolve})
  function check() { if (closed) throw Error('調査画面を開き直してほしい') }
  const session = {
    view() { check(); return update(async board=>board) },
    begin(index: number, questId: string, expectedUsed: number, hunterId: string) {
      check()
      return update(async (board,tx)=>{
        const slot = board.slots[index]
        if (board.active || !slot || slot.quest.id!==questId || slot.used!==expectedUsed || remaining(slot)<1) throw Error('この依頼には出発できない')
        const runId = 'board.'+slot.ticket+'.'+(++slot.used)
        if (await get(tx.objectStore('runs'),runId)) throw Error('消費済みの挑戦')
        board.active = {slot:index,id:questId,runId,hunterId}
        return runId
      })
    },
    finish(runId: string, outcome: Outcome, elapsedMs: number) {
      check()
      return update((board,tx)=>complete(board,tx,runId,outcome,elapsedMs,generator))
    },
    close() { closed=true; release() },
  }
  return new Promise<typeof session>((resolve,reject)=>{
    navigator.locks.request('megane-hunt-investigation-board',{ifAvailable:true},async lock=>{
      if (!lock) throw Error('別のタブで調査中。そちらを閉じてから再読み込みしてほしい')
      await update(async (board,tx)=>{
        if (board.active) await complete(board,tx,board.active.runId,'abandoned',0,generator)
      })
      resolve(session)
      await untilClosed
    }).catch(reject)
  })
}
