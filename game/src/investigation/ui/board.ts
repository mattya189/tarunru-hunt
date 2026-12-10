import { fieldFor } from '../../fields'
import { monsterIcon } from '../../quests'
import { investigationMonster } from '../quest-generation/catalog'
import { remaining, type Board, type Slot } from '../quest-generation/board'
import { requiredXp, rules } from '../progression/rules'
import type { InvestigationProfile } from '../progression/storage'
import type { Quest } from '../quest-generation/generator'
import { button, categories, category, clock, describe, dialog, el } from './presentation'

export const baseXp=(q:Quest)=>rules.baseXp+(q.difficultyLevel-1)*rules.xpPerDifficultyLevel
const names=(q:Quest)=>q.battleIds.map(id=>investigationMonster(id).name)
export const title=(q:Quest)=>fieldFor(q.fieldId).name+'の異変調査'
export function xpBar(xp:string,level:string) {
  const bar=el('progress','iv-progress')
  bar.max=requiredXp(level)
  bar.value=Number(xp)
  bar.setAttribute('aria-label','次のレベルまでの経験値')
  return bar
}
function glossary() {
  const d=dialog('異変能力の説明')
  for(const [symbol,name,description] of Object.values(categories)) {
    d.append(el('h3','',symbol+' '+name),el('p','',description))
  }
  d.showModal()
}
function details(slot:Slot,choose:()=>void) {
  const q=slot.quest
  const d=dialog(title(q))
  const meta=el('div','iv-facts')
  for(const [label,value] of [['討伐対象',names(q).join('・')+'　計'+q.targetCount+'体'+(q.targetCount>1?'（1体ずつ連戦）':'')],['基本難易度',q.xpInputs.stars.map(n=>'★'+n).join(' / ')],['調査レベル','Lv.'+q.level],['制限時間',clock(q.limitSeconds)],['基本獲得経験値',baseXp(q)+' XP'],['残り挑戦回数',remaining(slot)+' / '+q.maxAttempts+'回']]) {
    const cell=el('div');cell.append(el('small','',label),el('strong','',value));meta.append(cell)
  }
  d.append(meta)
  const row=el('div','iv-chips')
  for(const [key,[symbol,label,description]] of Object.entries(categories)) {
    const applied=q.anomalies.filter(a=>category(a)===key)
    const entries=applied.length?applied.map(a=>{const info=describe(a);return [info.symbol,info.name,info.description+'　強度 '+a.strength+(a.targetIndex===null?'':'　対象 '+names(q)[a.targetIndex])] } ): [[symbol,'付与なし',description+' この依頼には付与されていない。']]
    for(const [icon,name,copy] of entries) row.append(button(icon+' '+label+' · '+name,()=>{
      const info=dialog(name==='付与なし'?label:name);info.append(el('p','',copy));info.showModal()
    }))
  }
  d.append(row)
  if(remaining(slot)===1)d.append(el('strong','iv-warning','最終挑戦 · 次の挑戦でこの依頼は消滅'))
  d.append(button('操作キャラクターを選ぶ',()=>{d.close();choose()},'iv-primary'))
  d.showModal()
}
export function boardScreen(panel:HTMLElement,board:Board,profile:InvestigationProfile,choose:(i:number)=>void) {
  const header=el('header','iv-header')
  const label=el('div'); label.append(el('small','iv-kicker','メガネハント ／ 調査本部'),el('h1','','怪物異変調査'))
  const stats=el('div','iv-stats')
  stats.append(el('strong','','調査 Lv.'+profile.level),el('span','',profile.xp+' / '+requiredXp(profile.level)+' XP'),xpBar(profile.xp,profile.level))
  header.append(label,stats)
  const cards=el('section','iv-cards')
  board.slots.slice(0,3).forEach((slot,i)=>{
    const q=slot.quest
    const card=button('',()=>details(slot,()=>choose(i)),'iv-card')
    card.dataset.attempts=remaining(slot)+' / '+q.maxAttempts+'回'
    const art=el('div','iv-art')
    q.battleIds.forEach(id=>{const m=investigationMonster(id);const img=el('img');img.src=monsterIcon(m);img.alt=m.name;art.append(img)})
    art.append(el('span','iv-lv','調査 Lv.'+q.level))
    const body=el('div','iv-copy')
    body.append(el('small','iv-kicker',title(q)),el('strong','iv-name',names(q).join('・')),el('span','iv-meta',q.xpInputs.stars.map(n=>'★'+n).join('/')+'　討伐 '+q.targetCount+'体'+(q.targetCount>1?'（連戦）':'')+'　·　'+clock(q.limitSeconds)))
    const foot=el('div','iv-foot')
    foot.append(el('span',remaining(slot)===1?'iv-warning':'',remaining(slot)===1?'最終挑戦 · 次で消滅':'残り '+remaining(slot)+' / '+q.maxAttempts+'回'),el('span','',baseXp(q)+' XP'))
    card.append(art,body,foot);cards.append(card)
  })
  const nav=el('footer','iv-nav')
  nav.append(button('‹ タイトル',()=>{const url=new URL(location.href);url.searchParams.delete('investigation');location.assign(url)}),el('span','','累計調査成功　'+profile.clears+'回'),button('異変能力の説明',glossary))
  panel.replaceChildren(header,cards,nav)
}
