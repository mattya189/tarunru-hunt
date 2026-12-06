import { Euler, Quaternion, Vector3 } from 'three'
import { clamp, smooth } from '../math'
import type { SwordPose } from './combat'

// Grip position, blade pitch/yaw/roll, torso twist/bend, supporting knee.
type Key = readonly [number,number,number, number,number,number, number,number,number]
const high:Key=[.52,1.65,-.27,-1.42,.1,-.95,-.40,-.16,.28]
const low:Key=[-.43,.72,.63,1.45,-.18,.65,.55,.46,.68]
const brace:Key=[.16,1.25,.52,-.05,.18,-1.04,-.27,.21,.36]
const right:Key=[.67,1.17,-.12,-.36,.65,-1.25,-.73,.23,.45]
const left:Key=[-.58,1.25,.50,.95,-.75,.96,.71,.18,.48]
const rest:Key=[.60,1.17,.13,-.56,0,-.35,0,0,0]
const paths:Record<SwordPose,readonly [Key,Key,Key]> = {
  counter:[rest,brace,brace],parry:[left,[.27,1.31,.39,-.24,.4,-.78,-.36,.16,.32],brace],
  counterHit:[brace,[.52,.79,.38,.72,.36,-.70,-.48,.45,.74],[-.25,1.79,.54,-.78,-.63,.93,.48,-.25,.24]],
  parryHit:[brace,[.43,1.0,.41,.44,.73,-1.18,-.62,.28,.47],[-.54,1.52,.57,-.19,-.75,1.35,.78,-.08,.18]],
  wheel:[right,[.74,1.08,-.33,-.15,1.05,-1.42,-.89,.22,.64],[-.74,1.14,.58,.48,-1.0,1.32,.95,.17,.52]],
  pursuit:[left,[-.62,1.03,-.16,-.22,-.83,1.14,.68,.27,.48],[.59,1.30,.7,.61,.70,-.97,-.63,.07,.25]],
  lift:[low,[.39,.68,.47,1.42,.20,-.67,-.30,.52,.83],[-.24,1.78,.57,-1.01,-.42,.76,.42,-.23,.20]],
  retort:[brace,[.52,1.45,.15,-.62,.41,-1.23,-.68,.08,.33],[-.63,1.01,.81,1.14,-.67,.91,.78,.30,.52]],
  rollSlash:[[.42,.82,.28,-.5,.03,-.44,-.2,.53,.86],[.67,.91,-.16,-.15,.84,-1.22,-.69,.45,.72],[-.65,1.22,.64,.66,-.68,1.08,.69,.13,.28]],
  linked:[left,[.63,1.43,-.16,-.67,.71,-.96,-.66,.11,.38],high],
  rushCharge:[[.45,1.22,.64,.82,-.21,.64,.42,.32,.57],[.62,1.20,-.23,-.67,.36,-.64,-.53,.34,.74],high],
}
export class SwordAnimation {
  readonly grip=new Vector3()
  readonly rotation=new Quaternion()
  twist=0; bend=0; knee=0
  private a=new Quaternion()
  private b=new Quaternion()
  private euler=new Euler(0,0,0,'YXZ')
  sample(id:SwordPose,p:number,side:number) {
    const keys=paths[id]
    if(id==='counter'||id==='parry') {
      const ready=id==='counter'?.18:.08
      p=p>ready+.45 ? 2+clamp((p-ready-.45)/.35,0,1) : Math.min(2,p/ready*2)
    }
    if(id==='linked'||id==='rushCharge') p=Math.min(2,p*6.5)
    const i=Math.min(2,Math.floor(clamp(p,0,3))),a=keys[i],b=i===2?rest:keys[i+1]
    const t=smooth(p-i),mirror=id==='wheel'?side:1
    const mix=(n:number)=>a[n]+(b[n]-a[n])*t
    this.grip.set(mirror*mix(0),mix(1),mix(2))
    this.a.setFromEuler(this.euler.set(a[3],mirror*a[4],mirror*a[5],'YXZ'))
    this.b.setFromEuler(this.euler.set(b[3],mirror*b[4],mirror*b[5],'YXZ'))
    this.rotation.slerpQuaternions(this.a,this.b,t)
    this.twist=mix(6)*mirror;this.bend=mix(7);this.knee=mix(8)
  }
}
