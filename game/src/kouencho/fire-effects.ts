// All flame layers sample the same periodic noise. Particle motion is evaluated
// in world space so the ground fire stays on the stones when the bird turns.
import {
  CylinderGeometry, DataTexture, DoubleSide, DynamicDrawUsage, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh,
  PlaneGeometry, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector3,
} from 'three'

type Floor=(x:number,z:number)=>number
const capacity=180
const hash=(i:number)=>{const n=Math.sin(i*127.1+311.7)*43758.5453;return n-Math.floor(n)}

function makeNoise() {
  const size=128, bytes=new Uint8Array(size*size*4)
  function layer(x:number,y:number,grid:number,seed:number) {
    const u=x*grid/size,v=y*grid/size, ix=Math.floor(u),iy=Math.floor(v)
    let a=u-ix,b=v-iy
    a=a*a*(3-2*a);b=b*b*(3-2*b)
    const at=(dx:number,dy:number)=>hash(seed+((ix+dx)%grid)+((iy+dy)%grid)*grid)
    return (at(0,0)*(1-a)+at(1,0)*a)*(1-b)+(at(0,1)*(1-a)+at(1,1)*a)*b
  }
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const j=4*(y*size+x)
    for(let c=0;c<3;c++) bytes[j+c]=255*(.57*layer(x,y,8,c*107)+.28*layer(x,y,16,c*221+57)+.15*layer(x,y,40,c*419+31))
    bytes[j+3]=255
  }
  const tex=new DataTexture(bytes,size,size,RGBAFormat)
  tex.wrapS=tex.wrapT=RepeatWrapping;tex.minFilter=tex.magFilter=LinearFilter;tex.needsUpdate=true
  return tex
}
const combustion=`
uniform sampler2D noiseMap;
uniform float clock;
vec3 flameColor(float h) {
  vec3 coal=vec3(.18,.032,.009), orange=vec3(.98,.19,.016);
  vec3 amber=vec3(1.,.61,.095), core=vec3(1.,.95,.72);
  return mix(mix(coal,orange,smoothstep(.03,.43,h)),
             mix(amber,core,smoothstep(.74,.99,h)),smoothstep(.39,.76,h));
}
`
const billVertex=`
uniform vec3 jetDirection;
attribute vec3 center;
attribute vec4 shape;
attribute vec2 variation;
varying vec2 st;
varying vec4 properties;
void main(){
  st=uv; properties=vec4(variation,shape.zw);
  vec4 p=modelViewMatrix*vec4(center,1.);
  vec2 offset=position.xy*shape.xy;
  if(variation.y>2.5){
    vec2 velocity=(mat3(modelViewMatrix)*jetDirection).xy;
    float speed=length(velocity);vec2 along=speed>.001?velocity/speed:vec2(0.,1.);
    p.xy+=vec2(along.y,-along.x)*offset.x+along*offset.y*mix(.62,1.,speed);
  }else p.xy+=offset;
  gl_Position=projectionMatrix*p;
}`
const billFragment=combustion+`
varying vec2 st;
varying vec4 properties;
void main(){
  float seed=properties.x, kind=properties.y, age=properties.z, intensity=properties.w;
  float y=st.y, x=st.x*2.-1.;
  vec2 flow=vec2(x*.22+seed,y*.37-clock*.67);
  vec2 curl=texture2D(noiseMap,flow*.60).rg-.5;
  float n=texture2D(noiseMap,flow+curl*.31).b;
  float fine=texture2D(noiseMap,flow*2.41+curl*.57).r;
  float field=n*.72+fine*.28;
  float alpha; vec3 color;
  if(kind<.5){
    float bend=(curl.x*.85+sin(seed*32.+clock*4.)*.14)*y;
    float shape=1.-abs(x-bend)/max(.08,.89-.71*y)-pow(y,1.48);
    float fuel=shape+(field-.50)*(1.56+1.15*y);
    alpha=smoothstep(-.16,.21,fuel)*smoothstep(.0,.115,y)*(1.-smoothstep(.85,1.,y))*intensity;
    color=flameColor(clamp(fuel*.83+.25*(1.-y)+.19*field,0.,1.));
  }else if(kind<1.5){
    vec2 q=vec2(x,(y-.5)*2.);
    float density=1.-length(q)+(field-.52)*1.06;
    alpha=smoothstep(.01,.66,density)*.36*intensity;
    color=mix(vec3(.14,.115,.112),vec3(.44,.365,.30),field+.16*age);
  }else if(kind>2.5){
    // Hot gas folds along the jet. Break up the cool perimeter and leave
    // dense, incandescent pockets inside each rolling volume.
    vec2 q=vec2(x,(y-.5)*2.);
    vec2 scroll=vec2(seed+x*.36,seed*.63+y*.50-clock*.83);
    vec2 eddy=texture2D(noiseMap,scroll*.69).rg-.5;
    float coarse=texture2D(noiseMap,scroll+eddy*.76).r;
    float detail=texture2D(noiseMap,scroll*2.71-eddy*.44).b;
    float density=1.-length(q+eddy*.32)+(coarse-.52)*1.69+(detail-.52)*.53;
    float heat=.23+.56*density+.55*(coarse-.32)+.39*(detail-.47)-age*.12;
    color=flameColor(heat);
    alpha=smoothstep(.03,.57,density)*intensity*(.78+.21*detail);
  }else{
    float d=length(vec2(x,(y-.5)*2.));
    alpha=(1.-smoothstep(.15,.94,d))*intensity;
    color=mix(vec3(1.,.28,.035),vec3(1.,.88,.46),1.-d);
  }
  if(alpha<.012)discard;
  gl_FragColor=vec4(color,alpha);
}`

