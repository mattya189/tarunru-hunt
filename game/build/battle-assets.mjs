import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

function* files(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name,'en'))) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) yield* files(path)
    else yield path
  }
}

export function battleAssetPacks() {
  let publicDir, manifest
  return {
    name: 'battle-asset-packs',
    apply: 'build',
    configResolved(config) {
      publicDir = config.publicDir
      manifest = join(config.root,'src/battle-asset-manifest.ts').split(sep).join('/')
    },
    load(source) {
      if (source !== manifest) return
      const models = {}, sounds = {}
      const emit = (label, bytes) => {
        const hash = createHash('sha256').update(bytes).digest('hex').slice(0,16)
        const fileName = 'assets/' + label + '-' + hash + '.bin'
        this.emitFile({type:'asset', fileName, source:bytes})
        return fileName
      }
      for (const folder of ['fields','models']) for (const path of files(join(publicDir,folder))) {
        if (!path.endsWith('.glb')) continue
        const original = readFileSync(path)
        const packed = gzipSync(original,{level:6})
        if (packed.length < original.length * .85 && original.length - packed.length > 16384) {
          models[relative(publicDir,path).split(sep).join('/')] = emit('model',packed)
        }
      }
      // Keep decodeAudioData inputs byte-identical and let small packs decode as they arrive.
      let parts = [], entries = [], offset = 0
      const flush = () => {
        if (!parts.length) return
        const name = emit('sounds',Buffer.concat(parts))
        for (const [cue,start,end] of entries) sounds[cue] = [name,start,end]
        parts = []; entries = []; offset = 0
      }
      for (const name of readdirSync(join(publicDir,'audio/sfx')).sort()) {
        if (!name.endsWith('.wav') || (name.startsWith('mascute-') || name.startsWith('tri-')) || name === 'just-guard.wav') continue
        const bytes = readFileSync(join(publicDir,'audio/sfx',name))
        if (offset + bytes.length > 512 * 1024) flush()
        entries.push([name.slice(0,-4),offset,offset+bytes.length])
        parts.push(bytes)
        offset += bytes.length
      }
      flush()
      return 'export const models='+JSON.stringify(models)+';export const sounds='+JSON.stringify(sounds)
    }
  }
}
