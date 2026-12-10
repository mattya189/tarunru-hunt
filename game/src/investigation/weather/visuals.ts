import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage,
  Fog, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3,
  type Scene } from 'three'
import { MAX_WEATHER_ZONES, WEATHER_PARTICLE_BUDGET, type WeatherKind } from './definitions'
import type { Arena } from '../../world'
import type { MonsterModel } from '../../monster-model'

const groundVertex=`
attribute float zoneIndex; varying float index; varying vec2 q;
void main(){index=zoneIndex; q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const groundFragment=`
uniform vec3 tint; uniform float time; uniform float mode; uniform float dissolve; uniform float phase[5];uniform float age[5];
varying float index;varying vec2 q;
void main(){
 float r=length(q);
 if(r>1.)discard;
 int i=int(index+.3); float f=phase[i], a=age[i];
 float theta=atan(q.y,q.x), rim=smoothstep(.878,.915,r)*(1.-smoothstep(.98,1.,r));
 float edge=smoothstep(.915,.925,r)*(1.-smoothstep(.952,.972,r));
 float dash=step(.23,fract(theta*4.77+1.));
 float hatch=step(.76,fract((q.x+q.y)*8.));
 float ripple=pow(.5+.5*cos(r*42.-time*8.+index),8.);
 float veins=pow(max(abs(cos(q.x*27.+q.y*5.+sin(q.y*14.))),abs(sin(q.y*23.+q.x*8.))),11.);
 float sharp=step(.9,cos(theta*13.+3.*cos(r*10.)))*smoothstep(.05,.34,r);
 float charge=step(.95,sin(q.x*34.+q.y*18.+time*20.+sin(q.y*16.)));
 float molten=hatch*.65+(1.-smoothstep(.14,.9,r))*.53+ripple*.2;
 float bolt=1.-smoothstep(.045,.09,abs(q.x-abs(q.y)*.52+.1));
 bolt*=step(abs(q.y),.36);
 float glyph=step(.36,q.y)*step(q.y,.52)*step(abs(q.x),.31)*step(.21,fract((q.x+.31)*(index+1.)/.62));
 float fill=mode==1.? veins*.46+sharp*.38+ripple*.2:mode==3.? .27+ripple*.36:mode==4.?molten:hatch*.5;
 float icon=mode==2.?bolt:mode==5.?glyph:0.;
 vec3 yellow=vec3(1.,.77,.24), pale=vec3(.89,.96,1.);
 vec3 lit=(f<1.5&&f>.5&&(mode==2.||mode==3.||mode==5.))?yellow:mix(tint,pale,.74);
 float glow=f>1.5&&f<2.5?1.:0.;
 if(mode==3.)fill+=charge*glow*.8;
 if(mode==5.&&f>=2.)fill=sharp*.8+ripple*max(0.,1.-a)*.22;
 float alpha=.18+.23*fill+.25*glow;
 if(f==0.)alpha*=.64;
 if(f==3.)alpha*=mode==5.?max(.12,1.-a/1.15):.47;
 if(f>=4.)discard;
 float bloom=f==2.&&mode==1.?1.-.28*(1.-smoothstep(0.,.40,a))*smoothstep(.2,1.,r):1.;
 vec3 bright=tint*(.55+.64*fill)+pale*(.16*glow+.48*icon);
 if(f==3.&&mode!=5.)bright=mix(bright,vec3(.64,.67,.70),.58);
 float border=rim*(.65+.32*dash);
 gl_FragColor=vec4(mix(bright,mix(vec3(.04,.045,.065),lit,edge),rim),max(border,alpha*bloom+icon*.50)*dissolve);
}`
const skyVertex=`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const skyFragment=`
varying vec3 dir; uniform vec3 tint;uniform float strength;uniform float mode;uniform float time;uniform vec2 wind;
void main(){
 vec3 d=normalize(dir);float h=smoothstep(-.095,.55,d.y);
 vec2 p=d.xz*4.3/(.38+max(0.,d.y));
 p-=wind*time*(mode==5.?.65:.06);
 float vapor=.50+.19*sin(p.x*2.3+cos(p.y*2.))+.16*cos(p.y*3.2-p.x*.6)+.10*sin(p.x*4.+p.y*5.);
 float storm=smoothstep(.38,.79,vapor)*h;
 float disc=dot(normalize(vec3(-.28,.13,-.94)),d);
 float moon=mode==0.?1.:0.;
 float halo=pow(max(disc,0.),52.)*moon;
 float face=smoothstep(.984,.99,disc)*moon;
 float pulse=.62+.28*sin(time*4.);
 float flash=mode==2.||mode==3.?max(0.,sin(time*2.8)*sin(time*.86)):0.;
 vec3 base=mix(tint*.21,tint,.40+h*.18+halo*.45);
 base=mix(base,tint*.19,storm*(moon>0.? .4:.68));base+=vec3(.08,.10,.23)*flash*storm;
 if(mode==4.)base+=tint*.25*smoothstep(.4,.8,sin(p.x*8.+p.y*4.-time*2.));
 gl_FragColor=vec4(mix(base,vec3(1.,.31,.16)*pulse,face),strength*clamp(.24+h*.58+halo*.24+face*.34+storm*.22,0.,1.));
}`
const modes:Record<WeatherKind,number>={'red-moon':0,fog:6,frost:1,thunder:2,rain:3,heat:4,gale:5,meteors:5}

