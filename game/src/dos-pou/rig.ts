import { Color, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { clamp, smooth } from '../math'

export type PouBeat='idle'|'roll'|'signal'|'brace'|'launch'|'brake'|'shield'|'wind'|'slam'|'receive'|'throw'|'fake'|'flinch'|'topple'|'recover'|'rage'|'defeat'
type Frame=readonly [pitch:number, roll:number, crouch:number, head:number, crest:number, glasses:number]
const frames:Record<PouBeat,readonly Frame[]>={
  idle:[[0,0,0,0,0,0]], roll:[[-.04,0,-.016,-.03,.02,0]],
  signal:[[0,0,0,0,0,0],[-.09,-.09,-.05,-.21,.13,.036],[.12,.04,-.02,.18,-.08,-.016]],
  brace:[[0,0,0,0,0,0],[.09,-.04,-.115,-.2,.086,.026],[.16,0,-.18,-.29,.19,-.02]],
  launch:[[.16,0,-.18,-.29,.19,-.02],[-.19,0,.05,.19,-.19,.03],[-.09,0,-.017,.071,.071,-.01]],
  brake:[[-.09,0,-.017,.071,.071,0],[.24,.05,-.19,-.13,.31,.048],[-.07,-.028,-.06,.14,-.21,-.036],[0,0,0,0,0,0]],
  shield:[[0,0,0,0,0,0],[.18,.04,-.16,-.09,-.04,.016],[.12,0,-.15,-.14,.044,-.024]],
  wind:[[0,0,0,0,0,0],[-.22,-.12,-.083,-.12,.134,.024],[-.31,.13,-.19,-.27,.236,-.04]],
  slam:[[-.31,.13,-.19,-.27,.236,-.04],[.31,-.15,-.22,.28,-.29,.067],[.13,.02,-.135,-.15,.2,-.035],[0,0,0,0,0,0]],
  receive:[[.07,0,-.045,-.16,-.1,0],[-.16,.12,-.14,.18,.23,.037],[.034,-.023,-.035,-.045,-.16,-.016]],
  throw:[[.034,-.023,-.035,-.045,-.16,-.016],[-.14,-.15,-.1,-.2,.16,.023],[.16,.15,-.06,.29,-.24,.048],[.038,0,0,.03,.052,0]],
  fake:[[0,0,0,0,0,0],[-.14,.16,-.12,.22,.15,.035],[.06,-.11,-.06,-.25,-.18,-.035],[0,0,0,0,0,0]],
  flinch:[[.01,0,0,0,0,0],[-.18,.22,-.13,-.28,.19,.065],[.11,-.09,-.05,.17,-.24,-.04],[0,0,0,0,0,0]],
  topple:[[0,0,0,0,0,0],[-.21,.54,.085,-.2,.21,.049],[.19,1.60,-.10,.31,-.29,-.057],[.13,1.47,-.06,-.1,.16,.023],[.14,1.53,-.08,.02,0,0]],
  recover:[[.14,1.53,-.08,.02,0,0],[-.21,.94,-.12,-.19,.12,.036],[.21,-.21,-.17,.24,-.19,-.025],[0,0,0,0,0,0]],
  rage:[[0,0,0,0,0,0],[-.13,.13,-.16,-.26,.25,.038],[.15,-.14,-.12,.24,-.22,-.036],[-.09,0,-.043,.08,.13,0],[0,0,0,0,0,0]],
  defeat:[[0,0,0,0,0,0],[.16,-.25,-.22,.22,-.2,-.038],[-.19,.65,.1,-.26,.26,.05],[.18,1.63,-.1,.26,-.24,-.062],[.11,1.51,-.08,.04,.09,.015],[.12,1.53,-.08,0,0,0]],
}
const red=new Color(0xff3826)
const ember=new Color(0xa9220b)
type Joint={node:Object3D;y:number}

export class PouRig {
  readonly pivots:Object3D[]
  private chassis:Joint
  private root:Joint
  private head:Joint
  private crest:Joint
  private glasses:Joint
  private suspension:Joint[]
  private steer:Joint[]
  private wheels:Joint[]
  private face?:MeshStandardMaterial
  private neutral?:{color:Color; emissive:Color; intensity:number}
  private spin=[0,0]
  private lean=0
  private throttle=0
  private steerAngle=0
  private heat=0
  private values=[0,0,0,0,0,0]

  constructor(asset:Object3D, ownFace:boolean) {
    const joint=(name:string):Joint=>{
      const node=asset.getObjectByName(name)
      if(!node) throw new Error('ドスπ・na・ポウ: '+name)
      return {node,y:node.position.y}
    }
    this.root=joint('Creature_Root'); this.chassis=joint('Chassis'); this.head=joint('Body_Pivot')
    this.crest=joint('Crest_Pivot'); this.glasses=joint('Glasses_Pivot')
    this.suspension=['L','R'].map(x=>joint('Suspension_'+x))
    this.steer=['L','R'].map(x=>joint('Steering_'+x))
    this.wheels=['L','R'].map(x=>joint('Wheel_'+x))
    this.pivots=[this.root,this.chassis,this.head,this.crest,this.glasses,...this.suspension,...this.steer,...this.wheels].map(j=>j.node)
    if(ownFace) {
      asset.getObjectByName('Head_Sculpt')!.traverse(node=>{
        if(!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return
        this.face=node.material=node.material.clone()
      })
      if(this.face) this.neutral={color:this.face.color.clone(),emissive:this.face.emissive.clone(),intensity:this.face.emissiveIntensity}
    }
  }

  pose(beat:PouBeat,phase:number,dt:number,time:number,travel:number,scale:number,steer:number,hot:boolean) {
    const marks=frames[beat]
    const k=clamp(phase,0,1)*(marks.length-1), i=Math.floor(k)
    const a=marks[i], b=marks[Math.min(i+1,marks.length-1)], t=smooth(k-i)
    const step=dt ? 1-Math.exp(-dt*(beat==='flinch'||beat==='slam'||beat==='topple'?24:16)) : 1
    for(let j=0;j<6;j++) this.values[j]+=(a[j]+(b[j]-a[j])*t-this.values[j])*step
    const [pitch,roll,crouch,head,crest,glasses]=this.values
    const speed=dt?travel/dt:0
    this.throttle+=(speed-this.throttle)*step
    this.steerAngle+=(clamp(steer*.105,-.37,.37)-this.steerAngle)*step
    this.lean+=(clamp(this.steerAngle*this.throttle*.10,-.19,.19)-this.lean)*step
    const tire=(this.spin[0]+this.spin[1])*.5
    const vibration=Math.min(.025,Math.abs(this.throttle)*.0023)*Math.sin(tire*3)
    const breathing=Math.sin(time*3.1)*.016
    this.root.node.rotation.set(pitch,0,roll+this.lean,'YXZ')
    this.chassis.node.position.y=this.chassis.y+crouch*.49+vibration
    this.head.node.position.y=this.head.y+crouch+breathing
    this.head.node.rotation.set(head, -this.steerAngle*.29, -this.lean*.55)
    this.crest.node.rotation.set(crest-vibration*2,0,-.13*roll+.025*Math.sin(time*4.4))
    this.glasses.node.rotation.x=glasses-vibration*.4
    for(let j=0;j<2;j++) {
      const sign=j===0?-1:1
      this.suspension[j].node.position.y=this.suspension[j].y-crouch*.39+sign*this.lean*.12+Math.sin(this.spin[j]*3)*Math.abs(vibration)
      this.steer[j].node.rotation.y=this.steerAngle*(j===0?1.05:.86)
      const freeSpin=beat==='topple' ? Math.max(0,1-phase)*dt*7 : beat==='defeat'?Math.max(0,1-phase)*dt*5:0
      this.spin[j]=dt?(this.spin[j]+travel/(.35*scale)*(1-sign*this.steerAngle*.35)+freeSpin)%(Math.PI*2):0
      this.wheels[j].node.rotation.x=this.spin[j]
    }
    if(this.face && this.neutral) {
      this.heat+=((hot?1:0)-this.heat)*(dt?1-Math.exp(-dt*9):1)
      this.face.color.copy(this.neutral.color).lerp(red,this.heat)
      this.face.emissive.copy(this.neutral.emissive).lerp(ember,this.heat)
      this.face.emissiveIntensity=this.neutral.intensity+.5*this.heat
    }
  }
}
