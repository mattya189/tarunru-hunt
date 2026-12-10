import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, Color, DoubleSide, DynamicDrawUsage, Group,
  Mesh, MeshBasicMaterial, PlaneGeometry, Points, RingGeometry, ShaderMaterial, Vector3,
} from 'three'
import { clamp, flatDistance, yawTo } from '../math'
import type { Arena } from '../world'
import { gold, goldFanHalfAngle, violet } from './config'

const floor=new PlaneGeometry(2,2).rotateX(-Math.PI/2)
const band=new RingGeometry(.936,1,80).rotateX(-Math.PI/2)
const fanStart=-Math.PI*.5-goldFanHalfAngle
const fanFloor=new CircleGeometry(1,32,fanStart,goldFanHalfAngle*2).rotateX(-Math.PI/2)
const fanEdge=new RingGeometry(.965,1,32,1,fanStart,goldFanHalfAngle*2).rotateX(-Math.PI/2)
const haloFloor=new RingGeometry(2.65/5.4,1,64).rotateX(-Math.PI/2)
const pale=0xfff3be
const poisonFrag=`
varying vec2 v;
uniform float clock, fade, len, r, seed;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
  float x=v.x*r;
  float z=v.y*(len*.5+r);
  float d=length(vec2(x,max(abs(z)-len*.5,0.)))/r;
  float n=noise(vec2(x*4.,z*.64)-vec2(clock*.32,clock*.58+seed));
  float rim=1.-smoothstep(.02,.084,abs(d-(.89+(n-.48)*.13)));
  float body=(1.-smoothstep(.48,.99,d))*smoothstep(.28,.7,n);
  float filaments=1.-smoothstep(.035,.21,abs(sin(x*8.+sin(z*1.75+clock*1.6)*1.9+n*4.)));
  float inner=(1.-smoothstep(.61,.90,d))*filaments;
  vec2 cell=vec2(x*5.,z*3.4);
  vec2 id=floor(cell);
  float h=hash(id+seed);
  float pulse=fract(clock*(.45+.9*h)+h*17.);
  float bubble=1.-smoothstep(.038,.086,abs(length(fract(cell)-.5)-(.11+pulse*.28)));
  float spores=bubble*(1.-pulse)*step(.58,h)*(1.-smoothstep(.57,.91,d));
  float edge=1.-smoothstep(.975,1.01,d);
  vec3 c=mix(vec3(.18,.027,.28),vec3(.49,.10,.72),smoothstep(.34,.76,n));
  c+=vec3(.53,.15,.77)*rim+vec3(.20,.055,.34)*inner;
  c=mix(c,vec3(.84,.99,.32),spores*.87);
  gl_FragColor=vec4(c,fade*edge*(.28+body*.51+rim*.35+inner*.19+spores*.32));
}`
const particleVert=`
attribute vec3 tint;
attribute float weight,extent;
varying vec3 vTint;
varying float vWeight;
void main(){
  vTint=tint;vWeight=weight;
  vec4 pos=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*pos;
  gl_PointSize=clamp(256.*extent/max(1.,-pos.z),1.,65.);
}`
const particleFrag=`
varying vec3 vTint;
varying float vWeight;
void main(){
  vec2 v=abs(gl_PointCoord-.5);
  float d=length(v);
  float glow=(1.-smoothstep(.05,.5,d))*.55;
  float core=1.-smoothstep(.13,.33,v.x+v.y);
  float ray=(1.-smoothstep(.016,.075,min(v.x,v.y)))*(1.-smoothstep(.0,.48,max(v.x,v.y)))*.38;
  gl_FragColor=vec4(vTint+core*.45,(core*.64+glow+ray)*vWeight);
}`

