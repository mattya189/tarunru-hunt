import {
  CylinderGeometry, BufferAttribute, BufferGeometry, Euler, Points, PointsMaterial, Quaternion, CircleGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  RingGeometry, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector3,
} from 'three'
import { naganotama as config, arts, type TamaArt } from './combat'

type Mode='float'|'field'|'spent'|'beam'|'recoil'|'prepare'|'step'|'hurt'|TamaArt

// One reusable point buffer per emitter. A single draw call also covers the low-quality profile.
class PoisonMotes extends Points<BufferGeometry,PointsMaterial> {
  private coords=new Float32Array(96*3)
  constructor(color:number,size:number){
    super(new BufferGeometry(),new PointsMaterial({color,size,transparent:true,opacity:.72,depthWrite:false,toneMapped:false}))
    this.geometry.setAttribute('position',new BufferAttribute(this.coords,3))
    this.material.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',
        'float r=length(gl_PointCoord-0.5)*2.;diffuseColor.a*=1.-smoothstep(0.15,1.,r); if(r>1.)discard;')
    }
    this.frustumCulled=false;this.visible=false
  }
  spiral(t:number,radius:number,height:number,amount:number,inward:boolean){
    const count=Math.min(96,amount)
    this.visible=radius>.015 && count>0
    if(!this.visible)return
    for(let i=0;i<count;i++){
      const age=(i*.618034+t*(inward?.9:.29))%1
      const radial=radius*(inward?1-age:.16+.84*age)
      const a=i*2.39996+t*(inward?5:1.6)+age*2.4
      this.coords[3*i]=Math.cos(a)*radial
      this.coords[3*i+1]=height*(.15+.85*(inward?1-age:Math.sin(age*Math.PI)))
      this.coords[3*i+2]=Math.sin(a)*radial
    }
    this.geometry.setDrawRange(0,count);this.geometry.attributes.position.needsUpdate=true
  }
}

