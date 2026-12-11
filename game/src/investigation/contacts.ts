import groups from './contact-groups.json'

export interface ContactRule { budget:number; hits:number; factor:number }
// Budget is HP out of 130 for the whole typical sequence. Dense, persistent or
// poorly telegraphed patterns get smaller individual hits than isolated finishers.
export const contactRules = {
  residual: {budget:9, hits:4, factor:.28},
  light:   {budget:13, hits:1, factor:.66},
  normal:  {budget:23, hits:1, factor:.73},
  heavy:   {budget:32, hits:1, factor:.80},
  chain:   {budget:30, hits:3, factor:.65},
  barrage: {budget:31, hits:7, factor:.56},
  major:   {budget:49, hits:1, factor:.85},
} satisfies Record<keyof typeof groups,ContactRule>

const byMove=new Map<string,ContactRule>()
for(const group of Object.keys(groups) as (keyof typeof groups)[]) {
  for(const move of groups[group]) byMove.set(move,contactRules[group])
}
// Variants can tune one move without changing a same-named move of another boss.
const bySource: Readonly<Record<string,Readonly<Record<string,ContactRule>>>> = {
  'emperor-mr4-momimomi': {combo: {budget:39,hits:7,factor:.59}},
  'emperor-mr4-enen': {scorch:{budget:10,hits:4,factor:.31}},
}
// These entries identify a single, avoidable impact with its own warning.
export const telegraphedImpact: Readonly<Record<string, Readonly<Record<string, readonly [lv1:number, lv1000:number]>>>> = {
  ganmel: {'跳躍プレス':[33,52]},
  kabamagia: {'泥魔大崩壊':[42,70]},
  'wanda-butterfly-king': {'collapse-final':[48,82], 'judgment-final':[52,91]},
  shikouki: {'ultimate-landing':[50,87]},
  'emperor-mr4-momimomi': {hide:[45,77], autumn:[52,91]},
}

export function contactRule(move:string,sourceId:string):ContactRule {
  return bySource[sourceId]?.[move] ?? byMove.get(move) ?? contactRules.normal
}
