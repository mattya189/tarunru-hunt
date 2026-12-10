import { Color, ConeGeometry, DynamicDrawUsage, InstancedMesh, MeshStandardMaterial, Object3D, Vector3, type Scene } from 'three'
import type { Arena } from '../world'
import type { Quality } from '../ui'
import type { SoundCue } from '../battle-audio'
import { TerrainVisuals } from '../combat-terrain-visuals'
import { circularGroundFits as spaceFits } from '../combat-ground'
import { claimSabotHazard, releaseSabotHazard } from './spin-thorns'

export const aerialName='天棘包囲'
export const aerialTiming={leap:.28,crest:1.10,ringLaunch:.56,plant:1.48,ringEnd:2.99,aimPose:1.90,first:2.25,second:2.83,lower:2.98,land:3.60,end:4.32}
export interface AerialTuning { cooldown:number; ringDamage:number; waveDamage:readonly [number,number]; end:number }
const radius=3.9, thornRadius=.62, laneHalf=.39, speeds=[17.5,25.5] as const, lift=3.8, gapHalf=.55
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const ease=(x:number)=>{const a=clamp(x);return a*a*(3-2*a)}
const arc=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
// Tint and just-in-time pattern are distinct without directional arrows or green guide marks.
const cueRed=0xff343d, cueDark=0x8e1726, lateRed=0xff5658
type Cue=(cue:SoundCue,p:Vector3,gain?:number)=>void
type Hit=(damage:number,source:Vector3)=>boolean
interface Ray {dx:number;dz:number;length:number;fire:number;wave:number;speed:number}
interface Thorn {p:Vector3;start:number;angle:number}
export class AerialThorns {
  private time=0
  private hits=0
  private casts=0
  private launched=0
  private ringHit=false
  private hitWaves=[false,false]
  private readonly origin=new Vector3()
  private readonly center=new Vector3()
  private readonly threat=new Vector3()
  private readonly sample=new Vector3()
  private readonly axis=new Vector3()
  private readonly up=new Vector3(0,1,0)
  private readonly pose=new Object3D()
  private readonly tint=new Color()
  private readonly fx:TerrainVisuals
  private readonly mesh:InstancedMesh
  private low=false
  private n=0
  private rings:Thorn[]=[]
  private rays:Ray[]=[]
  private gaps:number[]=[]
  private gapChoices:number[]=[]
  private gapIndices:number[]=[]
  private escape:Vector3[]=[]
  heading=0
  constructor(private readonly arena:Arena,scene:Scene,private readonly cue:Cue,private readonly tuning:AerialTuning,private readonly rng:()=>number=Math.random){
    this.fx=new TerrainVisuals(scene,arena);this.fx.root.name=aerialName;this.fx.root.visible=false
    this.mesh=new InstancedMesh(new ConeGeometry(1,1,7),new MeshStandardMaterial({color:0xffffff,roughness:.71,emissive:0x6f2513,emissiveIntensity:.38}),36)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);this.mesh.frustumCulled=false;this.mesh.count=0
    this.fx.root.add(this.mesh)
  }
  setQuality(quality:Quality){this.low=quality==='low'}
  get active(){return this.rings.length>0}
  get elapsed(){return this.time}
  get height(){const t=this.time;return lift*ease((t-aerialTiming.leap)/(aerialTiming.crest-aerialTiming.leap))*(1-ease((t-aerialTiming.lower)/(aerialTiming.land-aerialTiming.lower)))}
  private length(dx:number,dz:number){
    for(let d=1;d<13;d+=.25)if(this.arena.blocksGround(this.origin.x+dx*d,this.origin.z+dz*d,laneHalf))return d-.25
    return 13
  }
  private rayTouches(ray:Ray,x:number,z:number,r:number){
    const X=x-this.origin.x,Z=z-this.origin.z,d=X*ray.dx+Z*ray.dz
    return Math.abs(X*ray.dz-Z*ray.dx)<=laneHalf+r&&d>=-.2&&d<=ray.length+r
  }
  begin(body:Vector3,player:Vector3){
    if(this.active||!spaceFits(this.arena,player.x,player.z,.52))return false
    this.origin.copy(body);this.center.copy(player);this.center.y=this.arena.height(player.x,player.z)
    const {x,z}=this.center
    const aim=this.heading=Math.atan2(x-body.x,z-body.z)
    // Sample once per tell. Both waves use the same four fixed bearings; only the second wave is faster.
    const bias=(this.rng()-.5)*.36
    const directions=[-.43,-.15,.15,.43].map(a=>aim+a+bias+(this.rng()-.5)*.07)
    const paths=directions.map(a=>{
      const dx=Math.sin(a),dz=Math.cos(a)
      return {dx,dz,length:this.length(dx,dz)}
    })
    if(paths.some(p=>p.length<3.5))return false
    const rays=[aerialTiming.first,aerialTiming.second].flatMap((fire,wave)=>paths.map(p=>({...p,fire,wave,speed:speeds[wave]})))
    // Four discrete bearings relative to the initial threat direction. Randomize the safe pairs,
    // not the loose rotation angle: each cast presents exactly two of these four candidate exits.
    const choices=Array.from({length:4},(_,i)=>aim+Math.PI*.25+i*Math.PI*.5)
    const reach=radius+.87,pairs:number[][]=[]
    for(let left=0;left<choices.length;left++)for(let right=left+1;right<choices.length;right++)pairs.push([left,right])
    for(let i=pairs.length-1;i>0;i--){
      const j=Math.min(i,Math.floor(this.rng()*(i+1)))
      ;[pairs[i],pairs[j]]=[pairs[j],pairs[i]]
    }
    let selected:{indices:number[];gaps:number[];safe:Vector3[];rings:Thorn[]}|undefined
    for(const indices of pairs){
      const gaps=indices.map(i=>choices[i]),safe:Vector3[]=[]
      for(const a of gaps){
        const dx=Math.sin(a),dz=Math.cos(a)
        const X=x+dx*reach,Z=z+dz*reach
        if(rays.some(r=>this.rayTouches(r,X,Z,.60)))break
        let valid=true
        for(let i=1;i<=15;i++){
          const d=i*reach/15
          if(!spaceFits(this.arena,x+dx*d,z+dz*d,.57)){valid=false;break}
        }
        if(!valid)break
        safe.push(new Vector3(X,this.arena.height(X,Z),Z))
      }
      if(safe.length!==2)continue
      const rings:Thorn[]=[]
      for(let i=0;i<gaps.length;i++){
        const a=gaps[i]+gapHalf,b=(i===0?gaps[1]:gaps[0]+2*Math.PI)-gapHalf
        const segments=Math.ceil((b-a)/.52)
        for(let j=0;j<=segments;j++){
          const angle=a+(b-a)*j/segments
          const X=x+Math.sin(angle)*radius,Z=z+Math.cos(angle)*radius
          if(spaceFits(this.arena,X,Z,thornRadius))rings.push({p:new Vector3(X,this.arena.height(X,Z),Z),start:aerialTiming.ringLaunch+(j%4)*.026,angle})
        }
      }
      if(rings.length===10){selected={indices,gaps,safe,rings};break}
    }
    if(!selected||!claimSabotHazard(this.arena,this))return false
    this.rays=rays;this.rings=selected.rings;this.gaps=selected.gaps;this.escape=selected.safe
    this.gapChoices=choices;this.gapIndices=selected.indices
    this.time=0;this.ringHit=false;this.hitWaves[0]=this.hitWaves[1]=false;this.casts++
    this.fx.root.visible=true;this.cue('air-pressure',body,.62)
    this.paint()
    return true
  }
  /** Projectile t is real flight time: the tip drops before entering its low, damaging lane. */
  private heightAt(d:number){return (lift+1.0)*Math.max(0,1-d/3.1)**2+.43}
  step(dt:number,previous:Vector3,player:Vector3,hit:Hit){
    if(!this.active||!(dt>0)||!Number.isFinite(dt))return
    const old=this.time,t=this.time+=dt,cross=(point:number)=>old<point&&t>=point
    const {leap,plant,first,second,land}=aerialTiming
    if(cross(leap))this.cue('air-pressure',this.origin,.87)
    if(cross(aerialTiming.ringLaunch))this.cue('thorn-volley',this.origin,.76)
    if(cross(plant))this.cue('crystal',this.center,.82)
    if(cross(first)||cross(second)){this.launched++;this.cue('thorn-volley',this.origin,1)}
    if(cross(land))this.cue('emperor-impact',this.origin,.47)
    if(!this.ringHit&&t>=plant&&old<aerialTiming.ringEnd){
      const thorn=this.rings.find(({p})=>Math.hypot(p.x-player.x,p.z-player.z)<=thornRadius+.35&&Math.abs(player.y-p.y)<1.3)
      if(thorn&&hit(this.tuning.ringDamage,thorn.p)){this.ringHit=true;this.hits++}
    }
    for(const ray of this.rays){
      const speed=ray.speed
      if(this.hitWaves[ray.wave]||t<ray.fire||old>ray.fire+ray.length/speed)continue
      const t0=Math.max(old,ray.fire),t1=Math.min(t,ray.fire+ray.length/speed)
      if(t1<t0)continue
      const a=(t0-ray.fire)*speed,b=(t1-ray.fire)*speed,s0=clamp((t0-old)/dt),s1=clamp((t1-old)/dt)
      const vx=player.x-previous.x,vz=player.z-previous.z
      const rx=this.origin.x+ray.dx*a-previous.x-vx*s0,rz=this.origin.z+ray.dz*a-previous.z-vz*s0
      const dx=ray.dx*(b-a)-vx*(s1-s0),dz=ray.dz*(b-a)-vz*(s1-s0)
      const u=clamp(-(rx*dx+rz*dz)/Math.max(.00001,dx*dx+dz*dz))
      this.sample.copy(previous).lerp(player,s0+(s1-s0)*u)
      const d=a+(b-a)*u,x=this.origin.x+ray.dx*d,z=this.origin.z+ray.dz*d
      const y=this.arena.height(x,z)+this.heightAt(d)
      if(Math.hypot(this.sample.x-x,this.sample.z-z)>laneHalf+.35||y<this.sample.y-.1||y>this.sample.y+1.58)continue
      if(hit(this.tuning.waveDamage[ray.wave],this.threat.set(x,y,z).addScaledVector(this.axis.set(ray.dx,0,ray.dz),-1.15))){this.hitWaves[ray.wave]=true;this.hits++}
    }
    if(t>=this.tuning.end)this.stop()
    else this.paint()
  }
  private put(x:number,y:number,z:number,dx:number,dy:number,dz:number,r:number,length:number,color:number){
    if(this.n>=36)return
    this.pose.position.set(x,y,z)
    this.pose.quaternion.setFromUnitVectors(this.up,this.axis.set(dx,dy,dz).normalize())
    this.pose.scale.set(r,length,r);this.pose.updateMatrix()
    this.mesh.setMatrixAt(this.n,this.pose.matrix);this.mesh.setColorAt(this.n++,this.tint.setHex(color))
  }
  private paint(){
    const t=this.time,{x,z}=this.center,{plant,ringEnd,first,land}=aerialTiming
    this.fx.quality(this.low);this.fx.begin();this.n=0
    const glow=t>=plant?lateRed:cueRed
    if(t<ringEnd+.11)for(let i=0;i<64;i++){
      const a=i*Math.PI/32,b=(i+1)*Math.PI/32
      if(this.gaps.some(v=>arc(v,(a+b)/2)<gapHalf))continue
      const sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b)
      this.fx.band(x+sa*radius,z+ca*radius,x+sb*radius,z+cb*radius,.095,cueDark,true)
      this.fx.line(x+sa*radius,z+ca*radius,x+sb*radius,z+cb*radius,glow,.080)
    }
    for(const {p,start,angle} of this.rings){
      if(t<plant)this.fx.ring(p.x,p.z,0,thornRadius,cueRed,false,true)
      if(t<start||t>ringEnd+.19)continue
      if(t<plant){
        const f=clamp((t-start)/(plant-start)),q=ease(f)
        const fromY=this.origin.y+.97+lift*ease((start-aerialTiming.leap)/(aerialTiming.crest-aerialTiming.leap))
        const X=this.origin.x+(p.x-this.origin.x)*q,Z=this.origin.z+(p.z-this.origin.z)*q
        this.put(X,fromY*(1-f)+(p.y+.57)*f+2.52*Math.sin(f*Math.PI),Z,Math.sin(angle)*(1-f),.55-f*1.9,Math.cos(angle)*(1-f),.13,.68,0xe0a45d)
      }else{
        const sink=ease((t-ringEnd+.08)/.27)
        this.put(p.x,p.y+.55-sink*.80,p.z,Math.sin(angle)*.25,1,Math.cos(angle)*.25,.22,1.22,0xc38139)
        this.fx.ring(p.x,p.z,0,thornRadius,lateRed,false)
        if(t<plant+.22&&!this.low)this.fx.particles(p.x,p.z,.54,(t-plant)/.22,0xd4a161,'burst',angle)
      }
    }
    for(const r of this.rays){
      const x=this.origin.x,z=this.origin.z,travel=(t-r.fire)*r.speed
      if(t>=first-.98&&travel<r.length&&!(r.wave===1&&t<aerialTiming.first)){
        const d=Math.max(.25,travel)
        if(travel<0){
          const from=(r.wave===1||t<r.fire-.28)?1.1:0
          const band=(k:number,e:number,c:number)=>this.fx.band(
            x+r.dx*k,z+r.dz*k,x+r.dx*e,z+r.dz*e,laneHalf,c,true)
          if(r.wave===0)band(from,r.length,cueRed)
          else for(let k=from;k<r.length;k+=1.55)band(k,Math.min(r.length,k+.78),lateRed)
        }else{
          const X=x+r.dx*d,Z=z+r.dz*d,Y=this.arena.height(X,Z)+this.heightAt(d)
          const behind=Math.max(0,d-1.26)
          this.fx.line(x+r.dx*behind,z+r.dz*behind,X,Z,0xffb55d,this.heightAt(behind),this.heightAt(d))
          this.put(X,Y,Z,r.dx,-Math.max(0,(3.1-d)*.24),r.dz,laneHalf,.94,0xffbd62)
        }
      }
    }
    if(t>land&&t<land+.43)this.fx.particles(this.origin.x,this.origin.z,1.35,(t-land)/.43,0xcfb37b,'burst')
    this.mesh.count=this.n
    if(this.n){this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true}
    this.fx.end()
  }
  stop(){releaseSabotHazard(this.arena,this);this.rings=[];this.rays=[];this.gaps=[];this.gapChoices=[];this.gapIndices=[];this.escape=[];this.time=0;this.mesh.count=0;this.fx.root.visible=false;this.fx.begin();this.fx.end()}
  reset(){this.stop();this.hits=this.casts=this.launched=0}
  snapshot(){return {active:this.active,time:this.time,height:this.height,heading:this.heading,casts:this.casts,launched:this.launched,hits:this.hits,ringHit:this.ringHit,
    radius,ringLaunch:aerialTiming.ringLaunch,ringPlant:aerialTiming.plant,ringEnd:aerialTiming.ringEnd,gapChoices:[...this.gapChoices],gapIndices:[...this.gapIndices],center:this.center.toArray(),origin:this.origin.toArray(),escape:this.escape.map(p=>p.toArray()),rings:this.rings.map(t=>t.p.toArray()),rays:this.rays.map(r=>({...r}))}}
}
