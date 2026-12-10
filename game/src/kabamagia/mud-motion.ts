import { BufferGeometry, Color, DodecahedronGeometry, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Vector3, DoubleSide } from 'three'
import type { Arena } from '../world'

export const sweepInner = 1.85
export const sweepOuter = 7
export const sweepHalf = Math.PI * 75 / 360
const segments = 24
const wrap = (a:number) => Math.atan2(Math.sin(a), Math.cos(a))
export function inMudFan(x:number,z:number,cx:number,cz:number,yaw:number,inner:number,outer:number,pad=0) {
  const dx=x-cx,dz=z-cz,r=Math.hypot(dx,dz)
  return r >= inner-pad && r <= outer+pad && Math.abs(wrap(Math.atan2(dx,dz)-yaw)) <= sweepHalf+pad/Math.max(r, .5)
}

type Drop = { age:number, life:number, x:number, z:number, y:number, vx:number, vz:number, vy:number, size:number, ground:number, tint:number, spin:number }
export class MudMotion {
  readonly root = new Group()
  private readonly transform = new Object3D()
  private readonly color = new Color()
  private readonly dirt = new DodecahedronGeometry(1,0)
  private readonly wet = new MeshStandardMaterial({color:0xffffff,roughness:.32, metalness:0})
  private readonly bodies = new InstancedMesh(this.dirt,this.wet,84)
  private readonly drops:Drop[] = Array.from({length:60},()=>({age:0,life:0,x:0,z:0,y:0,vx:0,vz:0,vy:0,size:0,ground:0,tint:0,spin:0}))
  private readonly panes = [
    this.band(0xce4a29,.23), this.band(0xffad62,.92), this.band(0xef7847,.94), this.band(0x6b3422,.76),
  ]
  private route?:{x:number,z:number,yaw:number,arena:Arena}
  private next = 0
  constructor() {
    this.bodies.instanceMatrix.setUsage(DynamicDrawUsage)
    this.bodies.frustumCulled = false
    this.bodies.count = 0
    this.root.add(this.bodies,...this.panes)
  }
  private band(color:number,opacity:number) {
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(new Float32Array((segments+1)*6),3).setUsage(DynamicDrawUsage))
    const indices:number[]=[]
    for(let i=0;i<segments;i++) {const k=i*2; indices.push(k,k+1,k+2,k+1,k+3,k+2)}
    geo.setIndex(indices)
    const m = new Mesh(geo,new MeshBasicMaterial({color,opacity,transparent:true,side:DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}))
    m.frustumCulled=false
    m.visible=false
    return m
  }
  private set(i:number,r0:number,r1:number,from=-sweepHalf,to=sweepHalf,ripple=0) {
    if(!this.route) return
    const {x,z,yaw,arena}=this.route
    const m=this.panes[i], p=m.geometry.getAttribute('position')
    for(let j=0;j<=segments;j++) {
      const a=yaw+from+(to-from)*j/segments
      for (let k=0;k<2;k++) {
        const r=k?r1:r0, xx=x+Math.sin(a)*r,zz=z+Math.cos(a)*r
        p.setXYZ(j*2+k,xx,arena.height(xx,zz)+.075+i*.012+(k?ripple*(.57+.43*Math.sin(j*.7)):0),zz)
      }
    }
    p.needsUpdate=true
    m.visible=true
  }
  aim(x:number,z:number,yaw:number,arena:Arena) {
    this.route={x,z,yaw,arena}
    this.set(0,sweepInner,sweepOuter)
    this.set(1,sweepOuter-.095,sweepOuter)
    this.set(2,sweepInner,sweepInner+.085)
  }
  prime(t:number) {
    this.panes[0].material.opacity=.14+.12*t+.045*Math.sin(t*24)
    this.panes[2].material.opacity=.75+.19*Math.sin(t*16)
  }
  moving(r:number) {
    for(let i=0;i<3;i++) this.panes[i].visible=false
    if(this.route) this.set(3,Math.max(sweepInner,r-.73),r,-sweepHalf,sweepHalf,.19)
  }
  end() { for(const m of this.panes) m.visible=false; this.route=undefined }
  splash(x:number,y:number,z:number,yaw:number,energy:number,floor:(x:number,z:number)=>number,count=14,forward=false) {
    for(let j=0;j<count;j++) {
      const n=this.next++,s=this.drops[n%this.drops.length]
      const rand=(f:number)=>.5+.5*Math.sin(n*f+1.73)
      const angle=yaw+(rand(2.39996)-.5)*(forward?1.95:6.28318)
      const small=(j%4)!==0, v=(1.25+rand(3.555)*3.2)*energy*(small?1.14:.72)
      s.x=x;s.z=z;s.y=y+.06;s.vx=Math.sin(angle)*v;s.vz=Math.cos(angle)*v
      s.vy=(1.45+rand(1.829)*4)*energy*(small?1:.63)
      s.age=0;s.life=.46+rand(.872)*.43;s.size=(small?.036+rand(4.71)*.052:.112+rand(1.111)*.108)*energy
      const landing=(s.vy+Math.sqrt(s.vy*s.vy+38*.16))/19
      s.ground=floor(x+s.vx*landing,z+s.vz*landing)
      s.tint=small?(j%3===0?0xb07550:0x845337):0x573524;s.spin=n*1.788
    }
  }
  step(dt:number,floor:(x:number,z:number)=>number) {
    let count=0
    const r=this.route
    if(r&&this.panes[3].visible) {
      // A rolling, coherent lip in front; the ballistic droplets are cosmetic only.
      const p=this.panes[3].geometry.getAttribute('position')
      for(let i=0;i<24;i++) {
        const k=Math.floor(i*(segments-1)/23)*2+1
        const x=p.getX(k),z=p.getZ(k),y=floor(x,z), f=.5+.5*Math.sin(i*2.31+p.getY(k)*8)
        this.put(count++,x,y+.11+f*.1,z,.18+f*.11,.13+f*.18,.31,r.yaw+i*.04,i%3===0?0x935d3d:0x613a27)
      }
    }
    for(const s of this.drops) {
      s.age+=dt
      if(s.age>=s.life) continue
      const t=s.age,x=s.x+s.vx*t,z=s.z+s.vz*t
      const y=s.y+s.vy*t-9.5*t*t
      const land=Math.max(s.ground-.06,floor(x,z))
      const fade=Math.max(.08,1-Math.pow(t/s.life,4))
      this.put(count++,x,Math.max(y,land+.027),z,s.size*(y>land?1:1.45)*fade,s.size*(y>land?.99:.18)*fade,s.size*1.32*fade,s.spin+t*6,s.tint)
    }
    this.bodies.count=count
    if(count) {this.bodies.instanceMatrix.needsUpdate=true;if(this.bodies.instanceColor)this.bodies.instanceColor.needsUpdate=true}
  }
  private put(i:number,x:number,y:number,z:number,sx:number,sy:number,sz:number,yaw:number,tint:number) {
    const o=this.transform
    o.position.set(x,y,z)
    o.rotation.set(sy>sx?yaw*.37:0,yaw,sy>sx?yaw*.47:0)
    o.scale.set(sx,sy,sz)
    o.updateMatrix()
    this.bodies.setMatrixAt(i,o.matrix)
    this.bodies.setColorAt(i,this.color.setHex(tint))
  }
  reset() { this.end(); this.bodies.count=0; for(const s of this.drops) {s.age=0;s.life=0} }
}
