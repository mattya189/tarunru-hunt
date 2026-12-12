import { Color, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three'
import type { MonsterModel } from '../monster-model'
import { clamp, wrap } from '../math'
import { colors, moves, tau } from './config'
import type { Cast } from './geometry'

const ease=(x:number)=>{x=clamp(x,0,1);return x*x*(3-2*x)}
const ax=new Vector3(),bx=new Vector3(),pivot=new Vector3(),world=new Quaternion(),align=new Quaternion(),inverse=new Quaternion()
function aimJoint(joint:Object3D, end:Object3D, target:Vector3){
  joint.getWorldPosition(pivot);end.getWorldPosition(ax).sub(pivot);bx.subVectors(target,pivot)
  if(ax.lengthSq()<1e-8||bx.lengthSq()<1e-8)return
  align.setFromUnitVectors(ax.normalize(),bx.normalize())
  joint.parent!.getWorldQuaternion(world)
  joint.quaternion.premultiply(inverse.copy(world).invert().multiply(align).multiply(world))
}
export class TreatyRig {
  private nodes=new Map<string,Object3D>()
  private saved:{n:Object3D;q:Quaternion;p:Vector3}[]=[]
  private feet=Array.from({length:3},()=>({anchor:new Vector3(),from:new Vector3(),to:new Vector3(),progress:1}))
  private glows:MeshStandardMaterial[]=[]
  private initialized=false
  private bodyYaw=0
  private drift=0
  private previousSpeed=0
  private previousSeat=0
  private step=0
  private color=new Color(colors[0])
  private targetColor=new Color()
  private goal=new Vector3()
  private ideal=new Vector3()
  private socket=new Vector3()
  private socketGoal=new Vector3()
  private prevPos=new Vector3()
  private velocity=new Vector3()
  constructor(private model:MonsterModel,private floor:(x:number,z:number)=>number){
    const mats=new Set<MeshStandardMaterial>()
    model.root.traverse(n=>{
      if(n.type==='Bone'){this.nodes.set(n.name,n);this.saved.push({n,q:n.quaternion.clone(),p:n.position.clone()})}
      if(n instanceof Mesh)for(const mat of Array.isArray(n.material)?n.material:[n.material])
        if(mat instanceof MeshStandardMaterial && /^(Core|Window|Fissure|Lens)/.test(mat.name))mats.add(mat)
    });this.glows=[...mats]
  }
  reset(){this.restore();this.initialized=false;this.step=this.bodyYaw=this.drift=this.previousSpeed=this.previousSeat=0;this.color.setHex(colors[0]);for(const f of this.feet)f.progress=1}
  private restore(){for(const s of this.saved){s.n.quaternion.copy(s.q);s.n.position.copy(s.p)}}
  private n(name:string){return this.nodes.get(name)!}
  foot(i:number){return this.n('Talon'+i).getWorldPosition(new Vector3())}
  pose(dt:number,age:number,face:number,heading:number,seat:number,c:Cast|undefined,phase:number,hit:number,dead=0){
    this.restore()
    const root=this.model.root, pos=root.position
    if(!this.initialized)this.prevPos.copy(pos)
    this.velocity.subVectors(pos,this.prevPos).multiplyScalar(1/Math.max(.001,dt))
    this.prevPos.copy(pos)
    const speed=this.velocity.length()
    this.drift+=(clamp(this.previousSpeed-speed,-8,8)*.035-this.drift)*Math.min(1,dt*10)
    this.previousSpeed=speed
    const id=c?.id,t=c?.time??0,spec=id?moves[id]:undefined,w=spec?.wind??1
    const wind=c?ease(t/w):0,after=t-w,active=spec?.active??0
    const release=c?1-ease((after-active)/(spec!.rest*.85)):0
    const charge=wind*release,impact=c&&after>=0?Math.exp(-after*7):0
    const collapse=id==='treaty'&&after>0?ease(after/.18)*(1-ease((after-active-3)/.5)):0
    const walk=speed>.16
    const motion=dead?'defeat':id==='treaty'?'special':id==='orbs'||id==='fans'?'roar':walk?'walk':'idle'
    const progress=dead|| (motion==='special'?clamp(t/2.5,0,1):motion==='roar'?clamp(t/(w+.2),0,1):undefined)
    this.model.animate(motion,dt,progress,()=>{
      for(const s of this.saved){s.q.copy(s.n.quaternion);s.p.copy(s.n.position)}
      const pelvis=this.n('Pelvis'),chest=this.n('ThoraxYaw')
      const look=wrap(heading-root.rotation.y)
      this.bodyYaw+=clamp(wrap(look-this.bodyYaw),-dt*3.5,dt*3.5)
      let spin=0
      if(id==='spin')spin=after<0?-.36*wind*(1-ease((after+.12)/.12)):tau*clamp(after/active,0,1)
      if(id==='treaty')spin=tau*2*ease((t-1.35)/1.15)
      chest.rotation.y=this.bodyYaw-seat*tau/3+spin
      chest.rotation.x+=(id==='beam'?.19*charge-.42*impact:id==='rush'?.27*charge:face===0?.045*charge:.10*charge)+collapse*.42+dead*.56+hit*.14
      pelvis.position.y-=.18*impact+.52*collapse+.17*(id==='rush'?charge:0)+dead*.68
      pelvis.rotation.x+=this.drift+Math.sin(age*35)*hit*.025
      const turning=Math.min(1,Math.abs(wrap((seat-this.previousSeat)*tau/3))/Math.max(dt,.001))
      this.previousSeat=seat
      if(id==='veto'){
        // Lift the core between three planted feet, then drive the carriage down.
        const drop=ease((after+.15)/.15)
        pelvis.position.y+=.24*ease(t/.68)*(1-drop)-.39*drop*(1-ease(after/.42))
        chest.rotation.x+=.19*charge
        chest.rotation.y-=.24*charge*(1-drop)
      }
      const tremble=turning*(phase===1?.03:.06)+(phase===3?.018:0)+hit*.05+(id==='treaty'?charge*.095:0)
      const open=(id==='beam'||id==='veto'||id==='treaty'?1:id==='wave'||id==='orbs'?.55:.28)*charge+collapse*.9
      for(let i=0;i<3;i++){
        const faceNode=['Peace','Hawk','Neutral'][i],live=i===face||id==='veto'||id==='orbs'||id==='fans'||id==='treaty'
        const delay=id==='orbs'?i*.12:0
        this.n('Face'+faceNode).rotation.x+=(i===0?.14:i===1?-.18:.03)*(live?charge:.08)+tremble*Math.sin(age*28+i)
        this.n('Jaw'+faceNode).rotation.x+=(live?1:.12)*(i===1?.84:i===2?.58:.30)*ease((t-delay)/w)*release*(id==='seals'?0:1)
        for(const sign of [-1,1]){
          this.n('ChestDoor'+i+(sign<0?'L':'R')).rotation.y+=sign*(open*.98+tremble*Math.cos(age*24+i))
          this.n('MaskPetal'+i+sign).rotation.z+=sign*(.25*charge+tremble*Math.sin(age*36))
          this.n('Eye'+i+sign).rotation.y+=clamp(wrap(look-this.bodyYaw),-.3,.3)
          this.n('Hair'+i+sign).rotation.x+=speed*.035+Math.sin(age*12-i)*impact*.34
          this.n('Coattail'+i+sign).rotation.z+=sign*(speed*.027+Math.sin(age*9-i)*impact*.28+(id==='spin'?charge*.55:0))
        }
      }
      const lifts=[0,0,0]
      if(c&&(id==='stomp'||id==='march'))for(let j=0;j<(id==='march'?3:1);j++){
        const u=t-w-j*.5
        lifts[c.order[j]]=u<-.12?ease((u+.68)/.56):1-ease((u+.12)/.12)
        const i=c.order[j],a=i*tau/3
        pelvis.position.x-=Math.sin(a)*lifts[i]*.22;pelvis.position.z-=Math.cos(a)*lifts[i]*.22
        if(u>=0)pelvis.position.y-=.18*Math.exp(-u*12)
      }
      // Swing only one support at a time. Stance targets stay in world coordinates.
      let moving=this.feet.some(f=>f.progress<1)
      const first=this.step
      for(let k=0;k<3;k++){
        const i=(first+k)%3,f=this.feet[i],angle=root.rotation.y+i*tau/3
        const radius=2.92*this.model.data.scale
        this.ideal.set(pos.x+Math.sin(angle)*radius,pos.y,pos.z+Math.cos(angle)*radius)
        if(!this.initialized){f.anchor.copy(this.ideal);f.to.copy(this.ideal)}
        if(!moving&&(!c||id==='rush')&&f.anchor.distanceToSquared(this.ideal)>.38){
          f.from.copy(f.anchor);f.to.copy(this.ideal).addScaledVector(this.velocity,.15);f.progress=0;moving=true
        }
        if(f.progress<1){
          f.progress=Math.min(1,f.progress+dt*(speed>7?9:5.5));f.anchor.lerpVectors(f.from,f.to,ease(f.progress))
          if(f.progress===1)this.step=(i+1)%3
        }
        this.goal.copy(f.anchor)
        if(c&&(id==='stomp'||id==='march'))this.goal.copy(c.feet[i])
        const lift=Math.sin(Math.PI*f.progress)*.56+lifts[i]*1.38
        this.goal.y=this.floor(this.goal.x,this.goal.z)+.2375+lift
        const hip=this.n('Hip'+i),knee=this.n('Knee'+i),ankle=this.n('Ankle'+i),toe=this.n('Talon'+i)
        knee.rotation.x-=lifts[i]*.45;ankle.rotation.x+=lifts[i]*.70
        for(let n=0;n<3;n++){aimJoint(knee,toe,this.goal);aimJoint(hip,toe,this.goal)}
        // The hip has a translating carriage in the supplied walk clip. Use the
        // remaining slide of that carriage when the folded links reach full extension.
        const mount=hip.parent!
        mount.worldToLocal(toe.getWorldPosition(this.socket))
        mount.worldToLocal(this.socketGoal.copy(this.goal))
        hip.position.add(this.socketGoal.sub(this.socket))
        toe.parent!.getWorldQuaternion(world)
        const plantedYaw=angle
        align.setFromAxisAngle(bx.set(0,1,0),plantedYaw)
        toe.quaternion.copy(world.invert().multiply(align))
        toe.rotateX(-lift*.24)
        for(let j=0;j<4;j++)this.n('Claw'+i+j).rotation.y+=(j-1.5)*.17*(lifts[i]+charge*.3)
      }
      this.initialized=true
      const core=this.n('EquilibriumCore');core.scale.setScalar(1+.032*Math.sin(age*(phase===3?10:4))+.055*charge+.045*turning+(phase===3?.026*Math.sin(age*6.31+Math.sin(age*3)):0))
      this.targetColor.setHex(id==='treaty'&&after<0?colors[Math.floor(t*4)%3]:colors[face])
      this.color.lerp(this.targetColor,1-Math.exp(-dt*5))
      for(const mat of this.glows){mat.emissive.copy(this.color).lerp(this.targetColor.setRGB(1,1,1),id==='beam'||id==='veto'||id==='treaty'?charge*.72:0);mat.emissiveIntensity=(.65+charge*1.8+.23*Math.sin(age*5))*(1-collapse*.88)*(1-dead*.85)}
    })
  }
}
