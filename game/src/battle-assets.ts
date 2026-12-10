import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { models } from './battle-asset-manifest'
import { assetUrl, fetchAsset } from './content/asset-url'
import { AssetRequests } from './content/requests'

async function modelBytes(path:string,signal:AbortSignal){
  const packed=models[path]
  if(packed && typeof DecompressionStream==='function'){
    try{
      const response=await fetchAsset(packed,signal)
      if(response.body)return await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    }catch(error){if(signal.aborted)throw error}
  }
  return (await fetchAsset(path,signal)).arrayBuffer()
}
const bytes=new AssetRequests(modelBytes,value=>value.byteLength,24*1024*1024)
const groups=new Map<string,Map<string,AbortController>>()
export function warmQuestModels(paths:readonly string[],group='quest'){
  const current=groups.get(group)??new Map<string,AbortController>()
  for(const [path,controller] of current)if(!paths.includes(path)){
    controller.abort();current.delete(path)
  }
  for(const path of paths)if(!current.has(path)){
    const controller=new AbortController()
    current.set(path,controller)
    void bytes.get(path,0,controller.signal).catch(()=>{
      if(current.get(path)===controller)current.delete(path)
    })
  }
  if(current.size)groups.set(group,current)
  else groups.delete(group)
}
export async function loadGameModel(path:string,loader=new GLTFLoader()){
  // Parsers may transfer buffers to a decoder. Preserve the cache's immutable copy.
  const data=await bytes.get(path,1)
  return loader.parseAsync(data.slice(0),assetUrl(path.slice(0,path.lastIndexOf('/')+1)))
}
export const modelCacheUsage=()=>bytes.usage
