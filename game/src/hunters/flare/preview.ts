import type {PreparePreview} from '../../skins/preview'
import {FlareModel} from '../../flare/model'

export const preparePreview:PreparePreview=async (hunter,spec)=>{
  const model=await FlareModel.load(false)
  hunter.showSword(false)
  model.setDarkSkin(spec.legacy==='dark-flare')
  hunter.root.add(model.root)
  return ()=>model.disposePalette()
}
