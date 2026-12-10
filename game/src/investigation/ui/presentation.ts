import type { Applied } from '../quest-generation/anomalies'
import { handlerKey } from '../quest-generation/anomalies'

export const categories = {
  common: ['◇','共通モンスター異変','討伐対象すべてに付与される能力。'],
  monster: ['✦','モンスター専用異変','指定された討伐対象にだけ付与される能力。'],
  field: ['▧','フィールド異変','戦場の環境や地形に作用する異変。'],
} as const
export const category = (a:Applied) => a.kind === 'common' || a.kind === 'monster' ? a.kind : 'field'
export const descriptions = new Map<string,{name:string; description:string; symbol:string}>()
export const describe = (a:Applied) => descriptions.get(handlerKey(a)) ?? {
  name:a.id, description:categories[category(a)][2], symbol:categories[category(a)][0],
}
export const signals = new EventTarget()
export type Signal = {kind:'ability'|'field'; text:string} | {kind:'gauge'|'spaceGauge'; label:string; fraction:number|null}
export function notifyInvestigation(detail:Signal) { signals.dispatchEvent(new CustomEvent('change',{detail})) }
export function el<K extends keyof HTMLElementTagNameMap>(tag:K, cls='', value='') {
  const node=document.createElement(tag)
  if(cls) node.className=cls
  node.textContent=value
  return node
}
export function button(label:string, action:()=>void, cls='iv-btn') {
  const b=el('button',cls,label)
  b.type='button'
  b.onclick=action
  return b
}
export const clock=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
export function dialog(title:string) {
  const d=el('dialog','iv-dialog')
  const head=el('header')
  head.append(el('h2','',title),button('閉じる',()=>d.close()))
  d.append(head)
  document.body.append(d)
  d.addEventListener('close',()=>d.remove(),{once:true})
  return d
}
