import { Color, ConeGeometry, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, SphereGeometry, Vector3, type Scene } from 'three'
import type { Arena } from '../world'
import type { Quality } from '../ui'
import type { SoundCue } from '../battle-audio'
import { TerrainVisuals } from '../combat-terrain-visuals'

export const spinName='棘輪大爆散'
export const spinTiming={sweep:.87,launch:1.01,land:1.55,fuse:2.50,stagger:.19,end:3.42}
export interface SpinTuning { count:number; throwRadius:number; sweepRadius:number; blastRadius:number; sweepDamage:number; blastDamage:number; cooldown:number; end?:number }
type Sound=(cue:SoundCue,point:Vector3,gain?:number)=>void
type Hit=(damage:number,source:Vector3)=>boolean
interface Thorn {point:Vector3;fuse:number;landed:boolean;exploded:boolean}
const owners=new WeakMap<Arena,object>()
export function claimSabotHazard(arena:Arena,owner:object){
  if(owners.has(arena))return false
  owners.set(arena,owner);return true
}
export function releaseSabotHazard(arena:Arena,owner:object){
  if(owners.get(arena)===owner)owners.delete(arena)
}
const smooth=(t:number)=>{const u=Math.max(0,Math.min(1,t));return u*u*(3-2*u)}
const clamp=(t:number)=>Math.min(1,Math.max(0,t))

export class SpinThorns {
  private age=0
  private turn=0
  private ring:Thorn[]=[]
  private readonly launchPoint=new Vector3()
  private readonly pose=new Object3D()
  private readonly axis=new Vector3()
  private readonly up=new Vector3(0,1,0)
  private readonly hitAt=new Vector3()
  private readonly fx:TerrainVisuals
  private readonly thorns:InstancedMesh
  private readonly fire:InstancedMesh
  private readonly tint=new Color()
  private readonly material:MeshStandardMaterial
  private low=false
  private sweepDone=false
  private blastHit=false
  private started=0
  private hits=0
  private blasts=0

