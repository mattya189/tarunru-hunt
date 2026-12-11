import type {PreparePreview} from '../../skins/preview'
import {ReaperModel} from '../../reaper/model'

export const preparePreview:PreparePreview=async (hunter)=>{
  hunter.equipReaper(await ReaperModel.load())
}
