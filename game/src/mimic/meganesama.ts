import { loadGameModel } from '../battle-assets'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Group } from 'three'

export const meganeColors = ['green','blue','purple'] as const
export type MeganeColor = typeof meganeColors[number]
export type MeganeModels = Record<MeganeColor,Group>

export const megane = {
  green:{label:'緑', effect:'吸収', color:0x81ef40, burstDamage:50},
  blue:{label:'青', effect:'強撃', color:0x35a9ff, burstDamage:118},
  purple:{label:'紫', effect:'毒', color:0xb17afa, burstDamage:56},
} as const
export const meganePoison = { damage:13, ticks:4, interval:1 } as const
export const meganeHealing = { fraction:.45, max:24 } as const

let cached:Promise<MeganeModels>|undefined
export function loadMeganesama() {
  if(cached) return cached
  const loader=new GLTFLoader()
  const load=(color:MeganeColor)=>loadGameModel('models/mimic/meganesama-'+color+'.glb',loader)
  cached=Promise.all([load('green'),load('blue'),load('purple')])
    .then(([green,blue,purple])=>({green:green.scene,blue:blue.scene,purple:purple.scene}))
    .catch(error=>{ cached=undefined; throw error })
  return cached
}
