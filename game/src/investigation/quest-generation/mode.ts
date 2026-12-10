import { openQuestBoard, remaining, type Board } from './board'
import { investigationMonster } from './catalog'
import { fieldFor } from '../../fields'
import type { HunterId } from '../../rankings'
import type { Outcome } from '../progression/rules'
import { QuestTimer } from './timer'

export async function investigationMode() {
  const session = await openQuestBoard()
  window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()})
  const board: Board = await session.view()
  let index = -1
  let run: {id:string; timer:QuestTimer} | undefined
  let resume: (()=>void) | undefined
  let saving = false
  window.addEventListener('pagehide',()=>{
    // Best effort on navigation. If the document dies mid-write, openQuestBoard
    // recovers exactly the same run from the committed start journal.
    if (run && !saving) void session.finish(run.id,'abandoned',0).catch(()=>{})
    session.close()
  },{once:true})
  const selected = () => board.slots[index]?.quest
  return {
    selected,
    monsters: () => selected().battleIds.map(investigationMonster),
    get active() { return !!run },
    render(panel: HTMLElement, choose: ()=>void) {
      panel.replaceChildren()
      const title = document.createElement('h2')
      title.textContent = '怪物異変調査'
      panel.append(title)
      if (board.last) {
        const note = document.createElement('p')
        const r = board.last
        const labels = {clear:'討伐成功',death:'力尽きた',timeout:'時間切れ',retire:'リタイア',abandoned:'途中離脱'}
        note.textContent = labels[r.outcome]+' · '+r.gainedXp+' XP · 調査Lv.'+r.levelAfter
        note.setAttribute('role','status')
        panel.append(note)
      }
      const list = document.createElement('div')
      list.className = 'difficulty-list'
      board.slots.forEach((slot,i)=>{
        const q = slot.quest
        const button = document.createElement('button')
        button.className = 'secondary difficulty-button'
        const name = document.createElement('strong')
        name.textContent = 'Lv.'+q.level+' '+q.battleIds.map(id=>investigationMonster(id).name).join('・')
        const info = document.createElement('span')
        info.textContent = fieldFor(q.fieldId).name+' · '+q.limitSeconds+'秒 · 残り挑戦回数 '+remaining(slot)+' / '+q.maxAttempts+'回'
        button.append(name,info)
        button.onclick = ()=>{index=i; choose()}
        list.append(button)
      })
      const back = document.createElement('button')
      back.className = 'secondary'
      back.textContent = 'タイトルへ'
      back.onclick = ()=>{const url=new URL(location.href);url.searchParams.delete('investigation');location.assign(url)}
      panel.append(list,back)
    },
    async begin(hunter: HunterId) {
      const slot = board.slots[index]
      const id = await session.begin(index,slot.quest.id,slot.used,hunter)
      run = {id,timer:new QuestTimer(slot.quest.limitSeconds)}
      run.timer.start()
    },
    pause(paused: boolean) {
      if (!run) return
      if (paused && !resume) resume=run.timer.pause()
      if (!paused && resume) {resume();resume=undefined}
    },
    timedOut() { return run?.timer.update().status==='failed' },
    async finish(outcome: Outcome) {
      if (!run || saving) return
      saving=true
      try {
        const snap = outcome==='clear' ? run.timer.clear() : run.timer.update()
        const elapsed = selected().limitSeconds*1000 - snap.remainingMs
        await session.finish(run.id,snap.status==='failed'?'timeout':outcome,Math.floor(elapsed))
        run=undefined
        // A fresh combat scene also disposes all raid actors and their effects.
        location.reload()
      } finally { saving=false }
    },
  }
}
