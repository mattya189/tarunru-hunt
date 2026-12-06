import { guildStories, rankOneCompletion, rankTwoKeyCompletion, storyEmergencyAppeared, type StoryProgress } from './guild'
import { hunterSkins, skinUnlocked } from './hunter-skins'
import type { HunterId } from './rankings'
import { sniper } from './sniper/combat'

const hunters = {
  tachi: {
    name:'太刀',difficulty:'上級者向け',trait:'紅薔薇の剣姫。妖刀「紅月」で相手の一撃を読み、剣気を積む高速近接型。',
    controls:'三連斬りと見切りで剣気を溜め、60で断月斬。回避直後の攻撃で抜刀一閃。見切り失敗には硬直がある。',
  },
  greatsword: {
    name:'大剣', difficulty:'初心者向け',
    trait:'大きな隙に溜め斬りを叩き込む近接型。',
    controls:'近くで「斬撃」。敵が止まったら「溜め斬り」を長押しして離す。「踏み込み」で間合いを詰め、敵の予備動作には「反撃斬り」。斬撃後は光ったボタンで派生。',
  },
  flare: {
    name:'フレア', difficulty:'中級者向け',
    trait:'魔弾でエネルギーを貯め、フレアで一気に放つ魔法使い。',
    controls:'「魔弾」を長押しして連射。連射中は通常技、離した後は光ったボタンで派生を選べる。魔弾を当ててエネルギーを溜め、「フレア」を撃つ。',
  },
  reaper: {
    name:'死神', difficulty:'上級者向け',
    trait:'自分のHPを削って火力を上げ、大鎌でHPを吸収する。低HPほど高火力。',
    controls:'大鎌長押しで吸血。通常斬りや影刈りが命中したら、光った固有技で追撃。魂100で死線断ち。血装の長押しでも発動。',
  },
  prankster: {
    name:'スケベなガキ', difficulty:'中〜上級者向け',
    trait:'足が速いが打たれ弱い。ジャスト回避や背後取りからの爆竹が得意。',
    controls:'敵に爆竹を貼り、移動しながら「デカ玉撃ち」を溜める。最大溜めで撃つと大爆発。',
  },
  sniper: {
    name:'スナイパー', difficulty:'上級者向け',
    trait:`照準の相手を狙う射撃型。最大溜めは必中。適正距離 ${sniper.idealMin}〜${sniper.idealMax}m で最大威力 ${sniper.focusDamage}。`,
    controls:'「速射」で牽制。「見極めショット」は長押しして射撃、次はタップで装填。構え中は移動・ガード・回避不可。3秒で最大。「仕切り直し」は溜め中の威力の半分（上限300）で撃って退避し、溜めを70ポイント消費。残りは徐々に減る。再使用15秒。「弱点解析」で狙った1体の命中率を上げる。速射後に解析を押すと観測弾、回避後は回避観測。',
  },
  naganotama: {
    name:'長野玉', difficulty:'上級者向け',
    trait:'縮む毒の輪を連れて敵を追い、最後に爆発を当てる。',
    controls:'「劇毒フィールド」長押し中は毒の輪が追従。離すとその場に固定。追従中は回避が1回だけ「毒噴きステップ」になり、爆発後は1秒間行動不可。「眼鏡光線」は長押しして離す。',
  },
  mimic: {
    name:'ミミック', difficulty:'上級者向け',
    trait:'ジャストガードでポイントを貯め、緑・青・紫のメガネ様を召喚する。',
    controls:'「噛みつき」で攻撃。ガードを押して1秒以内に攻撃を防ぎ、貯めたポイントを「メガネ様」で使う。',
  },
} satisfies Record<HunterId,{name:string;difficulty:string;trait:string;controls:string}>

const hunterIds=Object.keys(hunters) as HunterId[]
export const isHunterId=(value:string):value is HunterId=>Object.hasOwn(hunters,value)

export function hunterUnlockHint(id:HunterId, progress:StoryProgress) {
  if(import.meta.env.MODE==='combo-trial')return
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
  const profile=hunters[hunter]
  const lock=hunterUnlockHint(hunter,progress)
  const skins=hunterSkins.filter(skin=>skin.hunterId===hunter)
  const base=import.meta.env.BASE_URL+'hunters/'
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
    </header>
    <div class="hunter-board">
      <div class="hunter-roster" role="group" aria-label="キャラクター一覧">
        ${hunterIds.map(id=>{
          const locked=!!hunterUnlockHint(id,progress)
          const skin=hunterSkins.find(item=>item.hunterId===id && item.id===equippedSkin)
          return `<button class="hunter-card" data-hunter="${id}" aria-pressed="${id===hunter}" data-locked="${locked}">
            <img src="${base+(skin?.id??id)}.${id==='naganotama'?'jpg':id==='sniper'?'svg':'webp'}" alt="" width="384" height="384" loading="lazy" decoding="async">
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
      <button type="button" class="secondary" data-cmd="help" aria-disabled="${!!changingSkin}">技・派生ガイド</button>
      <button class="primary" data-cmd="deploy" aria-disabled="${!!lock || !!changingSkin}">このキャラで出撃<span aria-hidden="true">→</span></button>
    </footer>`
}
