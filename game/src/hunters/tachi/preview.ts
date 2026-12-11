import type {PreparePreview} from '../../skins/preview'

export const preparePreview:PreparePreview=async (hunter)=>{
  await hunter.prepareTachi()
  hunter.tachiModel!.root.visible=true
  hunter.showSword(false)
}
