import skins from './hunter-skins.json'

export const hunterSkins:readonly HunterSkin[] = skins
export type HunterSkin = {
  id:string
  name:string
  hunterId:string
  model:string
  compactModel?:string
  unlock:{type:string;questId:string|null}
}

const clearKey='megane-hunt-event-clears'
const skinKey='megane-hunt-hunter-skin'

function readClears():string[] {
  try {
    const ids:unknown=JSON.parse(localStorage.getItem(clearKey)??'[]')
    return Array.isArray(ids)?ids.filter((id):id is string=>typeof id==='string'):[]
  } catch { return [] }
}

const clears=new Set(readClears())
export const darkFlareWon=()=>clears.has('earth-dark-flare')
export const skinReward=(questId:string)=>hunterSkins.find(skin=>skin.unlock.questId===questId)
export const skinUnlocked=(skin:HunterSkin)=>!!skin.unlock.questId && clears.has(skin.unlock.questId)

export function clearEvent(questId:string) {
  if(clears.has(questId)) return false
  clears.add(questId)
  const reward=skinReward(questId)
  if(reward)void import('./skins/inventory').then(({grantSkin})=>grantSkin('hunter/'+reward.hunterId,reward.id)).catch(error=>console.warn('Skin acquisition date',error))
  try { localStorage.setItem(clearKey,JSON.stringify([...clears])) } catch { /* Keep the current session playable. */ }
  return true
}

export function savedSkin(hunterId='greatsword') {
  try {
    const id=localStorage.getItem(hunterId==='greatsword'?skinKey:`${skinKey}:${hunterId}`)
    return hunterSkins.find(skin=>skin.id===id && skin.hunterId===hunterId && skinUnlocked(skin))
  } catch { return undefined }
}

export function saveSkin(skin?:HunterSkin,hunterId=skin?.hunterId??'greatsword') {
  const key=hunterId==='greatsword'?skinKey:`${skinKey}:${hunterId}`
  try {
    if(skin) localStorage.setItem(key,skin.id)
    else localStorage.removeItem(key)
  } catch { /* Keep the current session playable. */ }
}

export const eventCleared=(id:string)=>clears.has(id)
export const equippedId=(hunter:string)=>{
  try {return localStorage.getItem(hunter==='greatsword'?skinKey:skinKey+':'+hunter)??undefined}
  catch {return undefined}
}
export function equipId(hunter:string,id?:string){
  const key=hunter==='greatsword'?skinKey:skinKey+':'+hunter
  if(id)localStorage.setItem(key,id)
  else localStorage.removeItem(key)
}

export const clearedEvents=()=>[...clears]
