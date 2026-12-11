import type {PreparePreview} from '../../skins/preview'
import {hunterSkins} from '../../hunter-skins'

export const preparePreview:PreparePreview=async (hunter,spec)=>{
  if(spec.legacy==='moss_knight')await hunter.equipSkin(hunterSkins.find(s=>s.id===spec.legacy))
}
