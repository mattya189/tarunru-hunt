import {SRGBColorSpace, TextureLoader, type Texture} from 'three'
import {assetUrl} from '../content/asset-url'

const textures=new Map<string,{texture:Promise<Texture>;users:number}>()

/** A preview and an equipped costume may display the same map at the same time. */
export async function acquireSkinTexture(path:string){
  const url=assetUrl(path)
  let record=textures.get(url)
  if(!record){
    const texture=new TextureLoader().loadAsync(url).then(result=>{
      result.colorSpace=SRGBColorSpace
      result.flipY=false
      return result
    })
    record={texture,users:0}
    textures.set(url,record)
  }
  record.users++
  const owned=record
  try{
    const texture=await owned.texture
    let released=false
    return {texture,release(){
      if(released)return
      released=true
      if(--owned.users===0){textures.delete(url);texture.dispose()}
    }}
  }catch(error){
    if(--owned.users===0)textures.delete(url)
    throw error
  }
}