export class WeatherVisuals{
  private readonly root=new Group()
  private readonly tint:Color
  private readonly oldFog:Scene['fog']
  private readonly haze:Fog
  private readonly oldBackground:Scene['background']
  private readonly baseBackground:Color
  private readonly background=new Color()
  private readonly baseSun:Color
  private readonly intensitySun:number
  private readonly hemisphere?:HemisphereLight
  private readonly baseSky?:Color
  private readonly baseGround?:Color
  private readonly plane:Mesh<BufferGeometry,ShaderMaterial>
  private readonly sky:Mesh<SphereGeometry,ShaderMaterial>
  private readonly streak:LineSegments<BufferGeometry,LineBasicMaterial>
  private readonly particles:LineSegments<BufferGeometry,LineBasicMaterial>
  private readonly objects?:InstancedMesh<IcosahedronGeometry|TorusGeometry,MeshBasicMaterial>
  private readonly transform=new Object3D()
  private readonly sparks=new Float32Array(MAX_WEATHER_ZONES*16*6)
  private readonly air=new Float32Array(WEATHER_PARTICLE_BUDGET[2]*6)
  private readonly seeds=new Float32Array(WEATHER_PARTICLE_BUDGET[2]*4)
  private readonly centers=Array.from({length:MAX_WEATHER_ZONES},()=>new Vector3())
  private readonly patchVertices:number
  private count=0
  private tick=0
  private intensity=0
  private aura=0
  private fading=0
  private readonly fadedPhase=new Float32Array(MAX_WEATHER_ZONES).fill(3)
  private low=true
  private readonly wind:[number,number]=[0,0]