  constructor(private readonly arena:Arena,scene:Scene,private readonly tuning:SpinTuning,private readonly sound:Sound){
    this.fx=new TerrainVisuals(scene,arena);this.fx.root.name=spinName;this.fx.root.visible=false
    this.material=new MeshStandardMaterial({color:0x516832,emissive:0x93380d,emissiveIntensity:.31,roughness:.73})
    this.thorns=new InstancedMesh(new ConeGeometry(.19,1,7),this.material,8)
    this.thorns.frustumCulled=false;this.thorns.instanceMatrix.setUsage(DynamicDrawUsage);this.thorns.count=0
    this.fire=new InstancedMesh(new SphereGeometry(1,9,6),new MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.73,depthWrite:false}),72)
    this.fire.frustumCulled=false;this.fire.instanceMatrix.setUsage(DynamicDrawUsage);this.fire.count=0;this.fire.renderOrder=6
    this.fx.root.add(this.thorns,this.fire)
  }
  setQuality(quality:Quality){this.low=quality==='low'}
  get active(){return this.ring.length>0}
  get yaw(){return this.turn}
  get elapsed(){return this.age}

  begin(at:Vector3,heading:number){
    if(this.active||owners.has(this.arena))return false
    const {count,throwRadius,blastRadius}=this.tuning
    // Cluster the impacts around the caster’s feet. On obstructions, rotate or omit points; never follow the hunter.
    for(let j=0;j<5;j++){
      const candidates:Thorn[]=[]
      for(let i=0;i<count;i++){
        const a=heading+(i+.5+j*.21)*Math.PI*2/count
        const x=at.x+Math.sin(a)*throwRadius,z=at.z+Math.cos(a)*throwRadius
        if(this.arena.edgeDistance(x,z)<blastRadius*.67||this.arena.blocksGround(x,z,.31))continue
        const y=this.arena.height(x,z)
        if(Number.isFinite(y))candidates.push({point:new Vector3(x,y,z),fuse:spinTiming.fuse+(i%2)*spinTiming.stagger,landed:false,exploded:false})
      }
      if(candidates.length<2)continue
      this.ring=candidates;break
    }
    if(!this.active)return false
    claimSabotHazard(this.arena,this);this.age=this.turn=0;this.sweepDone=this.blastHit=false;this.started++
    this.launchPoint.copy(at).y+=.80
    this.fx.root.visible=true
    this.sound('air-pressure',at,.59)
    this.paint(at)
    return true
  }

  step(dt:number,body:Vector3,previous:Vector3,player:Vector3,hit:Hit){
    if(!this.active||!(dt>0)||!Number.isFinite(dt))return
    const {sweep,launch,land}=spinTiming,old=this.age
    this.age+=dt
    const crossed=(t:number)=>old<t&&this.age>=t
    const playerAt=(t:number)=>this.hitAt.copy(previous).lerp(player,clamp((t-old)/dt))
    this.turn=-.46*smooth(this.age/.52)+(Math.PI*2+.46)*smooth((this.age-.52)/.71)
    if(crossed(sweep)&&!this.sweepDone){
      this.sweepDone=true
      const p=playerAt(sweep)
      if(Math.hypot(p.x-body.x,p.z-body.z)<=this.tuning.sweepRadius+.35&&Math.abs(p.y-body.y)<1.55)
        if(hit(this.tuning.sweepDamage,body))this.hits++
      this.sound('air-pressure',body,.84)
    }
    if(crossed(launch)){
      this.launchPoint.copy(body).y+=.85
      this.sound('thorn-volley',this.launchPoint,.9)
    }
    let explosionSound=false
    for(const thorn of this.ring){
      if(!thorn.landed&&crossed(land))thorn.landed=true
      if(thorn.exploded||!crossed(thorn.fuse))continue
      thorn.exploded=true;this.blasts++
      if(!explosionSound){this.sound('thorn-explode',thorn.point,.94);explosionSound=true}
      const p=playerAt(thorn.fuse)
      if(!this.blastHit&&Math.hypot(p.x-thorn.point.x,p.z-thorn.point.z)<=this.tuning.blastRadius+.35&&
          Math.abs(p.y-thorn.point.y)<2.15&&hit(this.tuning.blastDamage,thorn.point)){
        this.blastHit=true;this.hits++
      }
    }
    if(this.age>=(this.tuning.end??spinTiming.end))this.stop()
    else this.paint(body)
  }

  private paint(body:Vector3){
    const t=this.age,{sweep,launch,land}=spinTiming
    this.fx.quality(this.low);this.fx.begin()
    if(t<sweep){
      this.fx.ring(body.x,body.z,0,this.tuning.sweepRadius,0xffcd73,false)
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4-this.turn
        const x=Math.sin(a),z=Math.cos(a),r=this.tuning.sweepRadius-.3
        this.fx.arrow(body.x+x*r,body.z+z*r,z,-x,.46,0xffe5ab)
      }
    } else if(t<sweep+.34){
      const p=(t-sweep)/.34,r=this.tuning.sweepRadius*(.71+.29*smooth(p))
      this.fx.ring(body.x,body.z,r-.34,r,p<.46?0xffc65a:0xb96e2a,p<.65)
      this.fx.particles(body.x,body.z,r,p,0xd9b378,'burst',1.7)
    }
    let i=0,flames=0
    for(const thorn of this.ring){
      const q=thorn.point,r=this.tuning.blastRadius
      if(t<thorn.fuse){
        this.fx.ring(q.x,q.z,0,r,thorn.landed?0xff9b45:0xffda91,false,!thorn.landed)
        const pulse=1-clamp((thorn.fuse-t)/(thorn.fuse-land))
        if(thorn.landed)this.fx.ring(q.x,q.z,0,r*(.17+.83*pulse),0xfb662f,false)
        if(t<launch)continue
        const u=clamp((t-launch)/(land-launch))
        this.pose.position.copy(this.launchPoint).lerp(q,u)
        this.pose.position.y+=Math.sin(u*Math.PI)*1.02+(u===1?.34:0)
        this.axis.set((q.x-this.launchPoint.x)*(1-u),Math.cos(u*Math.PI)*2.5,(q.z-this.launchPoint.z)*(1-u)).normalize()
        if(thorn.landed){
          this.axis.set(.17,1,-.12).normalize()
          const pulseScale=.80+.15*pulse+.06*Math.sin(t*24)
          this.pose.scale.set(1+pulse*.19,pulseScale,1+pulse*.19)
          if(pulse>.57)this.fx.particles(q.x,q.z,.37,t,0xffa04c,'float',i)
        } else this.pose.scale.set(.75,.78,.75)
        this.pose.quaternion.setFromUnitVectors(this.up,this.axis);this.pose.updateMatrix()
        this.thorns.setMatrixAt(i++,this.pose.matrix)
      } else if(t<thorn.fuse+.61){
        const p=(t-thorn.fuse)/.61,front=r*(.29+.71*smooth(p*2.65))
        this.fx.ring(q.x,q.z,Math.max(0,front-.61),front,p<.28?0xffe18b:0xfa782b,p<.50)
        this.fx.particles(q.x,q.z,r,p,0xf5a246,'burst',q.x)
        if(p<.37)this.fx.ring(q.x,q.z,front*.18,front*.66,0xffaa46,false,false,Math.sin(p*Math.PI)*1.25)
        const n=this.low?5:9
        for(let j=0;j<n&&flames<72;j++){
          const u=clamp(p*1.18-(j%3)*.026),a=j*2.39996+q.x
          const life=(1-u)**1.42
          if(life<.035)continue
          const rise=Math.sqrt(u),drift=j===0?0:r*(.12+.47*u)*(.70+.30*Math.sin(j*1.7)**2)
          const x=q.x+Math.cos(a)*drift,z=q.z+Math.sin(a)*drift
          this.pose.position.set(x,this.arena.height(x,z)+.28+rise*(j===0?2.15:1.35),z)
          const size=r*(j===0?.52:.33)*life*(.69+.31*Math.min(1,rise*3.9))
          this.pose.scale.set(size,size*(j===0?1.45:1.11),size*.91)
          this.pose.rotation.set(.16*Math.sin(a),a,.14*Math.cos(a));this.pose.updateMatrix()
          this.fire.setMatrixAt(flames,this.pose.matrix)
          this.fire.setColorAt(flames++,this.tint.setHex(u<.22?j===0?0xffffb9:0xff9e3d:u<.58?0xe67a3a:0xa66f4f))
        }
      }
    }
    this.thorns.count=i;if(i)this.thorns.instanceMatrix.needsUpdate=true
    this.fire.count=flames;if(flames){this.fire.instanceMatrix.needsUpdate=true;if(this.fire.instanceColor)this.fire.instanceColor.needsUpdate=true}
    this.fx.end()
  }

  stop(){
    releaseSabotHazard(this.arena,this)
    this.ring=[];this.age=this.turn=0;this.fx.root.visible=false;this.thorns.count=this.fire.count=0
    this.fx.begin();this.fx.end()
  }
  reset(){this.stop();this.started=this.hits=this.blasts=0}
  snapshot(){return {active:this.active,age:this.age,started:this.started,hits:this.hits,blasts:this.blasts,
    tuning:{...this.tuning},points:this.ring.map(t=>({x:t.point.x,y:t.point.y,z:t.point.z,fuse:t.fuse,landed:t.landed,exploded:t.exploded}))}}
}
