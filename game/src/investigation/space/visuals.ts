import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh,
  ShaderMaterial, type Scene,
} from 'three'
import type { Arena } from '../../world'
import { TerrainVisuals } from '../terrain/visuals'
import type { SpaceFrame, SpaceMarker } from './definitions'

type TimedMarker=SpaceMarker & {birth?:number;fire?:number;end?:number}
const tau=2*Math.PI, violet=0xb775ff, amber=0xffda92, pearl=0xfff1c6, mint=0x97f3ff
const clamp=(n:number)=>Math.max(0,Math.min(1,n))

/** Reusable, ground-following patterned veil. Sector and rectangle geometry come directly
 * from the collision snapshot. Hatch/stipple remain distinct without hue perception. */
class Veil {
  private readonly p=new Float32Array(16000*3)
  private readonly s=new Float32Array(16000*2)
  private readonly pos=new BufferAttribute(this.p,3).setUsage(DynamicDrawUsage)
  private readonly state=new BufferAttribute(this.s,2).setUsage(DynamicDrawUsage)
  private readonly geo=new BufferGeometry()
  private readonly mat=new ShaderMaterial({transparent:true,side:DoubleSide,forceSinglePass:true,depthWrite:false,
    uniforms:{time:{value:0},notice:{value:0},radius:{value:0},round:{value:0}},vertexShader:`
      attribute vec2 status; varying vec2 vXZ; varying vec2 vStatus;
      void main(){ vXZ=position.xz; vStatus=status; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,fragmentShader:`
      uniform float time; uniform float notice; uniform float radius; uniform float round; varying vec2 vXZ; varying vec2 vStatus;
      void main(){ if(round>.5 && dot(vXZ,vXZ)>radius*radius)discard; vec2 q=vXZ*.8;
        float hatch=1.-smoothstep(.05,.17,abs(fract(q.x+q.y)-.5));
        float dotMark=1.-smoothstep(.05,.17,length(fract(q)-.5));
        float ink=mix(dotMark,hatch,vStatus.x);
        vec3 hue=mix(vec3(1.,.77,.39),vec3(.34,.10,.52),vStatus.x);
        float trace=(1.-smoothstep(.04,.13,abs(fract((q.x-q.y)*.46-time*.38)-.5)))*vStatus.y*notice;
        gl_FragColor=vec4(mix(hue,vec3(.94,.78,1.),trace*.65),.11+ink*.32+trace*.18);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `})
  readonly mesh=new Mesh(this.geo,this.mat)
  private n=0
  constructor(private arena:Arena){
    this.geo.setAttribute('position',this.pos);this.geo.setAttribute('status',this.state)
    this.mesh.frustumCulled=false;this.mesh.renderOrder=3
  }
  begin(t:number,warning:boolean){
    this.n=0;this.mat.uniforms.time.value=t;this.mat.uniforms.notice.value=+warning
    this.mat.uniforms.radius.value=this.arena.radius;this.mat.uniforms.round.value=this.arena.data?.boundary==='square'?0:1
  }
  private vertex(x:number,z:number,m:SpaceMarker){
    const i=this.n++
    this.p[i*3]=x;this.p[i*3+1]=this.arena.height(x,z)+.043;this.p[i*3+2]=z
    this.s[i*2]=+m.active;this.s[i*2+1]=m.next?1:0
  }
  tile(m:SpaceMarker){
    const angle=m.angle??0,c=Math.cos(angle),s=Math.sin(angle),r=m.r
    if(m.shape==='sector'){
      const arc=m.arc??tau,segments=Math.ceil(Math.abs(arc)*12),nr=4
      for(let i=0;i<segments;i++){
        const a=angle-arc/2+arc*i/segments,b=a+arc/segments
        const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
        for(let k=0;k<nr;k++){
          if(this.n+6>this.p.length/3)return
          const ri=r*k/nr,ro=r*(k+1)/nr
          this.vertex(m.x+ca*ri,m.z+sa*ri,m);this.vertex(m.x+ca*ro,m.z+sa*ro,m);this.vertex(m.x+cb*ro,m.z+sb*ro,m)
          this.vertex(m.x+ca*ri,m.z+sa*ri,m);this.vertex(m.x+cb*ro,m.z+sb*ro,m);this.vertex(m.x+cb*ri,m.z+sb*ri,m)
        }
      }
    }else{
      const l=m.length??2*r,w=m.width??2*r,nx=Math.max(1,Math.min(12,Math.ceil(l/2))),nz=Math.max(1,Math.min(12,Math.ceil(w/2)))
      for(let i=0;i<nx;i++)for(let k=0;k<nz;k++){
        if(this.n+6>this.p.length/3)return
        for(let j=0;j<6;j++){
          const u=l*((i+(j===1||j===2||j===4?1:0))/nx-.5),v=w*((k+(j===2||j===4||j===5?1:0))/nz-.5)
          this.vertex(m.x+c*u-s*v,m.z+s*u+c*v,m)
        }
      }
    }
  }
  end(){
    this.geo.setDrawRange(0,this.n)
    if(!this.n)return
    for(const a of [this.pos,this.state]){a.clearUpdateRanges();a.addUpdateRange(0,this.n*a.itemSize);a.needsUpdate=true}
  }
  dispose(){this.geo.dispose();this.mat.dispose()}
}

export class SpaceVisuals {
  private readonly fx:TerrainVisuals
  private readonly veil:Veil
  private readonly bg:Color|null
  private readonly fog:Color|null
  private readonly sun:Color
  private readonly ambient=new Color()
  private low=false
  private disposed=false
  constructor(private scene:Scene,private arena:Arena){
    this.fx=new TerrainVisuals(scene,arena);this.fx.root.name='investigation-space'
    this.veil=new Veil(arena);this.fx.root.add(this.veil.mesh)
    this.bg=scene.background instanceof Color?scene.background.clone():null
    this.fog=scene.fog?.color.clone()??null;this.sun=arena.sun.color.clone()
  }
  quality(low:boolean){this.low=low;this.fx.quality(low)}
  private sky(t:number,hex:number){
    this.ambient.setHex(hex)
    if(this.bg&&this.scene.background instanceof Color)this.scene.background.copy(this.bg).lerp(this.ambient,t*.82)
    if(this.fog&&this.scene.fog)this.scene.fog.color.copy(this.fog).lerp(this.ambient,t*.59)
    this.arena.sun.color.copy(this.sun).lerp(this.ambient,t*.34)
  }
  /** Broken pearl border denotes the NEXT safe cell; its current floor pattern is unchanged. */
  private futureBorder(m:SpaceMarker){
    const f=this.fx,a=m.angle??0,c=Math.cos(a),s=Math.sin(a),r=m.r
    const stroke=(x:number,z:number,u:number,v:number)=>{
      if(this.arena.data?.boundary!=='square'&&(Math.hypot(x,z)>this.arena.radius+.01||Math.hypot(u,v)>this.arena.radius+.01))return
      f.line(x,z,u,v,pearl,.13)
    }
    const dash=(x:number,z:number,u:number,v:number)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-z)/1.12))
      for(let i=0;i<n;i++){const l=i/n,h=(i+.62)/n;stroke(x+(u-x)*l,z+(v-z)*l,x+(u-x)*h,z+(v-z)*h)}
    }
    if(m.shape==='sector'){
      const span=m.arc??tau,a0=a-span*.5,a1=a+span*.5
      for(const q of [a0,a1])dash(m.x,m.z,m.x+r*Math.cos(q),m.z+r*Math.sin(q))
      const n=Math.max(3,Math.ceil(r*span/1.12))
      for(let i=0;i<n;i++){const q=a0+i*span/n,h=q+.62*span/n;stroke(m.x+r*Math.cos(q),m.z+r*Math.sin(q),m.x+r*Math.cos(h),m.z+r*Math.sin(h))}
    }else{
      const l=(m.length??2*r)/2,w=(m.width??2*r)/2
      for(let k=-1;k<=1;k+=2){
        dash(m.x-c*l-k*s*w,m.z-s*l+k*c*w,m.x+c*l-k*s*w,m.z+s*l+k*c*w)
        dash(m.x+k*c*l+s*w,m.z+k*s*l-c*w,m.x+k*c*l-s*w,m.z+k*s*l+c*w)
      }
    }
  }
  private sanctuary(m:SpaceMarker,t:number){
    const {x,z,r}=m, col=m.type==='cleanse'?mint:pearl,f=this.fx
    f.ring(x,z,r*.94,r,col,true);f.ring(x,z,0,r*.78,col,false,true)
    for(let i=0;i<8;i++){
      const a=t*.16+tau*i/8,c=Math.cos(a),s=Math.sin(a)
      const qx=x+c*r*.88,qz=z+s*r*.88
      f.line(qx+s*.2,qz-c*.2,x+c*r*.74,z+s*r*.74,col)
      f.line(qx-s*.2,qz+c*.2,x+c*r*.74,z+s*r*.74,col)
      if(m.active)f.line(x+c*r,z+s*r,x+c*r*.66,z+s*r*.66,col,.12,r*.58)
    }
    f.particles(x,z,r,t,col,'restore',2)
    if(m.angle!==undefined)f.arrow(x,z,Math.cos(m.angle),Math.sin(m.angle),r*.67,col)
  }
  private emitter(m:TimedMarker,t:number){
    const {x,z}=m,a=m.angle??0,w=Math.max(.24,m.r*.18),h=m.length??Math.max(3,Math.min(6,m.r*2)),c=Math.cos(a+Math.PI/2),s=Math.sin(a+Math.PI/2)
    const f=this.fx,grow=clamp((t-(m.birth??(t-.8)))/.55)*clamp(((m.end??Infinity)-t)/.20),k=grow*(.90+.1*Math.sin(t*3))
    f.line(x,z,x-c*w*k,z-s*w*k,violet,.1,h*.38);f.line(x-c*w*k,z-s*w*k,x,z,violet,h*.38,h)
    f.line(x,z,x+c*w*k,z+s*w*k,0xffeaff,.1,h*.58);f.line(x+c*w*k,z+s*w*k,x,z,0xffeaff,h*.58,h)
    f.line(x,z,x+c*w*.16,z+s*w*.16,0xf3ceff,h*.12,h*.88)
    f.stone(x,z,h*.52,w*.62*grow,h*.40*grow,0x62238b,a+t*.4,.14)
  }
  private marker(m:TimedMarker,t:number){
    if(Number.isFinite(m.end)&&t>=m.end!)return
    const f=this.fx,{x,z,r}=m
    if(m.type==='tile'){this.veil.tile(m);return}
    if(m.type==='safe'||m.type==='cleanse'){this.sanctuary(m,t);return}
    if(m.type==='rift'){this.emitter(m,t);return}
    if(m.type==='beam'||(m.type==='crack'&&m.length!==undefined)){
      const a=m.angle??0,c=Math.cos(a),s=Math.sin(a),l=(m.length??2*r)/2,w=(m.width??1.6)*.5
      const ax=x-c*l,az=z-s*l,bx=x+c*l,bz=z+s*l,col=m.active?0xffecff:violet
      f.band(ax,az,bx,bz,w,col,m.active)
      if(m.active){
        for(let i=-1;i<=1;i++)f.line(ax+s*w*i*.8,az-c*w*i*.8,bx+s*w*i*.8,bz-c*w*i*.8,col,.45+.2*(1-Math.abs(i)))
      }else for(let i=-.72;i<=.72;i+=.36)f.arrow(x+c*l*i,z+s*l*i,c,s,Math.min(1.15,l*.20),col)
      return
    }
    if(m.type==='wave'){f.ring(x,z,Math.max(0,r-.36),r,m.active?pearl:amber,true,false,.23);return}
    f.ring(x,z,r*.92,r,violet,true,!m.active)
    for(let i=0;i<5;i++){
      const a=tau*i/5+x,c=Math.cos(a),s=Math.sin(a)
      f.line(x+c*r*.13,z+s*r*.13,x+(c-s*.2)*r*.47,z+(s+c*.2)*r*.47,violet)
      f.line(x+(c-s*.2)*r*.47,z+(s+c*.2)*r*.47,x+c*r*.83,z+s*r*.83,violet)
    }
    f.particles(x,z,r,t,violet,'float',x)
  }
  private firmament(t:number,blend:number,phase:number){
    if(blend<.015)return
    const f=this.fx,R=this.arena.radius,amount=this.low?5:12
    for(let i=0;i<amount;i++){
      const a=i*2.39996+t*.018,d=R*(.78+.04*(i%4)),x=Math.cos(a)*d,z=Math.sin(a)*d
      if(phase!==1){
        const size=(.3+(i%3)*.19)*blend
        f.stone(x,z,3.7+(i%4)*.91+Math.sin(t*.43+i)*.4,size,size*1.33,0x745385,a,t*.12+i)
      }
      const p=a+.22
      f.line(x,z,Math.cos(p)*d,Math.sin(p)*d,phase===1?0x8e809e:0xac68df,blend*(7+.6*Math.sin(a)),blend*(7+.6*Math.sin(p)))
    }
    if(phase>=3){
      const steps=this.low?30:72,height=phase===4?12:10,span=R*(phase===4?.55:.30)
      for(let i=0;i<steps;i++){
        const a=i/steps*tau,b=(i+1)/steps*tau
        const x=R*.50+span*Math.cos(a),z=span*Math.sin(a)*.24,xx=R*.50+span*Math.cos(b),zz=span*Math.sin(b)*.24
        const ya=height+Math.sin(3*a+t*.36)*.55,yb=height+Math.sin(3*b+t*.36)*.55
        f.line(x,z,xx,zz,phase===4?0xff799c:0xbca0e5,ya,yb)
        if(i%3===0)f.line(x,z,x+.35,zz+.1,0xb488dc,ya,ya-.6)
      }
    }
  }
  render(frame:SpaceFrame){
    if(this.disposed)return
    const t=frame.time,k=frame.kind,p=frame.phase,A=clamp(frame.alien),q=clamp(frame.progress),f=this.fx
    f.begin();this.veil.begin(t,frame.stage==='warning')
    if(k==='collapse'){
      const target=p===1?.24:p===2?.63:p===3?.75:.88
      const before=p===1?0:p===2?.24:p===3?.63:.75
      const blend=frame.stage==='transition'?before+(target-before)*q:target
      this.sky(blend,p===4?0x8a254f:p===3?0x494570:p===2?0x45255d:0x4b4c60)
      this.firmament(t,blend,p)
    }else if(k==='invasion'){
      this.sky(A,0x402051);this.firmament(t,A,0)
      if(A>.01&&A<.99){const r=this.arena.radius*A;f.ring(0,0,Math.max(0,r-.25),r,0xb58ddb,true)}
    }else this.sky(k==='sanctuary'&&frame.stage==='warning'?.37*q:0,0x584e65)
    for(const m of frame.markers){
      this.marker(m,t)
      if(m.type==='tile'&&frame.stage==='warning'&&m.next===false)this.futureBorder(m)
      if(m.type==='beam'&&!m.active){
        const target=frame.markers.find(v=>v.type==='crack'&&v.next&&v.x===m.x&&v.z===m.z)
        if(target&&((m as TimedMarker).fire??Infinity)>t){
          const from=m.angle??0,to=target.angle??from,delta=Math.atan2(Math.sin(to-from),Math.cos(to-from)),dist=(m.length??0)*.43
          for(let j=0;j<8;j++){
            const a=from+delta*j/8,b=from+delta*(j+1)/8
            f.line(m.x+dist*Math.cos(a),m.z+dist*Math.sin(a),m.x+dist*Math.cos(b),m.z+dist*Math.sin(b),pearl)
          }
          if(Math.abs(delta)>.05)f.arrow(m.x+dist*Math.cos(to),m.z+dist*Math.sin(to),-Math.sin(to)*Math.sign(delta),Math.cos(to)*Math.sign(delta),.65,pearl)
        }
      }
    }
    this.veil.end();f.end()
  }
  dispose(){
    if(this.disposed)return
    this.disposed=true;this.sky(0,0)
    this.veil.dispose();this.fx.dispose()
  }
}
