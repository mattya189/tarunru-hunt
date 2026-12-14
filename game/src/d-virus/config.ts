import type { SoundCue } from '../battle-audio'

export type Range=readonly [number,number]
export const between=([a,b]:Range)=>a+(b-a)*Math.random()
export interface Stage { at:number; stamina:number; walk:number; potion:number; power:number }

export interface VirusConfig {
  hpScale:number
  latent:number
  capLoss:number
  stages:readonly Stage[]
  first:Range
  interval:Range
  visible:number
  preview:number
  normalDrain:number
  coreDrain:number
  corePower:number
  suppression:number
  exhaust:number
  cleanse:number
  ultimate:{label:string; cycle:number; wind:number; rest:number; damage:number; guard:number; perfect:number; exposure:number}
  tempo:{fastest:Range; fast:Range; slow:Range; ramp:Range}
  sounds:{reopen:SoundCue; core:SoundCue; suppress:SoundCue; warning:SoundCue; collapse:SoundCue}
  glow:number
}

export const standardVirus:VirusConfig={
  hpScale:1.8,latent:650,capLoss:.004,
  stages:[
    {at:0,stamina:1,walk:1,potion:1,power:1},
    {at:25,stamina:.9,walk:1,potion:1,power:1},
    {at:50,stamina:.8,walk:1,potion:.9,power:1},
    {at:75,stamina:.7,walk:.96,potion:.8,power:.95},
    {at:100,stamina:.6,walk:.92,potion:.7,power:.9},
  ],
  first:[8,10],interval:[12,15],visible:6,preview:1,
  normalDrain:.04,coreDrain:1.25,corePower:1.15,
  suppression:14,exhaust:2,cleanse:4,
  ultimate:{label:'Dウイルス大崩壊',cycle:45,wind:3.5,rest:3,damage:95,guard:60,perfect:30,exposure:25},
  tempo:{fastest:[1.7,2],fast:[1.3,1.6],slow:[.6,.8],ramp:[.65,1.95]},
  sounds:{reopen:'shield-on',core:'crystal',suppress:'d-suppress',warning:'d-critical',collapse:'d-collapse'},
  glow:0xc241ff,
}
