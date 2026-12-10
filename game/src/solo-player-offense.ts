import type { HunterId } from './rankings'

type Curve=readonly [near:number,mid:number,far:number]
const melee:Readonly<Record<HunterId,number>>={
  greatsword:1.22,reaper:1.21,mimic:1.21,tachi:1.20,
  flare:1.14,prankster:1.14,sniper:1.14,naganotama:1.14,
}
const ranged:Readonly<Record<HunterId,Curve>>={
  greatsword:[1.12,1.00,.80],reaper:[1.17,1.02,.80],mimic:[1.12,1.00,.80],tachi:[1.16,1.01,.80],
  flare:[1.20,1.07,.77],prankster:[1.17,1.02,.74],sniper:[1.13,.91,.72],naganotama:[1.18,1.03,.77],
}
// Rapid-fire ranged kits can play safely before the old far falloff began.
// Explicitly shape that middle band without affecting the five other hunters.
const safeMidrange:Partial<Record<HunterId,readonly [close:number,exit:number,middle:number,long:number]>>={
  flare:[1.20,.98,.81,.77],
  prankster:[1.17,.97,.82,.74],
  sniper:[1.13,.94,.78,.72],
}
const near=2.5,mid=5.5,far=9.5
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const transition=(v:number,min:number,max:number)=>{
  const t=Math.max(0,Math.min(1,(v-min)/(max-min)))
  return t*t*(3-2*t)
}

/** Distance is measured from the target's horizontal body edge, not from a projectile or placed field. */
export function soloPlayerOffense(hunter:HunterId,distance:number,isRanged:boolean,commitment=0):number {
  if(!isRanged)return melee[hunter]
  const [close,medium,long]=ranged[hunter]
  const band=safeMidrange[hunter]
  const scale=band?(distance<=3.5?lerp(band[0],band[1],transition(distance,2,3.5)):
    distance<=mid?lerp(band[1],band[2],transition(distance,3.5,mid)):
      lerp(band[2],band[3],transition(distance,mid,far))):
    distance<=mid?lerp(close,medium,transition(distance,near,mid)):lerp(medium,long,transition(distance,mid,far))
  // A charged or resource-gated technique still loses damage at range, but the
  // reduction is smaller than for repeatable shots. Its existing profile and cap stay intact.
  return scale<1?lerp(scale,1,commitment):scale
}
