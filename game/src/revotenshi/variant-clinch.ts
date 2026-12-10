import { AnimationClip, Euler, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three'
import { clamp, flatDistance, wrap, yawTo } from '../math'
import type { Arena } from '../world'

export const clinch={
  windTell:1.06, shoveAt:.42, launchPeak:8.6,
  diveTell:.90, diveDrop:.27, diveRest:2.24, guardRest:1.48, diveDamage:34,
  followTell:.80, followRest:1.55, followDamage:22,
} as const
export type VariantSector={center:Vector3;yaw:number;radius:number;angle:number}

export function sectorHits(sector:VariantSector,p:Vector3,extra=0) {
  const d=flatDistance(sector.center,p)
  return d<=sector.radius+extra && (d<.01 || Math.abs(wrap(yawTo(sector.center,p)-sector.yaw))<=sector.angle+extra/Math.max(1,d))
}

/** Require a ground path, not merely an empty destination. Leave input/reaction margin. */
export function clinchExit(arena:Arena,p:Vector3,boss:Vector3,body:number,seconds:number,unsafe:(q:Vector3)=>boolean) {
  if(!unsafe(p))return true
  const q=new Vector3(),heading=yawTo(boss,p),reach=4.0*Math.max(0,seconds-.14)
  for(let i=0;i<24;i++){
    const yaw=heading+i*Math.PI/12,x=Math.sin(yaw),z=Math.cos(yaw)
    for(let d=.16;d<=reach+.001;d+=.16){
      q.set(p.x+d*x,p.y,p.z+d*z)
      if(arena.blocksGround(q.x,q.z,.47) || flatDistance(q,boss)<body+.46)break
      if(!unsafe(q))return true
    }
  }
  return false
}

export function diveSite(arena:Arena,p:Vector3,boss:Vector3,body:number){
  const point=p.clone()
  arena.resolve(point,body+.10)
  if(arena.blocksGround(point.x,point.z,body+.08))return
  for(const r of [2.60,2.25,1.95]){
    if(clinchExit(arena,p,boss,body,clinch.diveTell,q=>flatDistance(q,point)<=r+.18))return {point,r}
  }
}

/** Authored overlapping pose curves: spine, wings, jaw and seven tail segments. */
type Pose=[number,number,number,number,number,number,number,number,number]
type Key=[number,...Pose]
// time, pitch, bank, left/right elevation, left/right sweep, jaw, tail bend, tail sway
const n:Pose=[0,0,0,0,0,0,0,0,0]
const windPrep:Key[]=[
  [0,...n],[.18,-.13,.04,.48,.38,-.20,-.32,.07,.16,.05],
  [.46,-.26,-.035,.81,.85,-.62,-.54,.12,.32,-.04],
  [.75,-.35,.018,1.05,.99,-.68,-.72,.20,.45,.025],
  [.94,-.38,0,1.05,1.06,-.70,-.71,.19,.49,0], [1,-.38,0,1.05,1.06,-.70,-.71,.19,.49,0],
]
const flight:Key[]=[
  [0,.25,0,-.95,-.96,1.08,1.07,.42,-.44,0],
  [.09,-.26,.02,.18,.25,.27,.32,.20,-.30,-.10],
  [.25,-.80,-.06,1.02,.94,-.38,-.30,.15,.58,.12],
  [.44,-.38,.08,-.67,-.75,.12,.23,.07,.46,-.12],
  [.59,.06,.10,.64,.49,.52,.60,.04,.18,-.08],
  [.76,.70,-.10,.88,.76,1.12,1.05,.28,-.24,.16],
  [.88,1.14,-.04,1.06,1.11,1.28,1.27,.35,-.65,.08],
  [.96,1.41,0,1.18,1.20,1.38,1.39,.27,-.83,0],
  [1,1.46,0,1.20,1.20,1.36,1.36,.24,-.82,0],
]
const diveRest:Key[]=[
  [0,.93,0,-.62,-.60,.62,.61,.30,-.50,0],
  [.07,.82,.07,-.84,-.80,.79,.72,.51,-.73,-.10],
  [.24,.63,-.05,-.51,-.55,.57,.49,.22,-.30,.12],
  [.49,.51,.027,-.22,-.35,.36,.38,.20,-.15,-.07],
  [.67,.57,-.02,-.44,-.42,.25,.30,.33,-.18,.07],
  [.84,.15,.025,.34,.29,-.28,-.24,.21,.35,-.03],[1,...n],
]
const blocked:Key[]=[
  [0,.22,0,-.74,-.77,.96,.95,.40,-.35,0],
  [.14,-.55,.12,.22,.38,.35,.23,.56,.48,-.18],
  [.36,-.14,-.09,.72,.50,-.31,-.24,.42,.16,.15],
  [.68,.12,.05,-.38,-.43,.12,.02,.18,-.09,-.08],[1,...n],
]
const follow=(sign:number):Key[]=>[
  [0,.16,-sign*.16,-.32*sign,.28*sign,.40*sign,-.40*sign,.15,.09,.23*sign],
  [.21,-.13,sign*.17,.42+sign*.28,.42-sign*.28,.43+sign*.35,.43-sign*.35,.23,.24,-sign*.33],
  [.58,-.26,sign*.24,.56+sign*.38,.56-sign*.38,.61+sign*.36,.61-sign*.36,.20,.32,-sign*.42],
  [.82,-.27,sign*.25,.62+sign*.41,.62-sign*.41,.76+sign*.41,.76-sign*.41,.30,.34,-sign*.39],
  [1,-.27,sign*.25,.62+sign*.41,.62-sign*.41,.76+sign*.41,.76-sign*.41,.30,.34,-sign*.39],
]
const followHit=(sign:number):Key[]=>[
  [0,.45,-sign*.23,-.42-sign*.48,-.42+sign*.48,.54+sign*.49,.54-sign*.49,.22,-.32,sign*.36],
  [.11,.51,-sign*.30,-.44-sign*.56,-.44+sign*.56,.48+sign*.50,.48-sign*.50,.39,-.40,sign*.44],
  [.37,.36,-sign*.16,-.24-sign*.42,-.24+sign*.42,.42+sign*.51,.42-sign*.51,.22,-.28,sign*.21],
  [.66,.23,sign*.08,.12-sign*.21,.12+sign*.21,.28+sign*.29,.28-sign*.29,.16,.18,-sign*.21],[1,...n],
]

export type ClinchMotion='clinchWind'|'clinchFlight'|'clinchLand'|'clinchBlocked'|'clinchLeft'|'clinchRight'|'clinchLeftHit'|'clinchRightHit'

export function clinchClips(){
  const curves={clinchWind:windPrep,clinchFlight:flight,clinchLand:diveRest,clinchBlocked:blocked,
    clinchLeft:follow(1),clinchRight:follow(-1),clinchLeftHit:followHit(1),clinchRightHit:followHit(-1)}
  const joints=['world','Wing_L_Pivot','Wing_R_Pivot','Jaw_Pivot',...Array.from({length:7},(_,i)=>'Tail_Pivot_'+i)]
  const q=new Quaternion(),e=new Euler()
  return Object.entries(curves).map(([name,keys])=>new AnimationClip(name,1,joints.map((joint,i)=>{
    const values:number[]=[]
    const times=i<4?keys.map(k=>k[0]):Array.from({length:35},(_,frame)=>frame/34)
    for(const t of times){
      const time=Math.max(0,t-(i<4?0:(i-4)*.014*Math.sin(Math.PI*t)))
      const next=keys.findIndex((key,j)=>j>0&&key[0]>=time)
      const b=keys[next<0?keys.length-1:next],a=keys[Math.max(0,(next<0?keys.length-1:next)-1)]
      const f=clamp((time-a[0])/(b[0]-a[0]),0,1),sample=(j:number)=>a[j]+(b[j]-a[j])*f
      const curl=.45+.09*(i-4)
      if(i===0)e.set(sample(1),0,sample(2),'YXZ')
      else if(i===1)e.set(0,sample(5),-sample(3))
      else if(i===2)e.set(0,-sample(6),sample(4))
      else if(i===3)e.set(sample(7),0,0)
      else e.set(sample(8)*curl/3,sample(9)*curl/2,0)
      values.push(...q.setFromEuler(e).toArray())
    }
    return new QuaternionKeyframeTrack(joint+'.quaternion',times,values)
  })))
}