export class KokkoVisuals {
  readonly root=new Group()
  private count=0
  private warnCursor=0
  private readonly vector=new Vector3()
  private readonly tint=new Color()
  private readonly positions=new Float32Array(960*3)
  private readonly colors=new Float32Array(960*3)
  private readonly weights=new Float32Array(960)
  private readonly sizes=new Float32Array(960)
  private readonly particles=new BufferGeometry()
    .setAttribute('position',new BufferAttribute(this.positions,3).setUsage(DynamicDrawUsage))
    .setAttribute('tint',new BufferAttribute(this.colors,3).setUsage(DynamicDrawUsage))
    .setAttribute('weight',new BufferAttribute(this.weights,1).setUsage(DynamicDrawUsage))
    .setAttribute('extent',new BufferAttribute(this.sizes,1).setUsage(DynamicDrawUsage))
  private readonly points=new Points(this.particles,new ShaderMaterial({
    vertexShader:particleVert,fragmentShader:particleFrag,transparent:true,depthWrite:false,blending:AdditiveBlending,toneMapped:false,
  }))
  private readonly warns=Array.from({length:14},()=>new Mesh<BufferGeometry,MeshBasicMaterial>(band,new MeshBasicMaterial({transparent:true,depthWrite:false,side:DoubleSide,toneMapped:false})))
  private readonly trails=Array.from({length:7},()=>new Mesh(floor,new ShaderMaterial({
    vertexShader:'varying vec2 v;void main(){v=vec2(uv.x,-uv.y)*2.+vec2(-1.,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:poisonFrag,transparent:true,depthWrite:false,side:DoubleSide,toneMapped:false,
    uniforms:{clock:{value:0},fade:{value:0},len:{value:0},r:{value:1},seed:{value:0}},
  })))

