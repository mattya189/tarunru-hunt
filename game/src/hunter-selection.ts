import { rankOneCompletion, rankTwoKeyCompletion, type GuildProgress } from './guild'
import { hunterSkins, skinUnlocked } from './hunter-skins'
import type { HunterId } from './rankings'

const hunters = {
  greatsword: {
    name:'大剣', difficulty:'初心者向け',
    trait:'大きな隙に溜め斬りを叩き込む近接型。',
    controls:'近くで「斬撃」。敵が止まったら「溜め斬り」を長押しして離す。「踏み込み」で間合いを詰める。',
  },
  flare: {
    name:'フレア', difficulty:'中級者向け',
    trait:'魔弾でエネルギーを貯め、フレアで一気に放つ魔法使い。',
    controls:'「魔弾」を長押しして連射。エネルギーが貯まったら「フレア」。「残火」で爆発を残して跳ぶ。',
  },
  reaper: {
    name:'死神', difficulty:'上級者向け',
    trait:'自分のHPを削って火力を上げ、大鎌でHPを吸収する。低HPほど高火力。',
    controls:'「大鎌」を長押しして吸血。「血装」で強化し、魂が満タンなら長押しで「死線断ち」。',
  },
  prankster: {
    name:'スケベなガキ', difficulty:'中〜上級者向け',
    trait:'足が速いが打たれ弱い。ジャスト回避や背後取りからの爆竹が得意。',
    controls:'敵に爆竹を貼り、移動しながら「デカ玉撃ち」を溜める。最大溜めで撃つと大爆発。',
  },
  mimic: {
    name:'ミミック', difficulty:'上級者向け',
    trait:'ジャストガードでポイントを貯め、緑・青・紫のメガネ様を召喚する。',
    controls:'「噛みつき」で攻撃。ガードを押して1秒以内に攻撃を防ぎ、貯めたポイントを「メガネ様」で使う。',
  },
} satisfies Record<HunterId,{name:string;difficulty:string;trait:string;controls:string}>

const hunterIds=Object.keys(hunters) as HunterId[]
export const isHunterId=(value:string):value is HunterId=>Object.hasOwn(hunters,value)

export function hunterUnlockHint(id:HunterId, progress:GuildProgress) {
  if(id==='prankster') {
    const result=rankOneCompletion(progress)
    if(!result.complete) return `MR1を全クリアで解放（${result.cleared}/${result.total}）`
  }
  if(id==='mimic') {
    const result=rankTwoKeyCompletion(progress)
    if(!result.complete) return `MR2のキークエストを${result.total}件クリアで解放（${result.cleared}/${result.total}）`
  }
}

type Selection = {
  hunter:HunterId
  progress:GuildProgress
  questName:string
  equippedSkin?:string
  changingSkin?:boolean
  skinMessage?:string
}

export function hunterSelection({hunter,progress,questName,equippedSkin,changingSkin,skinMessage}:Selection) {
  const profile=hunters[hunter]
  const lock=hunterUnlockHint(hunter,progress)
  const skins=hunterSkins.filter(skin=>skin.hunterId===hunter)
  const base=import.meta.env.BASE_URL+'hunters/'
  const currentSkin=equippedSkin??'default'
  const skinOption=(id:string,name:string,available:boolean,questId?:string|null)=>{
    const equipped=id===currentSkin
    const label=equipped?'装備中':available?'':questId==='cactus-revenge'?'「サボテンの逆襲」クリアで解放':'未解放'
    return `<button class="secondary hunter-skin" data-skin="${id}" aria-pressed="${equipped}" aria-disabled="${!available || !!changingSkin}">
      <span>${name}</span>${label?`<small>${label}</small>`:''}</button>`
  }
  return `
    <header class="hunter-header">
      <h2 tabindex="-1">キャラクター選択</h2>
      <p>${questName}</p>
    </header>
    <div class="hunter-board">
      <div class="hunter-roster" role="group" aria-label="キャラクター一覧">
        ${hunterIds.map(id=>{
          const locked=!!hunterUnlockHint(id,progress)
          const skin=hunterSkins.find(item=>item.hunterId===id && item.id===equippedSkin)
          return `<button class="hunter-card" data-hunter="${id}" aria-pressed="${id===hunter}" data-locked="${locked}">
            <img src="${base+(skin?.id??id)}.webp" alt="" width="384" height="384" loading="lazy" decoding="async">
            ${locked?'<small>未解放</small>':''}
            <span>${hunters[id].name}</span></button>`
        }).join('')}
      </div>
      <section class="hunter-detail" aria-label="キャラクター詳細" tabindex="0">
        <div class="hunter-profile" aria-live="polite">
          <div class="hunter-profile-heading"><h3>${profile.name}</h3><span>操作難易度　${profile.difficulty}</span></div>
          <p>${profile.trait}</p>
          <h4>基本操作</h4>
          <p>${profile.controls}</p>
          ${lock?`<p class="hunter-lock">${lock}</p>`:''}
        </div>
        <fieldset class="hunter-skins">
          <legend>スキン</legend>
          ${skins.length?`<div class="hunter-skin-options">
            ${skinOption('default','標準',true)}
            ${skins.map(skin=>skinOption(skin.id,skin.name,skinUnlocked(skin),skin.unlock.questId)).join('')}
          </div>
          ${changingSkin || skinMessage?`<p class="hunter-skin-status" role="status">${changingSkin?'読み込み中…':skinMessage}</p>`:''}`:'<p>標準のみ</p>'}
        </fieldset>
      </section>
    </div>
    <footer class="hunter-footer">
      <button class="secondary" data-cmd="hunter-back" aria-disabled="${!!changingSkin}">戻る</button>
      <button class="primary" data-cmd="deploy" aria-disabled="${!!lock || !!changingSkin}">このキャラで出撃<span aria-hidden="true">→</span></button>
    </footer>`
}
