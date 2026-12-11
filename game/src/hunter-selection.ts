import { assetBase } from './content/asset-url'
import { guildStories, rankOneCompletion, rankTwoKeyCompletion, storyEmergencyAppeared, type StoryProgress } from './guild'
import { hunterSkins, skinUnlocked } from './hunter-skins'
import type { HunterId } from './rankings'

import { hunterProfiles as hunters, hunterIds } from './hunters/registry'
export const isHunterId=(value:string):value is HunterId=>Object.hasOwn(hunters,value)

export function hunterUnlockHint(id:HunterId, progress:StoryProgress) {
  if(import.meta.env.MODE==='combo-trial')return
  const custom=hunters[id]?.unlock?.(progress)
  if(custom)return custom
  if(id==='sniper' && !storyEmergencyAppeared(guildStories[1],progress.earth)) return '地球侵略編の緊急クエスト出現で解放'
  if(id==='naganotama' && import.meta.env.MODE!=='tama-test' && !storyEmergencyAppeared(guildStories[0],progress.emperor)) return '皇帝支配編の緊急クエスト出現で解放'
  if(id==='prankster' && import.meta.env.MODE!=='prankster-test') {
    const result=rankOneCompletion(progress.emperor)
    if(!result.complete) return `MR1を全クリアで解放（${result.cleared}/${result.total}）`
  }
  if(id==='mimic') {
    const result=rankTwoKeyCompletion(progress.emperor)
    if(!result.complete) return `MR2のキークエストを${result.total}件クリアで解放（${result.cleared}/${result.total}）`
  }
}

type Selection = {
  hunter:HunterId
  progress:StoryProgress
  questName:string
  equippedSkin?:string
  changingSkin?:boolean
  skinMessage?:string
}

export function hunterSelection({hunter,progress,questName,equippedSkin,changingSkin,skinMessage}:Selection) {
  const index=hunterIds.indexOf(hunter),first=Math.floor(index/8)*8
  const profile=hunters[hunter]
  const lock=hunterUnlockHint(hunter,progress)
  const skins=hunterSkins.filter(skin=>skin.hunterId===hunter)
  const base=assetBase+'hunters/'
  const currentSkin=equippedSkin??'default'
  const skinOption=(id:string,name:string,available:boolean,questId?:string|null)=>{
    const equipped=id===currentSkin
    const label=equipped?'装備中':available?'':questId==='cactus-revenge'?'「サボテンの逆襲」クリアで解放':questId==='earth-dark-flare'?'エクストラ討伐で解放':'未解放'
    return `<button class="secondary hunter-skin" data-skin="${id}" aria-pressed="${equipped}" aria-disabled="${!available || !!changingSkin}">
      <span>${name}</span>${label?`<small>${label}</small>`:''}</button>`
  }
  return `
    <header class="hunter-header">
      <h2 tabindex="-1">キャラクター選択</h2>
      <p>${questName}</p>
      ${hunterIds.length>8?`<div><button data-hunter="${hunterIds[first-8]??hunter}" ${first===0?'disabled':''} aria-label="キャラクターの前ページ">‹</button>
      <span>${first/8+1} / ${Math.ceil(hunterIds.length/8)}</span>
      <button data-hunter="${hunterIds[first+8]??hunter}" ${first+8>=hunterIds.length?'disabled':''} aria-label="キャラクターの次ページ">›</button></div>`:''}
      <button class="secondary" data-directory>キャラクター検索</button>
    </header>
    <div class="hunter-board">
      <div class="hunter-roster" role="group" aria-label="キャラクター一覧">
        ${hunterIds.slice(first,first+8).map(id=>{
          const locked=!!hunterUnlockHint(id,progress)
          const skin=hunterSkins.find(item=>item.hunterId===id && item.id===equippedSkin)
          return `<button class="hunter-card" data-hunter="${id}" aria-pressed="${id===hunter}" data-locked="${locked}">
            <img src="${!skin&&hunters[id].thumbnail?assetBase+hunters[id].thumbnail:base+(skin?.id??id)+'.'+(id==='naganotama'?'jpg':id==='sniper'?'svg':'webp')}" alt="" width="384" height="384" loading="lazy" decoding="async">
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
          <button type="button" class="secondary" data-wardrobe>スキン一覧</button>
          ${skins.length?`<div class="hunter-skin-options">
            ${skinOption('default','標準',true)}
            ${skins.map(skin=>skinOption(skin.id,skin.name,skinUnlocked(skin),skin.unlock.questId)).join('')}
          </div>
          ${changingSkin || skinMessage?`<p class="hunter-skin-status" role="status">${changingSkin?'読み込み中…':skinMessage}</p>`:''}`:''}
        </fieldset>
      </section>
    </div>
    <footer class="hunter-footer">
      <button class="secondary" data-cmd="hunter-back" aria-disabled="${!!changingSkin}">戻る</button>
      <button type="button" class="secondary" data-cmd="help" aria-disabled="${!!changingSkin}">技・派生ガイド</button>
      <button class="primary" data-cmd="deploy" aria-disabled="${!!lock || !!changingSkin}">このキャラで出撃<span aria-hidden="true">→</span></button>
    </footer>`
}
