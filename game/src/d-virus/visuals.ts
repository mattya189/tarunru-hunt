import { BufferAttribute,BufferGeometry,Color,DoubleSide,Group,LineBasicMaterial,LineSegments,Mesh,
  MeshBasicMaterial,MeshStandardMaterial,OctahedronGeometry,Points,PointsMaterial,RingGeometry,
  Vector3 } from 'three'
import { clamp } from '../math'
import type { Virus } from './runtime'

/** Local-position shadings follow the authored morphs. No texture copies, targets or colliders. */
export class VirusVisuals {
  readonly root=new Group()
  private readonly heat={value:0}
  private readonly tint={value:new Color()}
  private readonly heart=new Group()
  private readonly gem=new Mesh(new OctahedronGeometry(.26),new MeshBasicMaterial({
    color:0xf6bcff,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
  }))
  private readonly shell=new Mesh(new OctahedronGeometry(.4),new MeshBasicMaterial({
    color:0xbd4dff,wireframe:true,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
  }))
  private readonly motes=new Points(new BufferGeometry(),new PointsMaterial({size:.075,color:0x5e167e,transparent:true,opacity:.87,depthWrite:false}))
  private readonly fissures=new LineSegments(new BufferGeometry(),new LineBasicMaterial({
    color:0xe284ff,transparent:true,depthWrite:false,toneMapped:false,
  }))
  private readonly arcs=[0,1].map(()=>new Mesh(new RingGeometry(.86,1,64),new MeshBasicMaterial({
    color:0xe795ff,transparent:true,depthWrite:false,side:DoubleSide,toneMapped:false,
  })))
  private radius=0
  private waveAt=-Infinity
  private burstAt=-Infinity
  private pulse=0
  private inflate=0
  private tremor=0

  constructor(private source:Mesh,private height:(x:number,z:number)=>number,glow:number,
    private morph:{inflate:number;bend:number;center:number}){
    const material=this.source.material as MeshStandardMaterial
    this.tint.value.setHex(glow)
    material.customProgramCacheKey=()=> 'infected-veins-v1'
    material.onBeforeCompile=shader=>{
      shader.uniforms.dHeat=this.heat
      shader.uniforms.dTint=this.tint
      shader.vertexShader='varying vec3 dLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndLocal=position;')
      shader.fragmentShader='varying vec3 dLocal; uniform float dHeat; uniform vec3 dTint;\n'+shader.fragmentShader
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          if(dHeat>0.0){
            vec3 p=dLocal*vec3(9.,6.,8.);
            float branch=sin(p.x+sin(p.y*1.7)+.25*sin(4.*p.z+p.y*3.));
            float capillary=sin(p.y*1.8+p.z+branch*1.3);
            float vein=1.-smoothstep(.016,.125,min(abs(branch),abs(capillary)*2.4));
            diffuseColor.rgb=diffuseColor.rgb*vec3(.32,.16,.42)+vec3(.019,.002,.032);
            totalEmissiveRadiance+=dTint*dHeat*(.05+vein*.83);
          }`)
    }
    material.needsUpdate=true
    this.motes.geometry.setAttribute('position',new BufferAttribute(new Float32Array(32*3),3))
    this.fissures.geometry.setAttribute('position',new BufferAttribute(new Float32Array(16*16*6),3))
    this.motes.frustumCulled=this.fissures.frustumCulled=false
    this.gem.renderOrder=7;this.shell.renderOrder=8
    this.heart.add(this.gem,this.shell)
    this.root.add(this.heart,this.motes,this.fissures,...this.arcs)
    this.reset()
  }
  reset(){this.quench();this.pulse=0}
  restorePose(){
    const shape=this.source.morphTargetInfluences!
    shape[this.morph.inflate]-=this.inflate;shape[this.morph.bend]-=this.tremor
    this.inflate=this.tremor=0
  }
  quench(){
    this.restorePose()
    this.heat.value=0
    this.root.visible=false
    this.waveAt=this.burstAt=-Infinity
  }
  wave(p:Vector3,yaw:number,r:number,half:number,both:boolean,now:number){
    this.waveAt=now;this.radius=r
    for(let i=0;i<2;i++){
      const arc=this.arcs[i]
      arc.visible=i===0||both
      arc.position.copy(p);arc.position.y+=.16
      arc.rotation.set(-Math.PI/2,yaw-Math.PI/2-half+i*Math.PI,0,'YXZ')
      arc.geometry.setDrawRange(0,6*Math.round(64*half/Math.PI))
    }
  }
  burst(p:Vector3,now:number){
    this.burstAt=now
    const attr=this.fissures.geometry.attributes.position
    for(let i=0;i<16;i++){
      let x=p.x,z=p.z
      for(let j=0;j<16;j++){
        const k=(i*16+j)*2
        attr.setXYZ(k,x,this.height(x,z)+.1,z)
        const a=i*Math.PI/8+Math.sin(i+8.36*j)*.46
        x+=Math.cos(a)*1.7;z+=Math.sin(a)*1.7
        attr.setXYZ(k+1,x,this.height(x,z)+.1,z)
      }
    }
    attr.needsUpdate=true
  }
  update(v:Virus,p:Vector3,speed:number,swelling:number,quality:number,dt:number){
    if(v.suppressed){this.quench();return}
    this.root.visible=true
    const t=v.now,charge=v.charging?clamp(1-v.remaining/v.config.ultimate.wind,0,1):0
    this.pulse+=speed*7.8*dt
    const beat=(1+Math.sin(this.pulse))*.5
    this.heat.value=(.22+beat*.34)*(speed<1?.6:speed>1.6?1.6:1)+(v.preview?.68:v.core?.32:0)+charge
    const shape=this.source.morphTargetInfluences!
    this.inflate=beat*.098+swelling*.98
    this.tremor=Math.sin(t*63)*(.014+.045*Math.pow(Math.sin(t*3.71),8)+charge*.16)
    shape[this.morph.inflate]+=this.inflate;shape[this.morph.bend]+=this.tremor
    this.heart.visible=v.core||v.preview
    if(this.heart.visible){
      this.source.localToWorld(this.heart.position.set(0,this.morph.center,-.06))
      this.heart.rotation.set(t*1.1,t*2,.2)
      this.heart.scale.setScalar((v.preview?.42:1)+beat*.13+charge*1.8)
      this.gem.material.opacity=v.preview?.4:1
      this.shell.rotation.y=-t*3
    }
    const count=Math.min(32,quality*(v.charging?2:1))
    const pos=this.motes.geometry.attributes.position
    for(let i=0;i<count;i++){
      const phase=(t*.65+i*.618)%1,angle=i*2.4+t
      const radius=v.charging?(1-phase)*3.8:1.05+Math.sin(i)*.34+phase*.55
      pos.setXYZ(i,p.x+radius*Math.cos(angle),p.y+.2+phase*2.55,p.z+radius*Math.sin(angle))
    }
    pos.needsUpdate=true;this.motes.geometry.setDrawRange(0,count)
    const progress=(t-this.waveAt)/.36
    for(const arc of this.arcs)if(arc.visible){
      arc.visible=progress<1
      if(arc.visible){arc.scale.setScalar(this.radius*(.2+.8*progress));arc.material.opacity=1-progress}
    }
    const age=t-this.burstAt
    this.fissures.visible=age<1.15
    if(this.fissures.visible){
      this.fissures.material.opacity=1-age/1.15
      this.fissures.geometry.setDrawRange(0,quality<=6?256:512)
    }
  }
}
