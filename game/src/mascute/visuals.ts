import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Material, Mesh, MeshBasicMaterial, Object3D, OctahedronGeometry, RingGeometry, SphereGeometry, Vector3 } from 'three'
import type { Arena } from '../world'
import { fireVeil } from './flame'
import { GhostAtmosphere } from './atmosphere'
import { Forms } from './forms'
import { ease, type Royal } from './config'
const purple=0xb774ff,gold=0xffd269,red=0xff5254,white=0xffdeff,tau=2*Math.PI
const fracture=[[-.70,.96,-.60],[-.30,.71,-.79],[-.45,.42,-.79],[.12,.28,-.81],[.36,.04,-.65],[.68,-.04,-.47]] as const
const dummy=new Object3D(),color=new Color(),v=new Vector3(),w=new Vector3()
const flat=(alpha=1)=>new MeshBasicMaterial({transparent:true,opacity:alpha,depthWrite:false,side:DoubleSide,toneMapped:false})
type Soul={p:Vector3;from:Vector3;to:Vector3;age:number;state:'orbit'|'rise'|'block'|'spend'|'off';}
const soul=():Soul=>({p:new Vector3(),from:new Vector3(),to:new Vector3(),age:0,state:'off'})
export type Shot={remainingM?:number;kind:'pellet'|'shell'|'wave'|'ring';p:Vector3;from:Vector3;to:Vector3;dir:Vector3;age:number;life:number;emp:boolean;hit:boolean;angle:number;radius:number}
export type Fire={p:Vector3;age:number}
type Chip={p:Vector3;v:Vector3;life:number;max:number;hex:number}
export class MascuteVisuals{
  readonly root=new Group()
  readonly pivot=new Group()
  readonly forms=new Forms()
  quality:'low'|'medium'|'high'='high'
  private atmosphere?:GhostAtmosphere
  private readonly fistSegments=96
  private readonly fistVertices=new Float32Array((this.fistSegments+1)*6)
  private readonly fistWave=new Mesh(new BufferGeometry(),flat())
  private readonly pool=new InstancedMesh(new OctahedronGeometry(1),flat(.72),520)
  private readonly rings=new InstancedMesh(new RingGeometry(.89,1,56).rotateX(-Math.PI/2),flat(.72),52)
  private readonly glow=new InstancedMesh(new SphereGeometry(1,9,7),flat(),110)
  private readonly fireArt=fireVeil()
  private readonly flames=new InstancedMesh(this.fireArt.geometry,this.fireArt.material,64)
  private readonly scorch=new InstancedMesh(new SphereGeometry(1,18,8),flat(.45),9)
  private readonly wisps=Array.from({length:12},soul)
  private readonly chips:Chip[]=Array.from({length:88},()=>({p:new Vector3(),v:new Vector3(),life:0,max:0,hex:white}))
  private readonly source:Vector3[]=[]
  private readonly dest:Record<Royal,Vector3[]>={fist:[],sword:[],gun:[]}
  private readonly slots:number[]=[]
  private readonly oldTip=new Vector3()
  private readonly crackA=new Vector3()
  private readonly crackB=new Vector3()
  private spinning=0
  constructor(private readonly ghost:Object3D){
    const indices:number[]=[]
    for(let i=0;i<this.fistSegments;i++)indices.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2)
    this.fistWave.geometry.setIndex(indices).setAttribute('position',new BufferAttribute(this.fistVertices,3).setUsage(DynamicDrawUsage))
    this.fistWave.frustumCulled=false;this.fistWave.renderOrder=13;this.root.add(this.fistWave)
    this.root.add(this.pivot,this.pool,this.glow,this.rings,this.flames,this.scorch);this.pivot.add(this.forms.root)
    for(const mesh of [this.pool,this.rings,this.glow,this.flames,this.scorch]){mesh.frustumCulled=false;mesh.count=0;mesh.instanceMatrix.setUsage(DynamicDrawUsage)}
    // Stable correspondences between real ghost vertices and real weapon surfaces.
    this.sample(ghost,this.source,true)
    for(const key of ['fist','gun','sword'] as const)this.sample(this.forms.models[key],this.dest[key],false)
    this.reset()
  }
  private sample(root:Object3D,dst:Vector3[],source:boolean){
    const surfaces:Mesh[]=[]
    root.traverse(o=>{if(o instanceof Mesh && o.geometry.attributes.position)surfaces.push(o)})
    root.updateWorldMatrix(true,true)
    for(let i=0;i<128;i++){
      const m=surfaces[(i*31)%surfaces.length],a=m.geometry.attributes.position
      const point=new Vector3().fromBufferAttribute(a,(i*1627+Math.floor(i/7)*257)%a.count)
      m.localToWorld(point);root.worldToLocal(point)
      if(source)point.multiplyScalar(1.07)
      dst.push(point)
    }
  }
  atmosphericFrame(dt:number){
    if(this.quality!=='low'&&!this.atmosphere){
      this.atmosphere=new GhostAtmosphere(this.ghost);this.root.add(this.atmosphere.root)
    }
    if(this.atmosphere){
      this.atmosphere.root.visible=this.quality!=='low'
      this.atmosphere.frame(dt)
    }
  }
  echo(position:Vector3,yaw:number){if(this.quality!=='low')this.atmosphere?.echo(position,yaw)}
  reset(){
    this.atmosphere?.reset()
    this.slots.length=0;for(const s of this.wisps)s.state='off'
    for(const c of this.chips)c.life=0
    this.spinning=0;this.begin();this.forms.pose(undefined,0,0)
  }
  begin(){this.fistWave.visible=false;this.pool.count=this.glow.count=this.rings.count=this.flames.count=this.scorch.count=0}
  private stamp(mesh:InstancedMesh,p:Vector3,x:number,y:number,z:number,hex:number,rx=0,ry=0,rz=0){
    if(mesh.count>=mesh.instanceMatrix.count)return
    dummy.position.copy(p);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(x,y,z);dummy.updateMatrix()
    mesh.setMatrixAt(mesh.count,dummy.matrix);mesh.setColorAt(mesh.count,color.setHex(hex));mesh.count++
    mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true
  }
  circle(p:Vector3,r:number,hex:number){
    v.copy(p);v.y+=.075;this.stamp(this.rings,v,r,1,r,hex)
  }
  fistRing(origin:Vector3,radius:number,halfWidth:number,hex:number,opacity:number,arena:Arena){
    const mesh=this.fistWave
    mesh.visible=true;mesh.material.color.setHex(hex);mesh.material.opacity=opacity
    for(let i=0;i<=this.fistSegments;i++){
      const a=i*tau/this.fistSegments,x=Math.cos(a),z=Math.sin(a)
      for(let side=0;side<2;side++){
        const r=Math.max(.025,radius+(side?halfWidth:-halfWidth))
        const px=origin.x+r*x,pz=origin.z+r*z,offset=i*6+side*3
        this.fistVertices[offset]=px;this.fistVertices[offset+1]=arena.height(px,pz)+.085;this.fistVertices[offset+2]=pz
      }
    }
    mesh.geometry.attributes.position.needsUpdate=true
  }
  line(a:Vector3,b:Vector3,width:number,hex:number){
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz)
    w.copy(a).lerp(b,.5)
    this.stamp(this.pool,w,width,width,len*.5,hex,-Math.atan2(dy,Math.hypot(dx,dz)),Math.atan2(dx,dz))
  }
  mark(p:Vector3,size:number,hex:number){this.stamp(this.glow,p,size,size,size,hex)}
  burst(p:Vector3,hex:number,count=18){
    for(const c of this.chips){
      if(c.life>0)continue
      c.p.copy(p);c.v.set(Math.random()-.5,.12+Math.random(),Math.random()-.5).multiplyScalar(3+Math.random()*4)
      c.hex=hex;c.life=c.max=.28+.38*Math.random()
      if(--count===0)break
    }
  }
  gain(n:number,at:Vector3){
    for(let i=0;i<n;i++){
      const s=this.wisps.find(x=>x.state==='off')??this.wisps.find(x=>x.state==='block'||x.state==='spend')
      if(!s)break
      s.state='rise';s.age=0;s.from.copy(at);s.from.y+=.12;s.p.copy(s.from)
      this.slots.push(this.wisps.indexOf(s))
    }
  }
  reserve(delay:number,target:Vector3){
    const i=this.slots.pop()
    if(i===undefined)return
    const s=this.wisps[i];s.from.copy(s.p);s.to.copy(target);s.state='spend';s.age=-delay
  }
  spend(target:Vector3,block:boolean){
    const index=this.slots.pop()
    if(index===undefined)return
    const s=this.wisps[index];s.from.copy(s.p);s.to.copy(target);s.state=block?'block':'spend';s.age=0
  }
  souls(dt:number,age:number,m:Vector3,rage:boolean,front:boolean){
    this.spinning+=dt*(rage?1.5:1)*1.22
    for(const [i,s] of this.wisps.entries()){
      if(s.state==='off')continue
      s.age+=dt
      const slot=this.slots.indexOf(i),a=this.spinning+tau*slot/Math.max(1,this.slots.length)
      if(slot>=0){
        s.to.set(m.x+Math.cos(a)*1.52,m.y+1.65+Math.sin(age*2.4+i)*.28,m.z+Math.sin(a)*(front?.51:1.24)+(front?.7:0))
        if(s.state==='rise'){
          s.p.lerpVectors(s.from,s.to,ease(s.age,0,.7));if(s.age>=.7)s.state='orbit'
        }else s.p.lerp(s.to,Math.min(1,dt*14))
      }else{
        s.p.lerpVectors(s.from,s.to,ease(s.age,0,.14))
        if(s.age>=.14){if(s.state==='block')this.burst(s.to,purple,16);s.state='off';continue}
      }
      this.stamp(this.glow,s.p,.15,.19,.15,0xa953e8)
      v.copy(s.p);v.z+=.069;this.stamp(this.pool,v,.075,.13,.075,white,0,a)
      v.copy(s.p);v.y+=.19;this.stamp(this.pool,v,.063,.15,.063,purple,0,0,.24*Math.sin(age*6+i))
    }
    for(const c of this.chips){
      if(c.life<=0)continue
      c.life-=dt;c.p.addScaledVector(c.v,dt);c.v.y-=6*dt
      const k=Math.max(0,c.life/c.max)
      this.stamp(this.pool,c.p,.039*k,.11*k,.065*k,c.hex,c.life*9,c.life*15)
    }
  }
  transform(id:Royal,t:number,build:number,broken=false,cracked=false){
    this.forms.pose(id,t,build,broken,cracked)
    if(cracked&&build>.66){
      const palm=this.forms.models.fist.children[1],a=this.crackA,b=this.crackB
      for(let i=1;i<fracture.length;i++){
        const [ax,ay,az]=fracture[i-1], [bx,by,bz]=fracture[i]
        palm.localToWorld(a.set(ax,ay,az))
        palm.localToWorld(b.set(bx,by,bz))
        this.line(a,b,.036,gold)
      }
    }
    if(id==='gun'&&build>.87){
      const barrel=this.forms.models.gun
      for(let i=0;i<3;i++){
        const a=t*4.3+i*tau/3;v.set(Math.cos(a)*.77,Math.sin(a)*.77,.25+i*.33)
        barrel.localToWorld(v);this.mark(v,.115,purple)
      }
    }
    if(build<=0||build>=1)return
    const form=this.forms.models[id],n=this.quality==='low'?44:this.quality==='medium'?82:128
    const spiral=Math.sin(Math.PI*build)
    for(let i=0;i<n;i++){
      v.copy(this.source[i]);this.pivot.localToWorld(v)
      w.copy(this.dest[id][i]);form.localToWorld(w);v.lerp(w,build)
      const a=i*2.4+t*8
      v.x+=spiral*Math.cos(a)*(.35+(i%7)*.12);v.z+=spiral*Math.sin(a)*.88;v.y+=spiral*Math.sin(i+t*5)*.68
      this.stamp(this.pool,v,.042,.080+spiral*.068,.042,i%4?purple:id==='sword'?gold:id==='gun'?red:white,t*5,a)
    }
  }
  trail(start:boolean){
    const {grip,tip}=this.forms
    if(!start)this.line(this.oldTip,tip,.17,gold)
    this.line(grip,tip,.079,white);this.oldTip.copy(tip)
    if(this.quality==='high')this.atmosphere?.refract(v.copy(grip).lerp(tip,.54),1.8,Math.atan2(tip.x-grip.x,tip.z-grip.z))
  }
  crack(p:Vector3,heading:number,len:number,hex:number){
    const a=this.crackA.copy(p);a.y+=.085
    for(let i=1;i<=6;i++){
      const b=this.crackB.copy(a),turn=heading+.34*Math.sin(i*8.3)
      b.x+=Math.sin(turn)*len/6;b.z+=Math.cos(turn)*len/6
      this.line(a,b,.076,hex);a.copy(b)
    }
  }
  hazards(shots:Shot[],fires:Fire[],age:number){
    this.fireArt.clock.value=age
    for(const s of shots){
      if(s.kind==='ring'){this.circle(s.p,Math.max(.1,s.radius),purple);if(this.quality==='high')this.atmosphere?.refract(s.p,Math.max(.1,s.radius));continue}
      if(s.kind==='shell')this.circle(s.to,1.0,red)
      if(s.kind==='wave'){
        this.stamp(this.pool,s.p,2.4,1.32,.23,gold,-.12,Math.atan2(s.dir.x,s.dir.z),-.38)
      }else{
        const k=s.kind==='shell'?.25:.16
        this.stamp(this.glow,s.p,k,k,k,s.kind==='shell'?red:purple)
        this.stamp(this.pool,s.p,k*.7,k*.7,k*1.6,white,0,s.angle)
      }
    }
    for(const f of fires){
      const fade=Math.min(1,(5-f.age)*4),r=2.2
      this.circle(f.p,r,red);this.stamp(this.scorch,f.p,r,.10,r,0x681137)
      for(let i=0;i<(this.quality==='low'?3:6);i++){
        const a=i*2.4,h=(.55+.38*Math.sin(age*7+i))*(1+2.7*(1-ease(f.age,0,.4)))*fade
        v.set(f.p.x+Math.cos(a)*1.32,f.p.y+h*.65,f.p.z+Math.sin(a)*1.32)
        this.stamp(this.flames,v,.82,1.50*h,.82,white,0,a+age*.22)
        if(i===0||i===3){v.y+=.22+Math.sin(age*3+i)*.12;this.stamp(this.pool,v,.087,.15,.087,0xf9a2fa,0,a)}
      }
    }
  }
  dispose(){
    const geos=new Set<Mesh['geometry']>(),mats=new Set<Material>()
    this.root.traverse(o=>{if(o instanceof Mesh){geos.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);if(o instanceof InstancedMesh)o.dispose()}})
    geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());this.root.removeFromParent()
  }
}
