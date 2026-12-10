import { evaluateReward, requiredXp, totalAtLevel } from '../progression/rules'
import type { Receipt } from '../progression/storage'
import { rewardQuest, type Report } from '../quest-generation/board'
import { baseXp,title,xpBar } from './board'
import { button,clock,dialog,el } from './presentation'
const reasons={clear:'討伐成功',retire:'リタイア',death:'力尽きた',timeout:'時間切れ',abandoned:'途中離脱'}
const factors={stars:'基本難易度',targets:'討伐対象数',commonDanger:'共通異変の危険度',commonCost:'共通異変のコスト',monsterAnomaly:'専用異変',fieldAnomaly:'フィールド異変',timePressure:'時間条件',grade:'クリア評価',levelGap:'調査レベル差'}
export function resultScreen(panel:HTMLElement,r:Receipt,report:Report,back:()=>void) {
  const win=r.outcome==='clear'
  const {quest:q,elapsedMs,attemptsLeft}=report
  const replaced=win||attemptsLeft===0
  const header=el('header','iv-header')
  const label=el('div')
  label.append(el('small','iv-kicker',title(q)),el('h1','',win?'討伐成功':'調査失敗'))
  header.append(label,el('strong','iv-rank',win?String(r.grade):'終了'))
  const box=el('section','iv-result')
  if(win) {
    box.append(el('strong','iv-xp','+'+r.gainedXp+' XP'),el('p','','討伐時間 '+clock(elapsedMs/1000)+'　／　残り '+clock(Math.ceil((q.limitSeconds*1000-elapsedMs)/1000))))
    const previous=totalAtLevel(r.levelAfter)+BigInt(r.xpAfter)-BigInt(r.gainedXp)-totalAtLevel(r.levelBefore)
    const bar=xpBar(String(previous),r.levelBefore)
    const level=el('strong','','調査 Lv.'+r.levelBefore)
    const start=performance.now(), advanced=r.levelBefore!==r.levelAfter
    function animate(now:number) {
      if(!bar.isConnected)return
      const t=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,(now-start)/1100)
      const next=advanced && t>=0.65
      bar.max=requiredXp(next?r.levelAfter:r.levelBefore)
      bar.value=next?Number(r.xpAfter)*(t-.65)/.35:Number(previous)+(advanced?bar.max-Number(previous):r.gainedXp)*(advanced?t/.65:t)
      level.textContent=next?'レベルアップ　Lv.'+r.levelBefore+' → '+r.levelAfter:'調査 Lv.'+r.levelBefore
      if(t<1)requestAnimationFrame(animate)
      else {bar.value=Number(r.xpAfter);level.textContent+='　 ·　'+r.xpAfter+' / '+bar.max+' XP'}
    }
    box.append(level,bar)
    requestAnimationFrame(animate)
  } else box.append(el('strong','iv-xp',reasons[r.outcome]),el('p','','残り挑戦回数　'+attemptsLeft+'回　／　獲得経験値　0 XP'))
  box.append(el('p','iv-notice',replaced?'依頼は消滅。第'+(report.slot+1)+'枠に新規クエストが出現':'依頼を保持。同じ条件で再挑戦できる'))
  const nav=el('footer','iv-nav')
  if(win)nav.append(button('経験値倍率の内訳',()=>{
    const d=dialog('経験値倍率の内訳'),grid=el('div','iv-facts')
    const reward=evaluateReward(rewardQuest(q),r.levelBefore,r.outcome,elapsedMs)
    for(const [key,f] of Object.entries(reward.factors))grid.append(el('div','',factors[key as keyof typeof factors]+'　×'+Number(f.toPrecision(5))))
    d.append(el('p','','基本 '+baseXp(q)+' XP　→　獲得 '+r.gainedXp+' XP'),grid);d.showModal()
  }))
  nav.append(button('調査クエスト一覧へ',back,'iv-primary'))
  panel.replaceChildren(header,box,nav)
}
