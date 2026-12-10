// Contact tiers for non-event single-target quests. Thresholds are in each monster's
// pre-mitigation damage units at HP 130, not its outgoing damage after player perks.
export type SoloImpactTier='fixed'|'chip'|'light'|'strong'|'heavy'|'finisher'
type Bands=readonly [lightMax:number,heavyStart:number,finisherStart?:number]
const bands:Readonly<Record<string,Bands>>={
  MON_001:[41,48], MON_001_OVERGROWTH:[45,52],
  kogobon:[11,20], ganmel:[16,21], kouencho:[12,24],
  monster001:[22,33], 'revotenshi-variant':[22,33], kabamagia:[13,26,82],
  revotenshi:[21,32], 'kouper-toiper':[24,33], manbunwaldo:[38,53],
  shikouki:[29,52,80], 'terracular-raven':[17,31],
  'tarunru-emperor':[46,65], 'wanda-butterfly-king':[24,47,79],
  'kogobon-emperor':[32,61,93], 'emperor-mr4-makua':[29,60],
  'emperor-mr4-mascute':[36,51], 'earth-tarunru-variant':[26,43],
  'emperor-mr4-enen':[44,65], 'emperor-mr4-raven':[36,52],
  'emperor-mr4-momimomi':[37,65], 'emperor-mr4-dokudoku':[34,65],
  'earth-galdhand':[17,25], 'earth-dos-pou':[33,39], 'earth-wraith':[36,44],
  'earth-utsumania':[33,47,95], 'revotenshi-veteran':[34,59,85],
}
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
const lerp=(a:number,b:number,t:number)=>a+(b-a)*clamp(t,0,1)

export function tuneSoloImpact(
  monsterId:string,maxHp:number,raw:number,nominal:number,defenseFactor:number,explicit?:SoloImpactTier,
):number|undefined {
  const b=bands[monsterId]
  if(!b||raw<=0||(explicit==='chip'||explicit==='fixed')||!Number.isFinite(nominal))return
  const [light,heavy,finish]=b
  const tier=explicit??(finish!==undefined&&raw>=finish?'finisher':raw>=heavy?'heavy':raw>light?'strong':'light')
  // Distinguish weak attacks, committed attacks, and finishers without applying a
  // flat multiplier to poison or erasing the relative effect of rage and defense.
  const anchor=tier==='light'?lerp(25,36,raw/Math.max(1,light)):
    tier==='strong'?lerp(44,57,(raw-light-1)/Math.max(1,heavy-light-2)):
    tier==='heavy'?lerp(65,76,(raw-heavy)/14):
    lerp(84,94,(raw-(finish??heavy))/24)
  const scaled=anchor*maxHp/130*clamp(nominal/raw,.89,1.23)*defenseFactor
  const bounds=tier==='light'?[1,Math.floor((maxHp-1)/3)]:
    tier==='strong'?[Math.ceil(maxHp/3),Math.floor((maxHp-1)/2)]:
    tier==='heavy'?[Math.ceil(maxHp/2),Math.floor(maxHp*.622)]:
    [Math.ceil(maxHp/1.6),Math.floor(maxHp/1.2)]
  return clamp(Math.round(scaled),bounds[0],bounds[1])
}
