import { equippedId,hunterSkins,savedSkin } from '../hunter-skins'
import { warmQuestModels } from '../battle-assets'
import { readAppearance,type Appearance } from './catalog'
let requested:{key:string;controller:AbortController;spec:Promise<Appearance>}|undefined
export function clearAppearanceWarm(){
  requested?.controller.abort()
  requested=undefined
  warmQuestModels([],'hunter')
}
export function prepareAppearance(hunter:string,low:boolean){
  const id=equippedId(hunter),key=hunter+'/'+(id??'')+'/'+low
  if(requested?.key===key)return requested.spec
  clearAppearanceWarm()
  const controller=new AbortController()
  const legacy=savedSkin(hunter)
  const stock:Record<string,string[]>={sniper:['models/sniper/hood-sniper.glb'],reaper:['models/reaper/reaper.glb'],tachi:['models/tachi/kogetsu.glb'],flare:low?['models/flare/mobile.glb']:[]}
  const paths=[...(stock[hunter]??[])]
  if(legacy?.model.endsWith('.glb'))paths.push(legacy.compactModel??legacy.model)
  warmQuestModels(paths,'hunter')
  const standard=!id || hunterSkins.some(s=>s.id===id)
  const spec=standard?Promise.resolve<Appearance>({legacy:legacy?.id,layers:[]}):readAppearance('hunter/'+hunter,id,controller.signal).then(value=>{
    if(!controller.signal.aborted){
      for(const layer of value.layers)if(layer.path?.endsWith('.glb'))paths.push(layer.path)
      warmQuestModels(paths,'hunter')
    }
    return value
  })
  requested={key,controller,spec}
  void spec.catch(()=>{if(requested?.key===key)requested=undefined})
  return spec
}
