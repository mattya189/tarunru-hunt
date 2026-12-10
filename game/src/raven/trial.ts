import { Color, ConeGeometry, DodecahedronGeometry, DynamicDrawUsage, Group, InstancedMesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three'
import type { Arena } from '../world'
import type { NormalAttack } from './config'

export const reverberation = { tell:.67, hitDamage:10, lock:3, beamTell:.50, featherTell:.46, cooldown:15, recovery:1.24 } as const
export const riposte = { tell:.47, window:.61, snap:.12, speed:39, range:18, radius:.35, damage:29, cooldown:12, missRecovery:1.30 } as const
type Site = { point:Vector3; yaw:number }
export function arrangeEyes(arena:Arena, anchor:Vector3, heading:number, boss:Vector3, imperial:boolean):Site[] {
  // Straight radial corridors stay anchored even after the hunter moves. If the original
  // ring crosses a boundary, use only legal parts of it instead of clamping eyes together.
  let best:Site[]=[]
  for (const radius of [9.4,8.4,7.4]) for (const turn of [0,.19,-.19,.38]) {
    const sites:(Site|undefined)[]=Array.from({length:8},(_,i)=>{
      const a=heading+turn+i*Math.PI/4
      const x=anchor.x+Math.sin(a)*radius,z=anchor.z+Math.cos(a)*radius
      if(arena.blocksGround(x,z,.78)||Math.hypot(x-boss.x,z-boss.z)<2.1) return
      const endX=anchor.x+Math.sin(a)*2.5,endZ=anchor.z+Math.cos(a)*2.5
      if(arena.blocksGround(endX,endZ,.42)) return
      const point=new Vector3(x,arena.height(x,z),z)
      const yaw=Math.atan2(anchor.x-x,anchor.z-z)+(i%2 ? .09 : -.09)
      return {point,yaw}
    })
    let order:Site[]
    if(imperial){
      const pairs:Site[]=[]
      for(const i of [0,2,1,3]) if(sites[i]&&sites[i+4])pairs.push(sites[i]!,sites[i+4]!)
      // When standing next to a field edge, opposite sites can be impossible.
      // Single staggered eyes are safer than inventing a pair at the same location.
      order=pairs.length>=4 ? pairs : sites.filter((s):s is Site=>!!s)
    } else order=sites.filter((s):s is Site=>!!s)
    if(order.length>best.length)best=order
    if(best.length===8) return best
  }
  return best
}

export type Read = { radial:number;lateral:number;retreat:number;direction:number;offense:number }
export function ravenPriority(id:NormalAttack, read:Read, range:number, rear:number, last?:NormalAttack) {
  const repeat=id===last?-13:0
  switch(id){
    case 'laser':return repeat+read.retreat*6.2-Math.abs(read.lateral)*2.2
    case 'feathers':return repeat+Math.abs(read.lateral)*5.1+Math.abs(read.direction)*8
    case 'charge':return repeat+read.radial*2.7-(Math.abs(read.lateral)>2.6?14:0)
    case 'marks':return repeat+(range>6&&Math.abs(read.lateral)<1.2&&Math.abs(read.radial)<1.1?15:0)
    case 'spin':return repeat+rear*19
    default:return repeat
  }
}
type Shard={x:number;y:number;z:number;vx:number;vy:number;vz:number;age:number;life:number;size:number;phase:number}

export class RavenTrialVisual {
  readonly root=new Group()
  private readonly transform=new Object3D()
  private readonly color=new Color()
  private readonly chips=new InstancedMesh(new DodecahedronGeometry(1,0),new MeshStandardMaterial({color:0xffffff,roughness:.68}),52)
  private readonly feather=new InstancedMesh(new ConeGeometry(1,1,5),new MeshStandardMaterial({color:0x220c39,emissive:0x572c9f,emissiveIntensity:1.35,roughness:.28}),5)
  private readonly shards:Shard[]=Array.from({length:52},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,age:0,life:0,size:0,phase:0}))
  private dir = new Vector3()
  private readonly up=new Vector3(0,1,0)
  constructor(){
    for(const m of [this.chips,this.feather]){m.instanceMatrix.setUsage(DynamicDrawUsage);m.frustumCulled=false;m.count=0}
    this.root.add(this.chips,this.feather)
  }
  stomp(p:Vector3,yaw:number,arena:Arena,high=true){
    const count=high?52:26
    for(let i=0;i<count;i++){
      const s=this.shards[i],left=i%2===0,a=yaw+(left?-.76:.76)
      const angle=a+(Math.sin(i*7.751)*1.17),r=.63+(i%5)*.21,v=1.4+Math.abs(Math.sin(i*31))*(i%5===0?3.1:5.6)
      s.x=p.x+Math.sin(a)*r;s.z=p.z+Math.cos(a)*r;s.y=arena.height(s.x,s.z)+.06
      s.vx=Math.sin(angle)*v;s.vz=Math.cos(angle)*v;s.vy=.4+(i%9)*.37
      s.age=0;s.life=.36+(i%7)*.097;s.size=i%5===0?.14:.025+(i%8)*.011;s.phase=i*2.39
    }
  }
  bolt(p:Vector3,yaw:number,charge:number){
    const dir=this.dir.set(Math.sin(yaw),0,Math.cos(yaw)),t=this.transform
    for(let i=0;i<5;i++){
      t.position.copy(p).addScaledVector(dir,-i*.42)
      t.quaternion.setFromUnitVectors(this.up,dir)
      t.scale.set(.135*charge*(1-i*.135),(1.52-i*.21)*charge,.125*charge*(1-i*.135))
      t.updateMatrix()
      this.feather.setMatrixAt(i,t.matrix)
    }
    this.feather.count=5;this.feather.instanceMatrix.needsUpdate=true
  }
  flyFan(i:number,p:Vector3,yaw:number,visible:boolean){
    const t=this.transform
    t.position.copy(p);t.quaternion.setFromUnitVectors(this.up,this.dir.set(Math.sin(yaw),0,Math.cos(yaw)))
    t.scale.set(visible?.10:0,visible?.82:0,visible?.10:0);t.updateMatrix()
    this.feather.setMatrixAt(i,t.matrix);this.feather.count=5;this.feather.instanceMatrix.needsUpdate=true
  }
  clearBolt(){this.feather.count=0}
  step(dt:number,arena:Arena){
    let n=0
    const t=this.transform
    for(const s of this.shards){
      s.age+=dt
      if(s.age>=s.life)continue
      const x=s.x+s.vx*s.age,z=s.z+s.vz*s.age
      if(arena.edgeDistance(x,z)<.1)continue
      const a=Math.max(arena.height(x,z)+.033,s.y+s.vy*s.age-8.5*s.age*s.age)
      const scale=s.size*Math.max(.12,1-Math.pow(s.age/s.life,3))
      t.position.set(x,a,z);t.rotation.set(s.phase+s.age*12,s.phase*.74+s.age*8,s.phase*.45+s.age*6)
      t.scale.set(scale*1.5,scale*.58,scale);t.updateMatrix()
      this.chips.setMatrixAt(n,t.matrix)
      this.chips.setColorAt(n++,this.color.setHex(s.size>.13?0x6a5141:s.phase%2>1?0xcead85:0x544645))
    }
    this.chips.count=n
    if(n){this.chips.instanceMatrix.needsUpdate=true;if(this.chips.instanceColor)this.chips.instanceColor.needsUpdate=true}
  }
  reset(){for(const s of this.shards)s.life=0;this.chips.count=0;this.clearBolt()}
}

