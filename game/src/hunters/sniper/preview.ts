import type {PreparePreview} from '../../skins/preview'

export const preparePreview:PreparePreview=async (hunter)=>{
  await hunter.prepareSniper()
  hunter.equipSniper(true)
}
