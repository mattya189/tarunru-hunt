import type { HunterId } from './rankings'

const easeNear=(gap:number)=>{
  const t=Math.max(0,Math.min(1,(gap-2)/3.5))
  return 1-t*t*(3-2*t)
}

export function soloShotRisk(hunter:HunterId,move:string,gap:number,commitment:number) {
  const close=easeNear(gap)
  if(hunter==='flare'){
    if(/^フレア[ⅠⅡⅢ]$/.test(move))return 1+.10*close
    if(/^速詠フレア[ⅠⅡⅢ]$/.test(move))return 1-.06*(1-close)
    if(move==='残火跳び')return 1.06/1.14
  }
  if(hunter==='prankster'){
    if(move==='すれ違い撃ち'||move==='即起爆散弾')return .92
  }
  if(hunter==='sniper'){
    if(move==='見極めショット'&&commitment>=.43)return 1+.08*close
    if(move==='反動ステップ')return .90
    if(move==='仕切り直し')return .94
  }
  return 1
}

// Apply this only to the planted charge, never to ordinary pellets.
export function soloFirecrackerBonus(gap:number) {return 1+.08*easeNear(gap)}

export function soloFocusEnergy(gap:number) {
  return gap<=2.5?18:gap>=5.5?12:15
}

export type ScanRoute='scan'|'evadeScan'|'observe'
export function soloScanSeconds(route:ScanRoute,gap:number,stock:number) {
  return route==='evadeScan'?6.5:route==='scan'&&gap<=4?9.5:stock
}