  constructor(private readonly field:Arena) {
    this.points.frustumCulled=false
    this.points.renderOrder=7
    this.trails.forEach((m,i)=>m.renderOrder=2+i*.002)
    this.warns.forEach(m=>m.renderOrder=5)
    this.root.add(...this.trails,...this.warns,this.points)
    this.clear()
  }
  clear() { this.start();this.finish() }
  start() {
    this.count=this.warnCursor=0
    this.warns.forEach(m=>m.visible=false)
    this.trails.forEach(m=>m.visible=false)
  }
  finish() {
    this.points.visible=this.count>0
    this.particles.setDrawRange(0,this.count)
    if(this.count) for(const a of Object.values(this.particles.attributes)) a.needsUpdate=true
  }
  private warning(x:number,z:number,color:number,opacity:number,geometry:BufferGeometry=band) {
    const m=this.warns[this.warnCursor++]
    if(!m) return
    m.visible=true;m.geometry=geometry
    m.position.set(x,this.field.height(x,z)+.069,z)
    m.material.color.setHex(color);m.material.opacity=opacity
    return m
  }
  ring(point:Vector3,r:number,color:number,opacity=.88) {
    const m=this.warning(point.x,point.z,color,opacity)
    if(m){m.rotation.y=0;m.scale.set(r,1,r)}
  }
  goldFan(center:Vector3,yaw:number,r:number,opacity:number) {
    for(const [mesh,alpha] of [[fanFloor,.22],[fanEdge,.94]] as const){
      const m=this.warning(center.x,center.z,gold,opacity*alpha,mesh)
      if(m){m.rotation.y=yaw;m.scale.set(r,1,r)}
    }
  }
  goldHalo(center:Vector3,opacity:number) {
    const m=this.warning(center.x,center.z,gold,opacity*.25,haloFloor)
    if(m){m.rotation.y=0;m.scale.set(5.4,1,5.4)}
    this.ring(center,2.65,gold,opacity)
    this.ring(center,5.4,gold,opacity)
  }
  lane(a:Vector3,b:Vector3,halfWidth:number,color:number,progress:number,safe=false) {
    const d=flatDistance(a,b)
    const yaw=yawTo(a,b)
    const m=this.warning((a.x+b.x)*.5,(a.z+b.z)*.5,color,(safe?.17:.13)+progress*(safe?.07:.25),floor)
    if(m){m.rotation.y=yaw;m.scale.set(halfWidth,1,d*.5)}
    for(const side of [-1,1]) {
      const off=side*halfWidth
      const edge=this.warning((a.x+b.x)*.5+Math.cos(yaw)*off,(a.z+b.z)*.5-Math.sin(yaw)*off,color,.63,floor)
      if(edge){edge.rotation.y=yaw;edge.scale.set(.045,1,d*.5)}
    }
  }
  trail(i:number,a:Vector3,b:Vector3,r:number,age:number,remaining:number) {
    const m=this.trails[i]
    if(!m) return
    const d=flatDistance(a,b), yaw=d>.01?yawTo(a,b):0
    const x=(a.x+b.x)*.5,z=(a.z+b.z)*.5
    m.visible=true;m.position.set(x,this.field.height(x,z)+.022+i*.001,z)
    m.rotation.y=yaw;m.scale.set(r,1,d*.5+r)
    const u=m.material.uniforms
    u.clock.value=age;u.len.value=d;u.r.value=r;u.seed.value=i*3.1958
    u.fade.value=clamp(remaining/.8,0,1)*clamp(.25+age*11,0,1)
    const count=Math.min(54,Math.ceil(d*1.6)+17)
    for(let j=0;j<count;j++) {
      const f=(j*.618034)%1, p=(j*.415469+age*(.24+(j%4)*.1))%1
      const side=Math.sin(j*6.61+p*3)*r*.82
      this.point(a.x+(b.x-a.x)*f+Math.cos(yaw)*side,this.field.height(x,z)+.12+1.1*p,a.z+(b.z-a.z)*f-Math.sin(yaw)*side,j%5===0?0xd9eb70:violet,.62*Math.sin(p*Math.PI)*u.fade.value,.15+.27*(1-p))
    }
  }
  point(x:number,y:number,z:number,color:number,weight:number,size:number) {
    if(this.count>=this.weights.length || weight<=0) return
    const i=this.count++
    this.positions.set([x,y,z],3*i);this.tint.setHex(color)
    this.colors.set([this.tint.r,this.tint.g,this.tint.b],3*i);this.weights[i]=weight;this.sizes[i]=size
  }
  aura(center:Vector3,time:number,color:number,radius:number,n:number,intensity=1) {
    for(let i=0;i<n;i++) {
      const a=i*2.39996+time*(.43+i%5*.17), age=(time*(.33+i%3*.15)+i*.367)%1
      const radiusNow=radius*(.38+.62*Math.sin(age*Math.PI))
      this.point(center.x+Math.sin(a)*radiusNow,center.y+.13+1.12*age,center.z+Math.cos(a)*radiusNow,i%6?color:pale,Math.sin(age*Math.PI)*intensity,.12+.11*(1-age))
    }
  }
  wave(center:Vector3,r:number,t:number,color:number,opacity=1) {
    this.ring(center,Math.max(.15,r),color,opacity*.88)
    this.ring(center,Math.max(.12,r-.49),color,opacity*.45)
    for(let i=0;i<72;i++) {
      const a=i*2.39996+t*.14, jitter=.32*Math.sin(i*8.5+t*4), y=(i*.413+t*(1+i%4))%1
      this.point(center.x+Math.cos(a)*(r+jitter),center.y+.10+y*(color===gold?1.25:.83),center.z+Math.sin(a)*(r+jitter),i%6?color:pale,opacity*(1-y*.7),.16+y*.18)
    }
  }
  spray(origin:Vector3,target:Vector3,age:number,color:number,intensity=1) {
    for(let i=0;i<124;i++) {
      const f=(age*(.73+i%6*.025)+i*.60383)%1
      const a=i*2.39996+age*(1.4+i%3), spread=.11+f*f*2.5
      this.vector.copy(origin).lerp(target,f)
      this.vector.x+=Math.cos(a)*(i%9/8)*spread
      this.vector.z+=Math.sin(a)*(i%9/8)*spread
      this.vector.y+=Math.sin(a*1.7)*spread*.55
      this.point(this.vector.x,this.vector.y,this.vector.z,i%6?color:pale,(.86-.5*f)*intensity,.16+.29*f)
    }
  }
  inhale(mouth:Vector3,ground:Vector3,t:number) {
    for(let i=0;i<168;i++) {
      const f=(i*.37311+t*(.45+i%4*.065))%1, a=i*2.39996+f*3.7+t*.44,r=(1-f)**1.69*(7+i%13)
      this.point(mouth.x+Math.cos(a)*r,ground.y+(mouth.y-ground.y)*f+(1-f)*(.3+(i%7)*.19),mouth.z+Math.sin(a)*r,
        i%7?gold:pale,.87*Math.sin(f*Math.PI*.91),.16+.27*f)
    }
  }
}
