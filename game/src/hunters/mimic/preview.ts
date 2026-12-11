import type {PreparePreview} from '../../skins/preview'

export const preparePreview:PreparePreview=async (hunter)=>{
  hunter.equipMimic(true)
  hunter.showSword(false)
}
