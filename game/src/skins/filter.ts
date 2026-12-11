import type { SkinCard } from './catalog'
export interface SkinFlags{owned?:boolean;favorite?:boolean;acquired?:number}
export type SkinFilter={name?:string;rarity?:string;ownership?:string;limited?:boolean;favorite?:boolean;sort?:string}
export function filterSkins(cards:readonly SkinCard[],filter:SkinFilter,flags:(c:SkinCard)=>SkinFlags){
  const name=(filter.name??'').normalize('NFKC').toLocaleLowerCase('ja')
  const rows=cards.filter(c=>{
    if(name&&!c.name.normalize('NFKC').toLocaleLowerCase('ja').includes(name))return false
    if(filter.rarity&&c.rarity!==filter.rarity||filter.limited&&!c.limited)return false
    if(!filter.favorite&&!filter.ownership)return true
    const state=flags(c)
    return (!filter.favorite||state.favorite)&&(!filter.ownership||!!state.owned===(filter.ownership==='owned'))
  })
  if(filter.sort==='acquired')rows.sort((a,b)=>(flags(b).acquired??0)-(flags(a).acquired??0))
  if(filter.sort==='release')rows.sort((a,b)=>(b.releaseDate??'').localeCompare(a.releaseDate??''))
  return rows
}
