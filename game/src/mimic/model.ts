import { clamp,smooth } from '../math'
import { poses,sample } from './poses'
import { isCast,spec,sweepYaw,type Move } from './techniques'
import { Euler, Quaternion, MeshBasicMaterial, BoxGeometry, ConeGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three'
import type { HunterPose } from '../hunter'

export class MimicModel {
  readonly root=new Group()
  private readonly chest=new Group()
  private readonly lid=new Group()
  private readonly feet=[new Group(),new Group()]
  readonly mouth=new Group()
  private readonly teeth=new Group()
  private readonly tongue=[new Group(),new Group(),new Group()]
  private readonly velocity=new Float32Array(3)
  private readonly values=new Float32Array(6)
  private readonly euler=new Euler()
  private readonly q=new Quaternion()
  private readonly core=new Mesh(new SphereGeometry(1,8,6), new MeshBasicMaterial({color:0x89ffe9,transparent:true,depthWrite:false}))
  private previousPhase=0
  private kick=0
  private stride=0

  constructor() {
    const wood=new MeshStandardMaterial({color:0x57293a,roughness:.84})
    const panels=new MeshStandardMaterial({color:0x844255,roughness:.79})
    const metal=new MeshStandardMaterial({color:0xbd944c,metalness:.67,roughness:.44})
    const dark=new MeshStandardMaterial({color:0x180e24,roughness:.89})
    const tooth=new MeshStandardMaterial({color:0xefddae,roughness:.57})
    const eyes=new MeshStandardMaterial({color:0x97ffe2,emissive:0x35c9aa,emissiveIntensity:1.45})
    const box=(parent:Group,material:MeshStandardMaterial,w:number,h:number,d:number,x:number,y:number,z:number)=>{
      const mesh=new Mesh(new BoxGeometry(w,h,d),material)
      mesh.position.set(x,y,z)
      parent.add(mesh)
    }
    this.root.add(this.chest,...this.feet)
    this.chest.add(this.lid,this.mouth,this.tongue[0],this.core)
    this.core.position.set(0,.99,.23);this.core.visible=false
    this.mouth.position.set(0,1.01,.27)
    this.lid.add(this.teeth)
    const flesh=new MeshStandardMaterial({color:0xb34565,roughness:.46})
    const segment=new SphereGeometry(1,10,6)
    this.tongue.forEach((joint,i)=>{
      if(i)this.tongue[i-1].add(joint)
      joint.position.set(0,i?0:.965,i?.14:.05)
      const mesh=new Mesh(segment,flesh)
      mesh.scale.set(.11-i*.022,.043-i*.008,.125-i*.008)
      mesh.position.z=.08;joint.add(mesh)
    })
    this.lid.position.set(0,.94,-.43)
    box(this.chest,wood,1.36,.64,.94,0,.58,0)
    box(this.chest,dark,1.25,.10,.91,0,.89,0)
    box(this.lid,wood,1.43,.27,1.02,0,.13,.45)
    box(this.lid,panels,1.32,.13,.77,0,.29,.43)
    for(const x of [-.50,.50]) {
      box(this.chest,metal,.12,.65,.98,x,.58,0)
      box(this.lid,metal,.13,.28,1.05,x,.14,.44)
      box(this.lid,metal,.13,.15,.81,x,.29,.43)
    }
    box(this.chest,metal,1.42,.10,1,0,.27,0)
    box(this.lid,metal,.28,.25,.11,0,.095,.96)
    box(this.lid,dark,.055,.10,.115,0,.075,.98)
    for(const x of [-.29,.29]) {
      const eye=new Mesh(new SphereGeometry(.087,10,6),eyes)
      eye.scale.set(1.22,.64,.58)
      eye.position.set(x,.76,.483)
      this.chest.add(eye)
    }
    for(let i=0;i<7;i++) {
      const x=(i-3)*.153
      const fang=new Mesh(new ConeGeometry(.065,i%2===0?.20:.14,5),tooth)
      const lower=new Mesh(fang.geometry,tooth)
      fang.position.set(x,-.048,.912)
      fang.rotation.z=Math.PI
      lower.position.set(x+.035,.925,.447)
      this.teeth.add(fang)
      this.chest.add(lower)
    }
    this.feet.forEach((foot,i)=>{
      foot.position.set(i?.47:-.47,.27,0)
      box(foot,dark,.26,.24,.41,0,-.12,.07)
      for(const x of [-.077,0,.077]) box(foot,tooth,.054,.075,.11,x,-.195,.304)
    })
  }

  reset() {
    this.stride=this.kick=this.previousPhase=0
    this.velocity.fill(0)
    this.chest.position.set(0,0,0);this.chest.scale.setScalar(1);this.chest.quaternion.identity()
    this.lid.rotation.set(-.13,0,0);this.teeth.position.y=0
    this.tongue.forEach(joint=>{joint.rotation.set(0,0,0);joint.scale.setScalar(1)})
    this.feet.forEach((foot,i)=>{foot.rotation.set(0,0,0);foot.position.set(i?.47:-.47,.27,0)})
    this.core.visible=false
  }

  impact(strength:number) { this.kick=Math.max(this.kick,strength) }

  animate(state:HunterPose,phase:number,dt:number,moving:number,combo:number,charged:boolean,move:Move|undefined,t:number) {
    this.stride+=dt*(10+5*moving)
    const blend=1-Math.exp(-dt*48), body=this.chest
    const gait=state==='run'?Math.sin(this.stride)*moving:0
    let jaw=.13+.025*Math.sin(this.stride*.34),pitch=-.055*moving,bank=gait*.075
    let squash=1,lift=Math.abs(gait)*.10,reach=0,turn=0,tongue=0,glow=0
    if(move && !isCast(move)){
      sample(poses[move],t,this.values)
      ;[jaw,pitch,squash,lift,bank,reach]=this.values
      if(move==='sweep'){
        turn=t<.12?sweepYaw(.12)*smooth(t/.12):t<.46?sweepYaw(t):sweepYaw(.46)*(1-smooth((t-.46)/.19))
        tongue=-Math.sin(Math.PI*Math.min(1,t/.52))*.7
      }
      if(move==='revenge')glow=t<.3?Math.sin(Math.PI*t/.3):0
    }else if(move && isCast(move)){
      const progress=clamp(t/spec[move].release,0,1),after=clamp((t-spec[move].release)/(spec[move].duration-spec[move].release),0,1)
      const impulse=Math.sin(Math.PI*after)
      jaw=.10+(move==='reply'?.42:move==='assault'?1.2:.89)*smooth(progress)*(1-smooth(after))
      pitch=-.12*progress-.16*impulse
      reach=-(move==='assault'?.20:.10)*impulse
      squash=1-.10*impulse
      glow=Math.sin(Math.PI*progress)
    }else if(state==='swing'){
      const wind=clamp(phase,0,1),active=clamp(phase-1,0,1),tail=clamp(phase-2,0,1)
      const open=(charged?1.32:.82+combo*.15)*smooth(wind)
      jaw=.09+open*(1-smooth(active/.35))+.22*Math.sin(tail*Math.PI*2)*(1-tail)
      pitch=(-.20*wind+.43*smooth(active/.46))*(1-smooth(tail))
      bank=(combo===1?-.15:.10)*Math.sin(Math.PI*clamp(phase/2,0,1))
      squash=1-(charged?.20:combo===2?.16:.08)*wind*(1-active)+.09*Math.sin(active*Math.PI)-.065*Math.sin(tail*Math.PI*2)*(1-tail)
      lift=(charged?.20:.06+.025*combo)*Math.sin(active*Math.PI)
      reach=(-.10*wind+.31*smooth(active/.6))*(1-smooth(tail))
      if(combo===2 && !charged && phase>=2 && this.previousPhase<2)this.kick=.10
    }else if(state==='charge'){
      jaw=.26+phase*1.05;pitch=-.12-.15*phase;squash=1-.18*phase
      bank=Math.sin(this.stride*6)*.017*phase;glow=phase*phase
    }else if(state==='dodge'){
      pitch=-2*Math.PI*phase;squash=.86+.09*Math.sin(phase*Math.PI);lift=.27*Math.sin(phase*Math.PI);jaw=.07
    }else if(state==='guard'){jaw=.025;pitch=-.095;squash=.89}
    else if(state==='hit'){pitch=-.32*Math.sin(phase*Math.PI);bank=-pitch*.44;jaw=.32}
    else if(state==='down'||state==='rise'){bank=1.28*(state==='rise'?1-phase:1);jaw=.25;lift=.18}
    else if(state==='drink'){jaw=.48;pitch=-.12}
    this.previousPhase=phase
    this.kick*=Math.exp(-dt*18)
    this.q.setFromEuler(this.euler.set(pitch-this.kick,turn,bank,'YXZ'))
    body.quaternion.slerp(this.q,blend)
    const sy=body.scale.y+(squash-body.scale.y)*blend
    body.scale.set(1+(1-sy)*.24,sy,1+(1-sy)*.32)
    body.position.y+=(lift+(1-sy)*.26-body.position.y)*blend
    body.position.z+=(reach-body.position.z)*blend
    this.q.setFromEuler(this.euler.set(-Math.max(.018,jaw)+this.kick*.45,0,0))
    this.lid.quaternion.slerp(this.q,1-Math.exp(-dt*70))
    const toe=1-Math.exp(-dt*28)
    this.feet.forEach((foot,i)=>{
      const side=i?1:-1
      foot.rotation.x+=(gait*side*.8+.27*pitch-foot.rotation.x)*toe
      foot.position.y+=(.27+lift+Math.max(0,gait*side)*.11-foot.position.y)*toe
      foot.position.z+=(reach*.35+gait*side*.075-foot.position.z)*toe
    })
    // Cascaded damped joints follow the lid, with stored velocities across transitions.
    let goal=jaw*.36+(state==='charge'?-.53:0)-pitch*.55
    for(let i=0;i<this.tongue.length;i++){
      const joint=this.tongue[i]
      const v=this.velocity[i]=(this.velocity[i]+(goal-joint.rotation.x)*190*dt)*Math.exp(-dt*17)
      joint.rotation.x+=v*dt;joint.rotation.y+=(tongue-bank*.65-joint.rotation.y)*toe
      goal=joint.rotation.x*.79
    }
    this.tongue[0].scale.z+=((state==='charge'?.32:.68+jaw*.35)-this.tongue[0].scale.z)*blend
    this.teeth.position.y=-this.kick*.065
    this.core.material.opacity=clamp(glow*.73+this.kick,0,.86)
    this.core.visible=this.core.material.opacity>.03
    this.core.scale.setScalar(.11+.20*glow)
  }

  pose(state:HunterPose,phase:number,dt:number,moving:number) {
    this.stride+=dt*15
    const gait=state==='run'?Math.sin(this.stride)*moving:0
    this.feet[0].rotation.x=gait*.85
    this.feet[1].rotation.x=-gait*.85
    this.chest.position.y=Math.abs(gait)*.10
    this.chest.rotation.x=state==='dodge'?-Math.PI*2*phase:state==='hit'?-.29*Math.sin(phase*Math.PI):state==='down'?-1.24:state==='rise'?-1.24*(1-phase):0
    this.lid.rotation.x=state==='guard'?0:state==='charge'?-.92*phase:state==='drink'?-.48:
      state==='swing'?-.97*Math.max(0,1-Math.abs(phase-.82)*1.35):-.13
    return false
  }
}