  constructor(private readonly scene:Scene,private readonly arena:Arena,private readonly kind:WeatherKind,color:number,capacity:number){
    this.root.name='InvestigationWeather'
    this.tint=new Color(color)
    this.oldFog=scene.fog;this.haze=new Fog(this.tint,8,23)
    this.oldBackground=scene.background
    this.baseBackground=scene.background instanceof Color?scene.background.clone():new Color(arena.data.background)
    this.baseSun=arena.sun.color.clone();this.intensitySun=arena.sun.intensity
    this.hemisphere=arena.root.children.find((o):o is HemisphereLight=>o instanceof HemisphereLight)
    this.baseSky=this.hemisphere?.color.clone();this.baseGround=this.hemisphere?.groundColor.clone()
    const template=new PlaneGeometry(2,2,10,10).toNonIndexed()
    const src=template.getAttribute('uv')
    this.patchVertices=src.count
    const geo=new BufferGeometry(), xyz=new Float32Array(src.count*3*capacity), uvs=new Float32Array(src.count*2*capacity), patches=new Float32Array(src.count*capacity)
    for(let i=0;i<capacity;i++){uvs.set(src.array,i*src.array.length);patches.fill(i,i*src.count,(i+1)*src.count)}
    template.dispose()
    geo.setAttribute('position',new BufferAttribute(xyz,3).setUsage(DynamicDrawUsage))
    geo.setAttribute('uv',new BufferAttribute(uvs,2));geo.setAttribute('zoneIndex',new BufferAttribute(patches,1))
    this.plane=new Mesh(geo,new ShaderMaterial({uniforms:{tint:{value:this.tint},mode:{value:modes[kind]},time:{value:0},dissolve:{value:1},
      phase:{value:new Float32Array(MAX_WEATHER_ZONES)},age:{value:new Float32Array(MAX_WEATHER_ZONES)}},
      vertexShader:groundVertex,fragmentShader:groundFragment,transparent:true,depthWrite:false,side:DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}))
    this.plane.frustumCulled=false;this.plane.renderOrder=4;this.plane.name='WeatherHazardFloor'
    this.sky=new Mesh(new SphereGeometry(Math.max(61,Math.SQRT2*arena.radius+18),26,15),
      new ShaderMaterial({uniforms:{tint:{value:this.tint},mode:{value:modes[kind]},strength:{value:0},time:{value:0},wind:{value:this.wind}},
        vertexShader:skyVertex,fragmentShader:skyFragment,side:BackSide,transparent:true,depthWrite:false}))
    this.sky.frustumCulled=false;this.sky.renderOrder=1
    const lines=(data:Float32Array,storm:boolean)=>{
      const g=new BufferGeometry()
      g.setAttribute('position',new BufferAttribute(data,3).setUsage(DynamicDrawUsage))
      const l=new LineSegments(g,new LineBasicMaterial({color:storm?this.tint.clone().lerp(new Color(0xffffff),.45):this.tint,
        transparent:true,depthWrite:false,opacity:.72,fog:false,...storm?{blending:AdditiveBlending}:{}}))
      l.frustumCulled=false;l.renderOrder=storm?5:2;l.visible=false
      return l
    }
    this.streak=lines(this.sparks,true);this.particles=lines(this.air,false)
    if(kind==='meteors'||kind==='red-moon'){
      const g=kind==='meteors'?new IcosahedronGeometry(.58,1):new TorusGeometry(.97,.078,6,24)
      this.objects=new InstancedMesh(g,new MeshBasicMaterial({color:kind==='meteors'?0x693222:0xff471f,transparent:kind==='red-moon',depthWrite:kind!=='red-moon'}),kind==='meteors'?capacity:9)
      if(kind==='meteors'){
        const meshPos=g.getAttribute('position')
        for(let j=0;j<meshPos.count;j++){
          const x=meshPos.getX(j),y=meshPos.getY(j),z=meshPos.getZ(j),scale=1+.27*Math.sin(x*21+y*13+z*31)
          meshPos.setXYZ(j,x*scale,y*scale,z*scale)
        }
      }
      this.objects.visible=false;this.objects.frustumCulled=false;this.root.add(this.objects)
    }
    let s=1337
    for(let i=0;i<this.seeds.length;i++){s=(Math.imul(s,1664525)+1013904223)>>>0;this.seeds[i]=s/4294967296}
    this.plane.visible=this.sky.visible=false
    this.root.add(this.sky,this.plane,this.streak,this.particles)
    scene.add(this.root)
  }

  quality(low:boolean){this.low=low}
  zones(centers:readonly Vector3[],r:number,_direction:Vector3){
    this.count=centers.length;this.fading=0
    this.plane.visible=true
    const attr=this.plane.geometry.getAttribute('position'),uv=this.plane.geometry.getAttribute('uv')
    for(let z=0;z<centers.length;z++){
      const c=this.centers[z].copy(centers[z])
      for(let i=z*this.patchVertices;i<(z+1)*this.patchVertices;i++){
        const x=c.x+(uv.getX(i)*2-1)*r, zz=c.z-(uv.getY(i)*2-1)*r
        attr.setXYZ(i,x,this.arena.height(x,zz)+.035,zz)
      }
    }
    this.plane.geometry.setDrawRange(0,centers.length*this.patchVertices);attr.needsUpdate=true
  }

