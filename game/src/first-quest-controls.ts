import mobile from './first-quest-controls-mobile.svg?url'
import pc from './first-quest-controls-pc.svg?url'

const seenKey='megane-hunt:first-quest-controls:v1'
let enteredQuest=false

export function hasEnteredFirstQuest() {
  if (enteredQuest) return true
  try { return localStorage.getItem(seenKey)==='1' } catch { return false }
}

export function rememberFirstQuest() {
  enteredQuest=true
  try { localStorage.setItem(seenKey,'1') } catch { /* Remember for this session. */ }
}

const details={
  mobile:'スマホの基本操作。左下のスティックを倒して移動、空いている場所を左右にドラッグして視点を回す。右上の敵アイコンで敵を追う。同じアイコンで解除。右上の一時停止で操作を見直せる。斬撃などを押して通常攻撃。移動方向を入れて回避、無入力なら後ろ。ガードを長押ししてダメージを減らし、被弾直前ならジャストガード。回復薬を押すと体力が回復し、5回まで。服用中の被弾で中断する。',
  pc:'PCの基本操作。WASDまたは矢印キーで移動。空いている場所をマウスで左右にドラッグして視点を回す。Qで敵を追う。もう一度Qで解除。EscまたはPで一時停止。Jで通常攻撃。移動方向を入れてSpaceで回避、無入力なら後ろ。L長押しでガードしてダメージを減らし、被弾直前ならジャストガード。Hで体力が回復し、5回まで。服用中の被弾で中断する。',
}

export function mountFirstQuestControls(panel:HTMLElement, touch:boolean, beforeDeparture:boolean) {
  panel.innerHTML=`
    <header class="first-controls-header">
      <h2 id="first-controls-title" tabindex="-1">基本操作</h2>
      <span class="first-controls-note">${beforeDeparture?'初めての出発前に':'戦闘の基本をおさらい'}</span>
      <div class="first-controls-devices" role="group" aria-label="操作する端末">
        <button type="button" class="secondary" data-device="mobile" aria-controls="first-controls-mobile">スマホ</button>
        <button type="button" class="secondary" data-device="pc" aria-controls="first-controls-pc">PC</button>
      </div>
    </header>
    <div class="first-controls-figure">
      <img id="first-controls-mobile" src="${mobile}" alt="${details.mobile}" width="1200" height="420">
      <img id="first-controls-pc" src="${pc}" alt="${details.pc}" width="1200" height="420">
    </div>
    <footer class="first-controls-footer">
      <button type="button" class="secondary" data-cmd="basic-controls-back">${beforeDeparture?'キャラ選択に戻る':'戻る'}</button>
      ${beforeDeparture?'<button type="button" class="primary" data-cmd="basic-controls-deploy">出発する<span aria-hidden="true">→</span></button>':''}
    </footer>`
  const buttons=panel.querySelectorAll<HTMLButtonElement>('[data-device]')
  const setDevice=(device:string)=>{
    for(const button of buttons) {
      const selected=button.dataset.device===device
      button.setAttribute('aria-pressed',String(selected))
      panel.querySelector<HTMLElement>('#'+button.getAttribute('aria-controls'))!.hidden=!selected
    }
  }
  for(const button of buttons) button.onclick=()=>setDevice(button.dataset.device!)
  setDevice(touch?'mobile':'pc')
  panel.querySelector<HTMLElement>('h2')!.focus({preventScroll:true})
}
