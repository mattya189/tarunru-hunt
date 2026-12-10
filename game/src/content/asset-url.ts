// A release can point at a versioned CDN directory, retaining the same logical paths.
export const assetBase=(import.meta.env.VITE_ASSET_BASE_URL || import.meta.env.BASE_URL).replace(/\/?$/,'/')
export function assetUrl(path:string){
  return assetBase+path.replace(/^\/+/, '')
}
export async function fetchAsset(path:string,signal?:AbortSignal){
  const url=assetUrl(path)
  for(let attempt=1;;attempt++){
    try{
      const response=await fetch(url,{signal})
      if(response.ok)return response
      if(response.status===404 || response.status===410)throw new MissingAsset(url,response.status)
      throw new Error(url+' HTTP '+response.status)
    }catch(error){
      if(signal?.aborted)throw error
      console.warn('Asset request failed',{path,attempt,error})
      if(attempt>=2 || error instanceof MissingAsset)throw error
    }
  }
}
class MissingAsset extends Error{
  constructor(url:string,status:number){super(url+' HTTP '+status)}
}
