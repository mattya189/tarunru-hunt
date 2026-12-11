import type {PreparePreview} from '../../skins/preview'

export const preparePreview:PreparePreview=async (hunter)=>{
  hunter.equipNaganotama(true)
  hunter.showSword(false)
}
