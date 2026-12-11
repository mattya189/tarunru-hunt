import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { models } from './battle-asset-manifest'

const base = import.meta.env.BASE_URL
const warm = new Map<string,{cancel:AbortController; bytes:Promise<ArrayBuffer>}>()

async function modelBytes(path:string, signal?:AbortSignal) {
  const packed = models[path]
  if (packed && typeof DecompressionStream === 'function') {
    try {
      const response = await fetch(base+packed,{signal})
      if (response.ok && response.body)
        return await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    } catch (error) {
      if (signal?.aborted) throw error
    }
  }
  const response = await fetch(base+path,{signal})
  if (!response.ok) throw new Error('モデルの読み込みに失敗 '+path)
  return response.arrayBuffer()
}

// Only the selected field and first opponent are held between selection and departure.
export function warmQuestModels(paths:readonly string[]) {
  for (const [path,entry] of warm) if (!paths.includes(path)) {
    entry.cancel.abort()
    warm.delete(path)
  }
  for (const path of paths) if (!warm.has(path)) {
    const cancel = new AbortController()
    const bytes = modelBytes(path,cancel.signal)
    const entry = {cancel,bytes}
    warm.set(path,entry)
    void bytes.catch(()=>{ if (warm.get(path)===entry) warm.delete(path) })
  }
}

const pending = new Map<string,Promise<ArrayBuffer>>()
export async function loadGameModel(path:string, loader=new GLTFLoader(), signal?:AbortSignal) {
  // The selected movie field owns this request until it is adopted or cancelled.
  if (signal) {
    const bytes=await modelBytes(path,signal)
    if (signal.aborted) throw new DOMException('Field selection changed','AbortError')
    return loader.parseAsync(bytes,base+path.slice(0,path.lastIndexOf('/')+1))
  }
  // Keep separate scenes, animation mixers and materials for every combat actor.
  let bytes = pending.get(path)
  if (!bytes) {
    const entry = warm.get(path)
    warm.delete(path)
    bytes = (entry ? entry.bytes.catch(()=>modelBytes(path)) : modelBytes(path))
      .finally(()=>pending.delete(path))
    pending.set(path,bytes)
  }
  return loader.parseAsync(await bytes,base+path.slice(0,path.lastIndexOf('/')+1))
}