export class EnenFireEffects {
  readonly root=new Group()
  private readonly noise=makeNoise()
  private readonly uniforms={noiseMap:{value:this.noise},clock:{value:0},jetDirection:{value:new Vector3()}}
  private readonly particles:Mesh<InstancedBufferGeometry,ShaderMaterial>
  private readonly centers=new InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(DynamicDrawUsage)
  private readonly shapes=new InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(DynamicDrawUsage)
  private readonly variants=new InstancedBufferAttribute(new Float32Array(capacity*2),2).setUsage(DynamicDrawUsage)
  private readonly jet:Mesh<CylinderGeometry,ShaderMaterial>
  private readonly direction=new Vector3()
  private readonly up=new Vector3(0,1,0)
  private readonly soot:Mesh<PlaneGeometry,ShaderMaterial>
  private readonly impacts=Array.from({length:3},()=>({x:0,z:0,t:-100}))
  private impactIndex=0
  private count=0
  private time=0

  constructor(private floor:Floor) {
    const quad=new PlaneGeometry(1,1)
    const geometry=new InstancedBufferGeometry()
    geometry.index=quad.index;geometry.attributes.position=quad.attributes.position;geometry.attributes.uv=quad.attributes.uv
    geometry.setAttribute('center',this.centers);geometry.setAttribute('shape',this.shapes);geometry.setAttribute('variation',this.variants)
    const particleMaterial=new ShaderMaterial({uniforms:this.uniforms,vertexShader:billVertex,fragmentShader:billFragment,transparent:true,depthWrite:false})
    this.particles=new Mesh(geometry,particleMaterial)
    this.particles.frustumCulled=false;this.particles.renderOrder=6

    // Tube axis runs from the beak (v=0) to the contact front (v=1).
    const tube=new CylinderGeometry(1,.025,1,36,16,true)
    tube.translate(0,.5,0)
    this.jet=new Mesh(tube,new ShaderMaterial({uniforms:this.uniforms,transparent:true,depthWrite:false,side:DoubleSide,
      vertexShader:`varying vec2 st;uniform float clock;
      void main(){st=uv;float u=uv.y;float a=uv.x*6.2831853;vec3 p=position;
        float swirl=1.+u*(.09*sin(5.*a+9.*u-clock*9.)+.07*sin(3.*a-13.*u+clock*7.));
        p.xz*=swirl*(1.-.33*smoothstep(.72,1.,u));p.y+=u*u*.035*sin(4.*a+clock*6.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader:combustion+`varying vec2 st;
      void main(){float u=st.y;float a=st.x*6.2831853;
        vec2 circle=vec2(cos(a),sin(a));
        vec2 stream=circle*.28+vec2(-u*.79+clock*.96,u*.31-clock*.23);
        vec2 warp=texture2D(noiseMap,stream*.57).rg-.5;
        float n=texture2D(noiseMap,stream+warp*.41).r;
        float m=texture2D(noiseMap,stream*2.87+warp*.69).g;
        float heat=(n-.26)*1.35+.30*m+.48*(1.-u);
        float density=smoothstep(.08,.60,heat)*(1.-smoothstep(.70+.13*n,1.,u));
        if(density<.025)discard;
        gl_FragColor=vec4(flameColor(heat),density*(.57-.28*u));}`,
    }))
    this.jet.renderOrder=4
    this.soot=new Mesh(new PlaneGeometry(1,1),new ShaderMaterial({
      uniforms:{...this.uniforms,cooling:{value:0},lengthM:{value:1}},transparent:true,depthWrite:false,
      vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:combustion+`uniform float cooling;uniform float lengthM;varying vec2 st;
      void main(){vec2 p=vec2(st.x*.64,st.y*lengthM*.28);
        float n=texture2D(noiseMap,p).r;
        float mask=1.-smoothstep(.51,.95,abs(st.x*2.-1.)+(n-.5)*.53);
        mask*=smoothstep(.0,.065,st.y)*(1.-smoothstep(.94,1.,st.y));
        float hot=smoothstep(.50,.78,n)*cooling;
        gl_FragColor=vec4(mix(vec3(.075,.045,.031),vec3(.98,.28,.022),hot),mask*cooling*.86);}`,
    }))
    this.soot.rotation.order='YXZ';this.soot.rotation.x=-Math.PI/2;this.soot.renderOrder=2
    this.root.add(this.soot,this.jet,this.particles)
    this.clear()
  }

  releaseNoise() { this.noise.dispose() }
  clear() { this.start(0);for(const spot of this.impacts)spot.t=-100;this.finish() }
  start(t:number) {
    this.time=this.uniforms.clock.value=t
    this.count=0;this.jet.visible=this.soot.visible=false
  }
  private card(x:number,y:number,z:number,w:number,h:number,kind:number,seed:number,age:number,strength:number) {
    if(this.count>=capacity || strength<=.01)return
    const i=this.count++
    this.centers.setXYZ(i,x,y,z);this.shapes.setXYZW(i,w,h,age,strength);this.variants.setXY(i,seed,kind)
  }
  finish(){
    for(const spot of this.impacts){
      const age=this.time-spot.t
      if(age>=0&&age<.75)for(let j=0;j<7;j++){
        const a=j*2.4, r=.72*age
        this.card(spot.x+r*Math.sin(a),this.floor(spot.x,spot.z)+.28+age*.6,spot.z+r*Math.cos(a),
          .57,.91,0,j*.41,age,1-age/.75)
      }
    }
    this.particles.geometry.instanceCount=this.count
    this.particles.visible=this.count>0
    this.centers.needsUpdate=this.shapes.needsUpdate=this.variants.needsUpdate=true
  }
  impact(x:number,z:number){const s=this.impacts[this.impactIndex++%3];s.x=x;s.z=z;s.t=this.time}

  trail(origin:Vector3,yaw:number,length:number,age:number){
    if(length<.1||age>=2.35)return
    const dx=Math.sin(yaw),dz=Math.cos(yaw), t=this.time
    const x=origin.x+dx*length*.5,z=origin.z+dz*length*.5
    this.soot.position.set(x,this.floor(x,z)+.065,z)
    this.soot.rotation.y=yaw;this.soot.scale.set(1.82,length,1);this.soot.visible=true
    this.soot.material.uniforms.cooling.value=Math.min(1,(2.35-age)/1.15)
    this.soot.material.uniforms.lengthM.value=length
    const spots=Math.max(4,Math.ceil(length*2.5))
    for(let i=0;i<spots;i++){
      const k=(i+.5)/spots, seed=hash(i+31), offset=(hash(i+83)-.5)*1.04
      const px=origin.x+dx*k*length+dz*offset,pz=origin.z+dz*k*length-dx*offset
      const y=this.floor(px,pz), burn=Math.min(1,Math.max(0,(1.2-age)/.38))
      const lift=(t*(.77+seed*.35)+seed)%1
      this.card(px+.23*lift,y+.42+lift*.89,pz,.48+.70*lift,.69+.90*lift,1,seed,lift,
        Math.sin(Math.PI*lift)*Math.min(1,(2.35-age)*1.5))
      const h=(.63+.74*seed+.15*Math.sin(t*9+seed*14))*burn
      this.card(px,y+h*.48,pz,.55+.30*seed,h,0,seed*9,age,burn)
      this.card(px+lift*.20,y+.18+lift*1.45,pz+.14*lift,.043,.094,2,seed,lift,burn*(1-lift))
    }
  }

  breath(from:Vector3,ground:Vector3,yaw:number,range:number,halfAngle:number){
    const dx=Math.sin(yaw),dz=Math.cos(yaw),reach=range*.96
    const tipX=ground.x+dx*reach,tipZ=ground.z+dz*reach
    this.direction.set(tipX-from.x,this.floor(tipX,tipZ)+.50-from.y,tipZ-from.z)
    const length=this.direction.length(),radius=range*Math.sin(halfAngle)
    this.jet.visible=true;this.jet.position.copy(from)
    this.jet.quaternion.setFromUnitVectors(this.up,this.direction.normalize())
    this.uniforms.jetDirection.value.copy(this.direction)
    // Flatten the far plume against the floor. The billows below fan across
    // the wider, swept damage sector following the local terrain.
    this.jet.scale.set(radius*.52,length,radius*.52)
    for(let i=0;i<50;i++){
      const seed=hash(i+9),u=(this.time*(1.25+.36*seed)+hash(i+88))%1
      const angle=yaw+(hash(i+34)*2-1)*halfAngle
      const dist=range*u, x=ground.x+Math.sin(angle)*dist,z=ground.z+Math.cos(angle)*dist
      const y=from.y*(1-u)+(this.floor(x,z)+.34)*u
      const w=.26+1.70*u, h=w*(1.38+.52*seed), life=Math.min(1,(1-u)*7,u*14)
      this.card(x,y+w*.22,z,w,h,3,seed*8,u,life*.97)
      if(i%3===0){
        this.card(x,y+h*.57+.50*u,z,w*1.36,h*1.25,1,seed,u,life*u*.95)
        this.card(x+.10*seed,y+h*.84,z,.042+.03*u,.095,2,seed,u,life)
      }
    }
  }
  ring(center:Vector3,radius:number,progress:number){
    for(let i=0;i<72;i++){
      const seed=hash(i),a=i*Math.PI/36+.03*progress,r=radius+(seed-.5)*.32
      const x=center.x+Math.sin(a)*r,z=center.z+Math.cos(a)*r,h=.43+.47*seed
      this.card(x,this.floor(x,z)+h*.46,z,.72,h,0,seed*9,progress,.90)
    }
  }
}
