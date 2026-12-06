import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Vector3 } from 'three'
import type { Branch } from './combat'

function cutout(vertices:number[],indices:number[]) {
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  return geometry
}
const feather=cutout([0,0,0, -.14,.18,0, -.09,.45,0, .08,.75,0, .11,.32,0], [0,1,2,0,2,4,2,3,4])
const cloak=cutout([0,.12,0,-.40,.05,0,-.26,1.05,0,-.16,1.72,0,0,1.99,0,.17,1.72,0,.26,1.05,0,.4,.05,0],
  [0,1,2,0,2,6,2,3,5,3,4,5,2,5,6,0,6,7])
const shapes={soul:new SphereGeometry(.075,6,4),seal:new RingGeometry(.83,1,6),ring:new RingGeometry(.92,1,32),feather,cloak}
type Shape=keyof typeof shapes
type Mote={mesh:Mesh<BufferGeometry,MeshBasicMaterial>;from:Vector3;delta:Vector3;life:number;duration:number;kind:Shape;size:number;spin:number;alpha:number;absorb:boolean}
export class ReaperEffects {
  readonly root=new Group()
  private slots:Mote[]=[]
  private active=0
  private serial=0
  constructor() {
    for(const [kind,count] of [['soul',14],['seal',4],['ring',5],['feather',7],['cloak',4]] as const) {
      for(let i=0;i<count;i++) {
        const mesh=new Mesh(shapes[kind],new MeshBasicMaterial({transparent:true,side:DoubleSide,depthWrite:false,toneMapped:false}))
        mesh.visible=false
        this.root.add(mesh)
        this.slots.push({mesh,kind,life:0,duration:0,size:1,spin:0,alpha:1,absorb:false,from:new Vector3(),delta:new Vector3()})
      }
    }
  }
  private spawn(kind:Shape,p:Vector3,color:number,size:number,seconds:number) {
    const m=this.slots.find(slot=>slot.kind===kind && slot.life===0)
    if(!m) return
    this.active++
    this.serial++
    m.life=m.duration=seconds
    m.from.copy(p);m.delta.setScalar(0);m.absorb=false;m.spin=0;m.alpha=.82;m.size=size
    m.mesh.position.copy(p);m.mesh.rotation.set(0,0,0);m.mesh.scale.setScalar(size)
    m.mesh.visible=true;m.mesh.material.color.setHex(color);m.mesh.material.opacity=m.alpha
    return m
  }
  gather(move:Branch,p:Vector3,a:Vector3,b:Vector3,phase:number) {
    const blood=move==='bloodArc'
    const m=this.spawn('soul',a,blood?0xbb183e:0xb36dff,.74,.14)
    if(!m) return
    if(blood) {m.from.copy(p);m.from.y+=1.38}
    else {m.from.x+=.62*Math.cos(phase*9);m.from.y+=.3;m.from.z+=.62*Math.sin(phase*9)}
    m.delta.copy(a).lerp(b,phase).sub(m.from)
    m.absorb=true
  }
  echo(p:Vector3,yaw:number) {
    const m=this.spawn('cloak',p,0x482055,1,.23)
    if(m) { m.mesh.rotation.y=yaw;m.alpha=.40 }
  }
  impact(move:Branch,p:Vector3,player:Vector3,stacks:number,limit:number) {
    if(move==='pin'||move==='pursuit') {
      for(let i=0;i<2;i++) {
        const m=this.spawn('seal',p,i?0xf2acff:0x9944ef,i?.34:.5,.40)
        if(m) {m.mesh.rotation.y=Math.atan2(player.x-p.x,player.z-p.z);m.spin=i?-3:3}
      }
    }
    if(move==='burial'||move==='underworld'||move==='bloodArc') {
      const m=this.spawn('ring',p,move==='bloodArc'?0xaa153b:0xd84a9f,move==='burial'?.65+stacks*.23:1,.36)
      if(m) m.mesh.rotation.x=-1.12
    }
    if(move!=='underworld' && move!=='burial' && move!=='bloodArc') return
    const count=Math.min(limit,move==='burial'?3+2*stacks:move==='bloodArc'?4:13)
    for(let i=0;i<count;i++) {
      const angle=(i+this.serial)*2.39996
      const absorb=move==='burial'||move==='underworld'&&i%2===0
      const kind=move==='underworld'&&!absorb?'feather':'soul'
      const m=this.spawn(kind,p,kind==='feather'?0x29182f:move==='bloodArc'?(i%2?0x66142f:0xda1e43):0xce80ff,kind==='feather'?.6:1,.36+(i%4)*.07)
      if(!m) continue
      m.absorb=absorb;m.spin=Math.sin(angle)*5
      if(absorb) {
        m.from.x+=Math.cos(angle)*.40;m.from.z+=Math.sin(angle)*.40
        m.delta.copy(player).sub(m.from);m.delta.y+=1.38
      } else m.delta.set(Math.sin(angle)*1.8,.35+Math.abs(Math.cos(angle)),Math.cos(angle)*1.8)
    }
  }
  update(dt:number) {
    if(!this.active) return
    for(const m of this.slots) {
      if(!m.life) continue
      m.life=Math.max(0,m.life-dt)
      if(!m.life) {m.mesh.visible=false;this.active--;continue}
      const t=1-m.life/m.duration
      m.mesh.position.copy(m.from).addScaledVector(m.delta,m.absorb?t*t:t)
      if(m.kind==='soul' || m.kind==='feather') m.mesh.position.y+=Math.sin(t*Math.PI)*.46
      m.mesh.rotation.z+=m.spin*dt
      m.mesh.scale.setScalar(m.size*(m.kind==='ring'||m.kind==='seal'?.44+t*1.75:1-t*.36))
      m.mesh.material.opacity=m.alpha*(1-t*t)
    }
  }
  clear() { for(const s of this.slots){s.life=0;s.mesh.visible=false} this.active=0 }
}