  frame(dt:number,time:number,stage:number,visibility:number,protect:boolean,phase:Float32Array,age:Float32Array,wind:Vector3,targets:readonly MonsterModel[]){
    const kind=this.kind,target=stage===0?(kind==='red-moon'?0:.35):stage===1?.58:.93
    this.intensity+=(target-this.intensity)*Math.min(1,dt*3.9)
    this.sky.visible=this.intensity>.02
    this.sky.material.uniforms.strength.value=this.intensity
    this.sky.material.uniforms.time.value=time
    this.wind[0]=wind.x;this.wind[1]=wind.z
    const p=this.plane.material.uniforms
    const fading=this.fading>0
    p.phase.value=fading?this.fadedPhase:phase;p.age.value=age;p.time.value=time
    p.dissolve.value=fading?Math.min(1,this.fading/.68):1
    if(fading){this.fading=Math.max(0,this.fading-dt);if(!this.fading)this.plane.visible=false}
    if(this.sky.visible&&(this.oldBackground instanceof Color||!this.oldBackground))
      this.scene.background=this.background.copy(this.baseBackground).lerp(this.tint,this.intensity*.52)
    else if(this.scene.background===this.background)this.scene.background=this.oldBackground
    const moon=kind==='red-moon',storm=kind==='thunder'||kind==='rain'
    this.arena.sun.intensity=this.intensitySun*(1-this.intensity*(moon?.30:storm?.27:.12))
    this.arena.sun.color.copy(this.baseSun).lerp(this.tint,this.intensity*(moon?.88:.45))
    if(this.hemisphere&&this.baseSky&&this.baseGround){
      this.hemisphere.color.copy(this.baseSky).lerp(this.tint,this.intensity*.52)
      this.hemisphere.groundColor.copy(this.baseGround).lerp(this.tint,this.intensity*.43)
    }
    if(kind==='fog'){
      const follow=this.arena.data.camera?.distance.landscape??7.45
      this.haze.near=follow+(protect?11:1)
      this.haze.far=this.haze.near+visibility+(protect?9:0)
      this.scene.fog=this.haze
    }
    if(this.tick++%(this.low?3:2)===0)this.drawAir(time,wind)
    this.drawLocal(time,phase,age,targets)
    if(moon)this.drawAura(dt,time,stage,targets)
  }
  private segment(n:number,x:number,y:number,z:number,a:number,b:number,c:number){
    const data=this.sparks
    data[n++]=x;data[n++]=y;data[n++]=z;data[n++]=a;data[n++]=b;data[n++]=c
    return n
  }
  private drawLocal(time:number,phase:Float32Array,age:Float32Array,targets:readonly MonsterModel[]){
    let n=0,k=0
    const m=this.kind==='meteors', bolt=this.kind==='thunder'||this.kind==='rain'
    if(!m&&!bolt)return
    for(let i=0;i<this.count;i++){
      const {x,y,z}=this.centers[i],a=age[i],p=phase[i]
      if(m&&p===1&&a>=-.78){
        const fall=Math.min(1,Math.max(0,(.78+a)/.78)), h=1-fall**2
        this.transform.position.set(x+h*4.1,y+h*18.5+.4,z-h*3);this.transform.rotation.set(fall*4+i,fall*3,time*2)
        this.transform.scale.set(1.1,1.0,.93);this.transform.updateMatrix()
        this.objects!.setMatrixAt(k++,this.transform.matrix)
        for(let j=0;j<7;j++){
          const off=j*.075
          n=this.segment(n,x+h*4.1+off,y+h*18.5+.55,z-h*3-off,x+h*4.1+2.2+off,y+h*18.5+4.1+j*.27,z-h*3-1.55)
        }
      }
      if(m&&p===2){
        for(let j=0;j<14;j++){
          const ax=j*2.399,i0=.24+2*a, i1=i0+.32
          n=this.segment(n,x+Math.cos(ax)*i0,y+.18+2.2*a,z+Math.sin(ax)*i0,x+Math.cos(ax)*i1,y+.65+2.4*a,z+Math.sin(ax)*i1)
        }
      }
      if(bolt&&p===2&&a<.24&&a>=-.017){
        let px=x,py=y,pz=z
        for(let j=1;j<=8;j++){
          const o=y+j*1.65,nx=x+Math.sin(j*12+time*20)*.47,nz=z+Math.cos(j*19)*.42
          n=this.segment(n,px,py,pz,nx,o,nz)
          if(j%2===0)n=this.segment(n,nx,o,nz,nx+Math.sin(j*31)*1.4,o+1.8,nz+.85)
          px=nx;py=o;pz=nz
        }
      }else if(this.kind==='rain'&&p===0){
        for(const t of targets){
          const q=t.root.position
          if((q.x-x)**2+(q.z-z)**2<9&&n+6<=this.sparks.length)
            n=this.segment(n,q.x,q.y+.08,q.z,q.x+Math.sin(time*21+i)*.49,q.y+.44,q.z+.32)
        }
      }
    }
    if(m&&this.objects){this.objects.count=k;this.objects.visible=k>0;this.objects.instanceMatrix.needsUpdate=k>0}
    this.streak.geometry.setDrawRange(0,n/3);this.streak.visible=n>0
    if(n)this.streak.geometry.getAttribute('position').needsUpdate=true
  }
  private drawAura(dt:number,time:number,stage:number,targets:readonly MonsterModel[]){
    const o=this.objects!
    this.aura+=((stage===2?1:0)-this.aura)*Math.min(1,dt*5)
    o.visible=this.aura>.015;o.material.opacity=this.aura*.62
    let i=0
    for(const t of targets){
      const {x,y,z}=t.root.position
      for(let j=0;j<3&&i<9;j++){
        const u=(time*.85+j/3)%1,r=(t.data.radius+.55)*(.78+.30*u)
        this.transform.position.set(x,y+.2+u*1.9,z);this.transform.rotation.set(Math.PI/2,.15*Math.sin(time+j),time*.8+j)
        this.transform.scale.set(r,r,.7);this.transform.updateMatrix()
        o.setMatrixAt(i++,this.transform.matrix)
      }
    }
    o.count=i;o.instanceMatrix.needsUpdate=o.visible
  }
  private drawAir(time:number,wind:Vector3){
    const k=this.kind
    this.particles.visible=this.intensity>.04&&k!=='red-moon'
    if(!this.particles.visible)return
    const gale=k==='gale', wet=k==='rain'||k==='thunder', heat=k==='heat'||k==='meteors', mist=k==='fog'
    const n=WEATHER_PARTICLE_BUDGET[this.low?0:2], square=this.arena.data.boundary==='square', r=this.arena.radius
    this.particles.material.opacity=(mist?.12:.29)+(mist?.08:.33)*this.intensity
    const wrap=(v:number)=>v-Math.floor(v)
    for(let i=0;i<n;i++){
      const u=i*4,j=i*6,s=this.seeds[u],xx=this.seeds[u+1],zz=this.seeds[u+2],v=this.seeds[u+3]
      const wx=wrap(xx+time*(gale?wind.x*.10:mist?.018:.019)*(v+.42))
      const wz=wrap(zz+time*(gale?wind.z*.10:mist?.01:0)*(v+.42))
      const angle=2*Math.PI*wx,dist=r*Math.sqrt(wz)
      const x=square?(wx*2-1)*r:Math.cos(angle)*dist,z=square?(wz*2-1)*r:Math.sin(angle)*dist
      const y=this.arena.height(x,z)+.13+wrap(s+time*(wet?-.91:heat?.25:-.24))*(mist?.43:heat?4:8)
      this.air[j]=x;this.air[j+1]=y;this.air[j+2]=z
      this.air[j+3]=x+(gale?wind.x*1.6:mist?1.25:wet?.16:.075)
      this.air[j+4]=y+(wet?1.05:gale||mist?.035:.14)
      this.air[j+5]=z+(gale?wind.z*1.6:mist?.45:.075)
    }
    this.particles.geometry.setDrawRange(0,n*2);this.particles.geometry.getAttribute('position').needsUpdate=true
  }

  clearZones(){
    if(this.plane.visible&&(this.kind==='frost'||this.kind==='heat'||this.kind==='meteors'||this.kind==='rain'))this.fading=.68
    else this.plane.visible=false
    this.streak.visible=false;this.count=0
  }
  dispose(){
    this.clearZones();this.root.removeFromParent()
    if(this.scene.fog===this.haze)this.scene.fog=this.oldFog
    if(this.scene.background===this.background)this.scene.background=this.oldBackground
    this.arena.sun.intensity=this.intensitySun;this.arena.sun.color.copy(this.baseSun)
    if(this.hemisphere&&this.baseSky&&this.baseGround){this.hemisphere.color.copy(this.baseSky);this.hemisphere.groundColor.copy(this.baseGround)}
    for(const o of [this.sky,this.plane,this.streak,this.particles,this.objects]){
      if(o){o.geometry.dispose();o.material.dispose()}
    }
    this.objects?.dispose()
  }
}