export class NaganotamaModel {
  readonly root=new Group()
  private body=new Group()
  private lenses=new MeshStandardMaterial({color:0xcd7af1,emissive:0xe7adff,emissiveIntensity:1.3,transparent:true,opacity:0,depthWrite:false})
  private vent=new MeshStandardMaterial({color:0x332041,emissive:0xc54ffa,emissiveIntensity:.1})
  private readonly euler=new Euler()
  private readonly goal=new Quaternion()
  private readonly motes=new PoisonMotes(0xd5a0fd,.072)
  private readonly core=new Mesh(new SphereGeometry(1,12,8),new MeshBasicMaterial({color:0xd7ffa7,toneMapped:false}))
  private readonly rims:MeshStandardMaterial[]=[]
  private time=0
  budget=11
  constructor(onTextureReady?:()=>void) {
    this.body.add(this.motes,this.core);this.core.visible=false
    const texture=new TextureLoader().load(import.meta.env.BASE_URL+'hunters/naganotama.jpg',onTextureReady)
    texture.colorSpace=SRGBColorSpace
    const geo=new SphereGeometry(1,56,40)
    const points=geo.attributes.position
    const gaussian=(x:number,y:number,px:number,py:number,rx:number,ry:number)=>Math.exp(-(((x-px)/rx)**2+((y-py)/ry)**2))
    for(let i=0;i<points.count;i++){
      const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
      const face=Math.max(0,z)
      const nose=.17*gaussian(x,y,-.06,-.14,.15,.22)
      const cheeks=.075*(gaussian(x,y,.38,-.25,.22,.25)+gaussian(x,y,-.38,-.25,.22,.25))
      const mouth=.045*gaussian(x,y,-.07,-.46,.29,.11)
      points.setXYZ(i,x*.80,y*.91,z*.67+face*(nose+cheeks+mouth))
    }
    geo.computeVertexNormals()
    const shell=new MeshStandardMaterial({roughness:.63,metalness:.04})
    shell.onBeforeCompile=shader=>{
      shader.uniforms.portrait={value:texture}
      shader.vertexShader='varying vec3 shellPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshellPoint=position;')
      shader.fragmentShader='uniform sampler2D portrait;\nvarying vec3 shellPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 p = shellPoint.xy;
        vec2 refUV = vec2(0.492 + p.x*.510, 0.519 + p.y*.434);
        vec3 face = texture2D(portrait, refUV).rgb;
        float mask = smoothstep(.20, .45, shellPoint.z);
        float seam = smoothstep(.90,.985, sin(36.*p.x+11.*p.y+cos(23.*shellPoint.z)*1.4+sin(31.*p.y)*.6));
        vec3 back = mix(vec3(.145,.091,.072), vec3(.045,.025,.029), seam*.42);
        back = mix(back,vec3(.025,.016,.020),smoothstep(.23,.77,p.y));
        diffuseColor.rgb *= mix(back,face,mask);
      `)
    }
    const skull=new Mesh(geo,shell)
    skull.castShadow=skull.receiveShadow=true
    this.root.add(this.body); this.body.add(skull)
    for (const x of [-.30,.22]) {
      const lens=new Mesh(new SphereGeometry(1,18,12),this.lenses)
      lens.position.set(x,.09,.63); lens.scale.set(.178,.084,.047); this.body.add(lens)
    }
    const casing=new MeshStandardMaterial({color:0x8a5a54,roughness:.71})
    for(const [x,y,z,r] of [[.57,.62,-.13,.105],[.73,.30,-.16,.139],[.77,-.03,-.17,.112]]){
      const mouth=new Group()
      mouth.position.set(x,y,z); mouth.rotation.set(-.21,.99,.24)
      const rim=new Mesh(new TorusGeometry(r,.044,10,22),casing)
      const vent=this.vent.clone();this.rims.push(vent)
      const core=new Mesh(new SphereGeometry(r*.83,14,8),vent)
      core.scale.z=.4; core.position.z=-.035; rim.castShadow=true
      mouth.add(rim,core); this.body.add(mouth)
    }
  }
  pose(dt:number,mode:Mode,value:number,movement:number){
    this.time+=dt
    const t=this.time, bob=Math.sin(t*5), blend=dt?1-Math.exp(-20*dt):1
    let y=1.27,pitch=0,roll=0,yaw=0,glow=0,lens=0,cloud=0,core=0
    let nozzle=false
    if(mode==='beam'){
      pitch=-.09-.16*value;lens=.23+.62*value;cloud=.32+.32*value
    }else if(mode==='recoil'){
      pitch=-.34*Math.exp(-value*13);lens=.28+.43*Math.exp(-value*10)
    }else if(mode==='prepare'){
      y+=.1*Math.sin(value*Math.PI);glow=value*1.8;cloud=.30+.4*value
    }else if(mode==='field'){glow=1.4+.6*Math.sin(t*16)}
    else if(mode==='step'){roll=.26*Math.sin(Math.PI*value);pitch=-.28*value;glow=3;cloud=.6}
    else if(mode==='spent'){y=.87;pitch=.20;cloud=.17}
    else if(mode==='hurt'){pitch=-.24}
    else if(mode==='float'){lens=value*.33}
    else {
      const art=arts[mode],release=art.times[0]
      const gather=Math.min(1,value/release)
      const kick=(at:number)=>value<at?0:Math.exp(-16*(value-at))
      const attack=kick(release),second=mode==='twin'?kick(.28):0
      nozzle=['orb','twin','counter','reverse','scatter'].includes(mode)
      const wind=Math.sin(Math.PI*gather)
      pitch=-.13*wind-(nozzle?.36:.18)*attack-.19*second
      roll=nozzle?(.12*wind+.24*attack-.46*second):.10*wind
      yaw=mode==='reverse'?-.64*(1-gather)**2:mode==='twin'?.20*(attack-second):0
      y+=nozzle?.07*wind:.23*wind-.13*attack
      glow=1.4*wind+2.1*attack+1.7*second
      lens=mode==='counter'||mode==='twin'||mode==='line'?.7*(wind+attack):.18*wind
      cloud=value<release?(nozzle?.48:1.45)*(1-.53*gather):0
      core=value<release?.035+.18*gather:mode==='twin'&&value<.28?.13:0
    }
    this.body.position.y+=(y+bob*.041*(mode==='spent'?.15:1)-this.body.position.y)*blend
    this.goal.setFromEuler(this.euler.set(pitch+bob*.015,yaw,roll+bob*.04*movement))
    this.body.quaternion.slerp(this.goal,blend)
    for(let i=0;i<this.rims.length;i++)this.rims[i].emissiveIntensity=.08+glow*(mode==='prepare'?Math.max(0,Math.min(1,value*3-i)):1)
    this.lenses.opacity+=(Math.min(.91,lens)-this.lenses.opacity)*blend
    this.core.visible=core>.01;this.core.scale.setScalar(core)
    const mouthSide=mode==='twin' && value<.12?-1:1
    this.core.position.set(nozzle?.65*mouthSide:0,.14,nozzle?.34:.77)
    this.motes.position.set(nozzle?.53*mouthSide:0,.06,mode==='beam'||mode==='line'?.65:0)
    this.motes.spiral(t*(mode==='beam'?1+value:1),cloud,.28,this.budget*2,true)
  }
}

export class NaganotamaField {
  readonly root=new Group()
  private readonly fogTime={value:0}
  private readonly color=new Color(config.color)
  private readonly blast=new Color(config.blastColor)
  readonly effects=new Group()
  private motes=new PoisonMotes(0xd4a4ff,.10)
  private trace=new PoisonMotes(0xd0a3ff,.09)
  private nucleus=new Mesh(new SphereGeometry(1,18,12),new MeshBasicMaterial({color:0xcdff91}))
  private orbit=this.mesh(new RingGeometry(.91,1,36))
  private shotGeometry=new SphereGeometry(1,14,9)
  private shell=new MeshBasicMaterial({color:0xb970df,transparent:true,opacity:.52,depthWrite:false})
  private heart=new MeshBasicMaterial({color:0xd9ffa3,toneMapped:false})
  private shots=Array.from({length:2},()=>{
    const group=new Group()
    group.add(new Mesh(this.shotGeometry,this.shell),new Mesh(this.shotGeometry,this.heart))
    group.children[1].scale.setScalar(.52)
    for(let i=1;i<=3;i++){
      const tail=new Mesh(this.shotGeometry,this.shell);tail.scale.setScalar(.5/i);tail.position.z=-i*1.1;group.add(tail)
    }
    group.visible=false;this.effects.add(group);return group
  })
  private readonly axis=new Vector3(0,0,1)
  private readonly vertical=new Vector3(0,1,0)
  private readonly span=new Vector3()
  private halo=new Mesh(new CylinderGeometry(1,1,1,10),new MeshBasicMaterial({color:0xb565ef,transparent:true,opacity:.29,depthWrite:false,toneMapped:false}))
  private haloUntil=0
  private primer=this.mesh(new RingGeometry(.89,1,40))
  private plume=new PoisonMotes(0xc387e2,.13)
  private plumeTime=0
  private plumeAge=0
  private fill=this.mesh(new CircleGeometry(1,64))
  private edge=this.mesh(new RingGeometry(.963,1,64))
  private warn=this.mesh(new RingGeometry(.978,1,64))
  constructor(){
    this.root.visible=false
    this.root.add(this.fill,this.edge,this.warn,this.motes,this.nucleus,this.orbit)
    this.primer.visible=this.halo.visible=false
    this.effects.add(this.trace,this.halo,this.primer,this.plume)
    this.fill.material.onBeforeCompile=s=>{
      s.uniforms.poisonTime=this.fogTime
      s.vertexShader='varying vec2 groundUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngroundUV=position.xz;')
      s.fragmentShader='varying vec2 groundUV; uniform float poisonTime;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float r=length(groundUV), a=atan(groundUV.y,groundUV.x);
        float stream=sin(15.*r-2.*poisonTime+3.*sin(2.*a+poisonTime*.7+r));
        float mist=smoothstep(-.8,.85,stream);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.55,.94),mist*.34);
        diffuseColor.a*=.46+.75*mist;
      `)
    }
  }
  private mesh(geo:CircleGeometry|RingGeometry) {
    const mesh=new Mesh(geo.rotateX(-Math.PI/2),new MeshBasicMaterial({
      color:config.color,transparent:true,depthWrite:false,side:DoubleSide,toneMapped:false,
      polygonOffset:true,polygonOffsetFactor:-2,
    }))
    mesh.renderOrder=2
    return mesh
  }
  orb(i:number,p?:Vector3,dir?:Vector3,art?:TamaArt){
    const shot=this.shots[i];shot.visible=!!p
    if(p && dir){shot.position.copy(p);shot.quaternion.setFromUnitVectors(this.axis,dir);shot.scale.setScalar(art==='counter'?.32:art==='scatter'?.29:.20)}
  }
  mark(point:Vector3|undefined,time:number,collapse:number){
    if(!point){this.trace.visible=false;return}
    this.trace.position.copy(point);this.trace.spiral(time,.68*(1-.85*Math.min(1,collapse)),.38,12,true)
  }
  beam(from:Vector3,to:Vector3,ratio:number,now:number){
    this.halo.position.copy(from).lerp(to,.5)
    const span=this.span.subVectors(to,from)
    this.halo.scale.set(.08+ratio*.06,span.length(),.08+ratio*.06)
    this.halo.quaternion.setFromUnitVectors(this.vertical,span.normalize())
    this.haloUntil=now+.14
  }
  afterBeam(now:number){
    this.halo.visible=now<this.haloUntil
    this.halo.material.opacity=.29*Math.max(0,(this.haloUntil-now)/.14)
  }
  prepare(ratio:number,p:Vector3){
    this.primer.visible=ratio>0
    if(!ratio)return
    this.primer.position.copy(p).y+=.08
    this.primer.scale.setScalar(.38+ratio*.91-.54*Math.max(0,(ratio-.83)/.17))
    this.primer.material.opacity=.22+.38*ratio
  }
  afterimage(dt:number,p:Vector3,step:boolean){
    this.plumeTime+=dt
    if(step && this.plumeAge<=.08){this.plume.position.copy(p);this.plumeAge=.21}
    this.plumeAge=Math.max(0,this.plumeAge-dt)
    this.plume.spiral(this.plumeTime,.78*this.plumeAge/.21,.25,14,false)
  }
  clear(){this.haloUntil=this.plumeAge=0;this.halo.visible=this.primer.visible=this.plume.visible=false;for(const shot of this.shots)shot.visible=false;this.trace.visible=false;this.hide()}
  show(center:Vector3,radius:number,left:number,budget=11,compression=-1){
    const force=compression>=0
    const phase=Math.min(1,Math.max(0,compression))
    const swirl=force?config.duration-left+phase*1.4:config.duration-left
    if(force)radius*=Math.max(.035,1-phase**1.35)
    this.fogTime.value=swirl
    this.motes.spiral(swirl,radius,force?.32:.15,budget*4,force||left<.32)
    this.nucleus.visible=this.orbit.visible=force
    if(force){
      const shrink=1-Math.max(0,phase-.80)*3
      this.nucleus.position.y=.52;this.nucleus.scale.setScalar((.14+.54*phase)*shrink)
      this.nucleus.material.color.setHex(phase>.8?0xf0ffcd:0xb16ddc)
      this.orbit.position.y=.51;this.orbit.rotation.set(phase*5,.5,phase*8);this.orbit.scale.setScalar(.3+.56*phase)
    }
    this.root.visible=true
    this.root.position.copy(center)
    this.root.position.y+=.10
    this.fill.scale.set(radius,1,radius)
    this.edge.scale.copy(this.fill.scale)
    this.warn.scale.set(config.blastRadius,1,config.blastRadius)
    this.warn.position.y=.025
    this.warn.visible=left<=config.warning+1e-8
    this.fill.material.opacity=.13+.04*Math.cos(left*16)+phase*.09
    this.fill.material.color.setHex(force?0x8031ad:config.color)
    this.edge.material.opacity=.9
    this.edge.material.color.copy(this.color).lerp(this.blast,this.warn.visible?.38:0)
    this.warn.material.color.copy(this.blast)
    this.warn.material.opacity=.40+(1-left)*.48
  }
  hide(){ this.root.visible=false }
  dispose(){
    this.effects.removeFromParent();this.root.removeFromParent()
    for(const mesh of [this.motes,this.trace,this.nucleus,this.orbit,this.halo,this.primer,this.plume]){mesh.geometry.dispose();mesh.material.dispose()}
    this.shotGeometry.dispose();this.heart.dispose();this.shell.dispose()
    for(const mesh of [this.fill,this.edge,this.warn]){
      mesh.geometry.dispose(); mesh.material.dispose()
    }
  }
}
