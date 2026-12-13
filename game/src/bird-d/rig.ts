import { Color, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { clamp, smooth } from '../math'
import type { MonsterModel } from '../monster-model'
import type { Cast } from './cast'

const purple=new Color(0x8f27fd)
const unit=(v:number)=>clamp(v,0,1)
export class BirdRig {
  private joints:Record<string,Object3D>={}
  private glows=new Map<MeshStandardMaterial,Color>()
  private stride=0
  private lift=0
  constructor(private model:MonsterModel){
    model.root.traverse(node=>{
      if(node.type==='Bone')this.joints[node.name]=node
      if(node instanceof Mesh && node.material instanceof MeshStandardMaterial){
        const mat=node.material
        if(/Plume|Horn|Frame|Amethyst|Frost|Steel|Fire/.test(mat.name))this.glows.set(mat,mat.emissive.clone())
      }
    })
  }
  pose(dt:number,time:number,c:Cast|undefined,walk:number,turn:number,awake:number,hit:number,stagger:number,death=0){
    const id=c?.id,t=c?c.time-c.wind:0,age=c?t-c.active:0
    const wind=c?smooth(c.time/(c.wind||.001)):0
    const recovery=unit(1-age/.58),exhaust=c&&age>0?smooth(age/.3)*(1-smooth((age-1.2)/.78)):0
    const fire=c?smooth((t+.08)/.18)*recovery:0
    const ready=wind*recovery
    const dash=id==='rush'||id==='hunt'||id==='echo'
    const glide=dash&&c?wind*(1-smooth((t-c.travel)/.28)):0
    const jump=id==='dive'?wind*(1-smooth(t/c!.travel)):id==='ruin'?wind*(1-smooth((t-1.87)/.38)):0
    const down=id==='dive'?Math.sin(unit(t/c!.travel)*Math.PI):id==='ruin'?Math.sin(unit((t-1.87)/.38)*Math.PI):0
    const rise=awake?Math.sin(Math.PI*unit((15-awake)/.85)):0
    const fold=id==='absorb'?smooth(c!.time/.22)*recovery:0
    const shield=id==='reflect'?ready:0
    const blast=id==='purge'||id==='ring'||id==='fan'||id==='bind'||id==='mark'
    const spread=(id==='sweep'||blast)?wind*(1-1.6*fire)*recovery:shield+rise
    const claw=id==='claw'||id==='triple'
    const phase=id==='triple'?t/c!.travel:t
    const beat=id==='triple'?(phase<.2?0:phase<.66?.32:.86):0
    const slash=claw?Math.sin(Math.PI*unit((phase-beat+.12)/.29))*recovery:0
    const twist=(id==='sweep'?-.72*ready+1.55*fire:claw?(.49*ready-slash)*(beat===.32?-1:1):0)+turn*.35
    const tuck=jump+.8*glide
    if(!dt)this.stride=0
    this.stride+=dt*(5+10*walk)
    const step=Math.sin(this.stride)*walk
    const flap=Math.sin(time*11)*jump+.21*Math.sin(time*4)+.42*walk*Math.cos(this.stride)
    this.lift=death?this.lift*(1-death):jump*(id==='ruin'?5:4.1)+glide*.55+Math.abs(step)*.13
    this.model.setFlightOffset(this.lift)
    const j=this.joints
    this.model.animate('idle',dt,undefined,()=>{
      // Absolute joint targets avoid accumulating offsets on tracks held by the mixer.
      j.Pelvis.position.y=2.344+.032*Math.sin(time*3)-.26*exhaust-.21*stagger-1.8*death
      j.Pelvis.rotation.set(.1*walk+.33*glide+.34*down,twist*.32,-.1*step+death*1.34)
      j.Spine.rotation.set(.23*fold+.4*exhaust+.26*glide+.41*down-.31*rise-.16*hit+.28*death,twist*.56,.19*stagger)
      j.Thorax.rotation.set(-.12*ready+.2*fire-.24*stagger+.1*death,twist*.4,-turn*.2)
      j.Neck.rotation.set(-.18*walk-.22*tuck-.28*hit+.26*death,-twist*.53,0)
      j.Head.rotation.set(.08*Math.sin(time*3)-.25*rise+.43*fold+.3*exhaust+.46*death,-twist*.3+.18*turn,.07*Math.sin(time*1.4))
      j.Tail.rotation.set(.18*walk+.4*tuck,-.26*step-.38*twist,.1*Math.sin(time*3))
      for(const sign of [-1,1]){
        const side=sign<0?'R':'L',reach=(beat===.32?sign===1:sign===-1)?1:.18
        const swing=claw?reach*ready:0
        const stride=step*sign
        j['Thigh'+side].rotation.set(.51*stride-.65*tuck-.31*exhaust-.58*death,0,sign*.14*death)
        j['Shin'+side].rotation.set(.56*Math.max(0,-stride)+.58*tuck+.6*exhaust+.8*death,0,0)
        j['Foot'+side].rotation.x=-.26*stride+.4*tuck
        j['UpperArm'+side].rotation.set(-.39*stride+.7*glide-.85*swing-.76*shield-.82*fold-.42*fire,
          sign*(-1.2*slash*reach-.65*fold),sign*(.28*ready+.53*spread+.49*swing-.43*death))
        j['Forearm'+side].rotation.set(-.55*swing+.92*slash*reach-.51*fold+.18*hit,sign*(-.65*fold-.45*slash),0)
        j['Hand'+side].rotation.set(-.44*swing+.78*slash,.25*sign*fire,.24*sign*fold)
        j['WingRoot'+side].rotation.set(.26*flap+.17*glide,sign*(-1.38*fold+.65*glide-.42*fire),
          sign*(.46*flap+.75*spread-.65*fold-.32*exhaust-.7*death))
        j['WingFold'+side].rotation.set(-.18*flap,sign*(-1.08*fold+.62*glide-.48*fire),sign*(.39*spread-.42*fold-.41*death))
        j['WingFan'+side].rotation.set(.13*Math.sin(time*5),sign*(-.4*fold+.52*glide),sign*(.26*spread-.29*flap))
        j['WingTips'+side].rotation.z=sign*(.15*Math.cos(time*4)-.3*flap-.4*exhaust)
      }
    })
    const intensity=unit((awake?.42+.1*Math.sin(time*7):0)+rise*.6+fold*.45+shield*.6+hit*.25)
    for(const [mat,color] of this.glows)mat.emissive.copy(color).lerp(purple,intensity*(mat.name==='Plume'?.36:1))
  }
}