// Runtime additive articulation: the model/GLB and mesh indices do not change.
export class RavenArticulation {
  private readonly joints:{node:Object3D;base:Quaternion;kind:string;active:boolean}[]
  constructor(root:Object3D){
    const joints:RavenArticulation['joints']=[]
    for(const kind of ['Hull','SupportL','SupportR','ShieldL','ShieldR','ArmL','ArmR','Wing','Portrait']){
      const node=root.getObjectByName(kind)
      if(node)joints.push({node,base:new Quaternion(),kind,active:false})
    }
    this.joints=joints
  }
  clear(){for(const j of this.joints)if(j.active){j.node.quaternion.copy(j.base);j.active=false}}
  apply(body:number,legs:number,wing:number,recoil:number,side:number){
    for(const j of this.joints){
      const {node,kind}=j
      j.base.copy(node.quaternion);j.active=true
      if(kind==='Hull'){node.rotateX(body);node.rotateZ(recoil*.055)}
      else if(kind.startsWith('Support')){node.rotateX(legs*(kind.endsWith('L')?.86:1));node.rotateZ((kind.endsWith('L')?-1:1)*legs*.27)}
      else if(kind==='Wing'){node.rotateZ(side*wing);node.rotateY(wing*.29+recoil*.3)}
      else if(kind.startsWith('Shield')){node.rotateY((kind.endsWith('L')?-1:1)*(wing*.29+recoil*.11))}
      else if(kind.startsWith('Arm'))node.rotateX(-body*.7+recoil*.33)
      else node.rotateX(-body*.36+recoil*.16)
    }
  }
}
