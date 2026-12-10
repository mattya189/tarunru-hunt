import { version, owners } from 'virtual:skin-catalog'
import { fetchAsset } from '../content/asset-url'

export interface SkinCard {
  id:string; owner:string; name:string; description:string; rarity:string; category:string
  thumbnail?:string; unlock:{type:string;questId?:string|null}; releaseDate?:string; order:number; limited:boolean
}
export interface Layer {
  slot:'outfit'|'model'|'weapon'|'material'|'texture'|'effect'|'motion'|'voice'|'sound'|'intro'|'victory'|'palette'
  path?:string;target?:string;color?:string;clip?:string;event?:string
}
export interface Appearance {legacy?:string;layers:Layer[]}
const ownerSet=new Set(owners)
export const prefix='skin-data/'+version+'/'
export async function listSkinPages(owner:string,signal?:AbortSignal):Promise<{count:number;pages:string[];search?:string[]}>{
  if(!ownerSet.has(owner))return {count:0,pages:[]}
  return (await fetchAsset(prefix+owner+'/index.json',signal)).json()
}
export async function readSkinPage(path:string,signal?:AbortSignal):Promise<SkinCard[]>{
  return (await fetchAsset(prefix+path,signal)).json()
}
export async function readAppearance(owner:string,id:string,signal?:AbortSignal):Promise<Appearance>{
  if(!ownerSet.has(owner)||!/^[-\w]+$/.test(id))throw Error('Unknown skin '+id)
  return (await fetchAsset(prefix+owner+'/detail/'+id+'.json',signal)).json()
}
export {filterSkins,type SkinFilter,type SkinFlags} from './filter'
