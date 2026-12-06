import { Group, Quaternion, Vector3 } from 'three'
import type { Branch } from './combat'
import { clamp, smooth } from '../math'

// Phase is normalized to the actual windup, contact and recovery clocks.
// Each row holds the grip position, shaft angles, ribcage twist, lean, drop,
// lead-leg stride and how far the guiding hand slides up the shaft.
type Key = readonly [number,number,number,number,number,number,number,number,number,number,number,number]
const ready:Key=[3,.60,1.17,.13,0,-.56,-.35,0,0,0,0,0]
const cuts:Record<Branch,readonly Key[]> = {
  bloodArc:[
    [0,.08,1.18,.36,-.5,.36,.5,.25,.15,.04,-.2,0],
    [.58,.43,1.43,.10,1.49,.95,-.27,-.56,-.06,.10,-.44,.40],
    [1,.55,1.33,.16,2.05,1.43,-.14,-.82,.12,.12,-.56,.28],
    [1.52,.16,1.27,.68,.71,1.59,-.22,-.05,.18,.15,.64,.11],
    [2,-.41,1.30,.52,-1.13,1.66,-.26,.88,.08,.08,.74,.05],
    [2.45,-.24,1.28,.48,-1.35,1.45,-.43,.95,-.08,.05,.50,0],ready],
  pursuit:[
    [0,.22,1.31,.44,-.5,.48,.48,.36,.09,.05,.25,.17],
    [.65,.29,1.43,.20,1.42,.90,-.94,-.48,.12,.12,-.4,.42],
    [1,.34,1.38,.26,1.03,1.15,-1.2,-.60,.25,.16,-.39,.34],
    [1.63,.12,1.22,.85,.38,1.45,-.39,.35,.43,.16,.78,.12],
    [2,-.04,1.21,.75,-.12,1.51,.28,.57,.36,.13,.82,.04],
    [2.52,.22,1.24,.46,.45,1.05,.36,.25,.02,.07,.30,.22],ready],
  burial:[
    [0,-.22,.94,.53,-.48,1.45,.70,.51,.23,.10,.60,0],
    [.53,.04,1.03,.61,.36,1.21,.69,.25,.36,.20,.73,.30],
    [1,.20,1.40,.78,.78,1.19,.37,-.55,.42,.23,.79,.39],
    [1.38,.09,1.25,.85,.56,1.59,-.24,-.18,.20,.25,.80,.32],
    [1.86,-.37,1.31,.51,-.83,1.65,.75,.92,-.28,.17,.52,.02],
    [2.28,-.38,1.58,.26,-1.25,1.20,1.28,1.05,-.35,.11,.32,-.10],
    [2.68,.12,1.39,.35,-.38,.65,.40,.39,-.12,.04,.13,.21],ready],
  pin:[
    [0,.26,.90,.36,.95,1.64,-.6,-.4,.54,.24,-.56,.32],
    [.63,.47,.84,.14,1.68,1.92,-.74,-.68,.69,.32,-.82,.39],
    [1,.42,.91,.38,1.41,1.72,-.75,-.51,.61,.28,.10,.24],
    [1.49,.09,1.14,.85,.61,1.46,-.15,.18,.31,.16,.89,.09],
    [2,-.27,1.61,.55,-.57,.94,.76,.71,-.14,.03,.67,-.05],
    [2.5,-.14,1.57,.44,-.72,.74,.83,.58,-.08,.05,.35,.04],ready],
  underworld:[
    [0,-.27,.86,.62,-.64,1.62,.77,.59,.34,.16,.64,.21],
    [.48,.20,.78,.30,1.11,2.09,-.82,-.65,.50,.28,-.71,.32],
    [1,.48,.82,.12,2.02,2.20,-.92,-1.02,.48,.31,-.88,.38],
    [1.35,.35,1.02,.66,1.36,1.87,-.42,-.61,.48,.24,.42,.27],
    [1.62,-.03,1.42,.91,.45,1.40,.06,.34,.16,.09,.93,.15],
    [2,-.40,1.83,.50,-.88,.86,1.13,1.03,-.30,0,.79,-.12],
    [2.35,-.46,1.76,.17,-1.63,.54,1.45,1.24,-.36,.04,.42,-.16],
    [2.66,.06,1.43,.45,-.53,.67,.65,.40,-.04,.12,-.17,.12],ready],
}
type Rig={posture:Group;torso:Group;head:Group;weapon:Group;thighs:Group[];shins:Group[]}
export class ReaperPose {
  private values=new Float32Array(12)
  private nodes:Group[]
  private last:Quaternion[]
  private source:Quaternion[]
  private grip=new Vector3()
  private startGrip=new Vector3()
  private lastDrop=0
  private startDrop=0
  private move?:Branch
  private blend=1

  constructor(private rig:Rig) {
    this.nodes=[rig.posture,rig.torso,rig.head,rig.weapon,...rig.thighs,...rig.shins]
    this.last=this.nodes.map(n=>n.quaternion.clone())
    this.source=this.last.map(q=>q.clone())
  }

  apply(branch:Branch|undefined,p:number,dt:number) {
    const r=this.rig
    if(branch!==this.move) {
      for(let i=0;i<this.last.length;i++) this.source[i].copy(this.last[i])
      this.startGrip.copy(this.grip)
      this.startDrop=this.lastDrop
      this.blend=0
      this.move=branch
    }
    let slide=0
    if(branch) {
      const keys=cuts[branch]
      let i=1
      while(i<keys.length-1 && p>keys[i][0]) i++
      const a=keys[i-1], b=keys[i], t=smooth(clamp((p-a[0])/(b[0]-a[0]),0,1))
      const v=this.values
      for(let j=1;j<v.length;j++) v[j]=a[j]+(b[j]-a[j])*t
      r.weapon.position.set(v[1],v[2],v[3])
      r.weapon.rotation.set(v[5],v[4],v[6],'YXZ')
      r.posture.position.y=-.05-v[9]
      r.posture.rotation.y=v[7]*.22
      r.torso.rotation.set(v[8],v[7],v[10]*.085)
      r.head.rotation.set(-v[8]*.49,-v[7]*.70,-v[10]*.06)
      r.thighs[0].rotation.x=-v[10]*.60-v[9]*1.65
      r.thighs[1].rotation.x=v[10]*.44-v[9]*1.45
      r.shins[0].rotation.x=v[9]*2.12+Math.max(0,v[10])*.35
      r.shins[1].rotation.x=v[9]*2.18+Math.max(0,-v[10])*.43
      slide=v[11]
    }
    if(this.blend<1) {
      this.blend=Math.min(1,this.blend+dt/.085)
      const t=smooth(this.blend)
      for(let i=0;i<this.nodes.length;i++) this.nodes[i].quaternion.slerp(this.source[i],1-t)
      r.weapon.position.lerp(this.startGrip,1-t)
      r.posture.position.y+=(this.startDrop-r.posture.position.y)*(1-t)
    }
    for(let i=0;i<this.nodes.length;i++) this.last[i].copy(this.nodes[i].quaternion)
    this.grip.copy(r.weapon.position)
    this.lastDrop=r.posture.position.y
    return slide
  }
}
