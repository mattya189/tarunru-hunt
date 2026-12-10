import { Vector3 } from 'three'
import type { Arena } from '../../world'
import type { FieldId } from '../../fields'
import { FIELD_ANOMALY_RULES } from '../data/anomalies/field-contract'
import { FIELD_ANOMALY_PROFILES } from '../data/fields/field-anomaly-profiles'
import { MAX_WEATHER_ZONES, type WeatherKind } from './definitions'

const safety=FIELD_ANOMALY_RULES.coexistence
const halfPath=safety.minEscapeWidthM/2
const angularStep=Math.PI/4
const gridStep=3
type WalkGrid={points:readonly Vector3[]; links:readonly (readonly number[])[];area:number}
const grids=new WeakMap<Arena,WalkGrid>()
export const fieldZoneLimits={
  FIELD_001:[5,1],FIELD_002:[4,.9],FIELD_003:[3,.75],FIELD_004:[5,1],
  FIELD_005:[5,.92],FIELD_006:[5,1],FIELD_007:[5,1],FIELD_008:[3,.74],FIELD_009:[4,.84],
} as const satisfies Partial<Record<FieldId,readonly [number,number]>>

function legalVisualFloor(a:Arena,x:number,z:number,margin:number) {
  // Do not treat the canal scenery as a continuous platform. Restrict to the
  // conservative bridge/approach region (the engine arena itself is larger).
  if(!Object.hasOwn(fieldZoneLimits,a.data.id)&&a.data.investigation?.walkable?.(x,z,margin)===false)return false
  if(a.data.id==='FIELD_008')return Math.abs(x)+margin<=12.5 && Math.abs(z)+margin<=18
  return true
}

export class WeatherPlacement {
  private readonly pool=Array.from({length:MAX_WEATHER_ZONES},()=>new Vector3())
  readonly zones:Vector3[]=[]
  readonly direction=new Vector3()
  private readonly probe=new Vector3()
  private readonly a=new Vector3()
  private readonly b=new Vector3()
  private readonly prior=Array.from({length:MAX_WEATHER_ZONES},()=>new Vector3(Infinity,0,Infinity))
  private priorCount=0
  private readonly grid:WalkGrid
  private readonly traversal:Uint8Array
  private readonly queue:Int16Array
  readonly capacity:number
  readonly radius:number

  constructor(private readonly arena:Arena,private readonly kind:WeatherKind|'terrain',radius:number,count:number) {
    const [limit,scale]=fieldZoneLimits[arena.data.id as keyof typeof fieldZoneLimits]??[Math.max(1,Math.min(5,Math.floor(arena.radius/6))),Math.min(1,arena.radius/25)]
    this.capacity=Math.min(limit,count)
    const cached=grids.get(arena)
    if(cached)this.grid=cached
    else if(count>0) {
      const points:Vector3[]=[], cells=new Map<string,number>()
      for(let x=-arena.radius+gridStep/2;x<arena.radius;x+=gridStep){
        for(let z=-arena.radius+gridStep/2;z<arena.radius;z+=gridStep){
          if(this.fits(x,z,gridStep*.44)){
            cells.set(x.toFixed(2)+':'+z.toFixed(2),points.length)
            points.push(new Vector3(x,arena.height(x,z),z))
          }
        }
      }
      const links=points.map(p=>{
        const connected:number[]=[]
        for(let i=0;i<4;i++){
          const angle=i*Math.PI/2, dx=Math.round(Math.cos(angle))*gridStep,dz=Math.round(Math.sin(angle))*gridStep
          const v=cells.get((p.x+dx).toFixed(2)+':'+(p.z+dz).toFixed(2))
          if(v!==undefined&&this.fits(p.x+dx*.5,p.z+dz*.5,halfPath))connected.push(v)
        }
        return connected
      })
      this.grid={points,links,area:points.length*gridStep*gridStep}
      grids.set(arena,this.grid)
    } else this.grid={points:[],links:[],area:0}
    this.traversal=new Uint8Array(this.grid.points.length)
    this.queue=new Int16Array(this.grid.points.length)
    this.radius=count<=0?0:Math.min(radius*scale,Math.sqrt(this.grid.area*this.maxAreaRatio/(Math.PI*this.capacity)))
  }

  get maxAreaRatio() {return this.kind==='frost'?.25:.35}
  get walkableArea() {return this.grid.area}

  fits(x:number,z:number,clearance:number) {
    const a=this.arena
    if(a.edgeDistance(x,z)<clearance+safety.minEdgeClearanceM||!legalVisualFloor(a,x,z,clearance))return false
    this.probe.set(x,0,z)
    a.resolve(this.probe,clearance)
    if(Math.hypot(this.probe.x-x,this.probe.z-z)>=.055)return false
    if((a.data.id==='FIELD_002'||a.data.id==='FIELD_004')&&a.shotFraction) {
      const y=a.height(x,z)+.7
      for(let i=0;i<4;i++){
        const yaw=i*Math.PI/4,dx=Math.cos(yaw)*clearance,dz=Math.sin(yaw)*clearance
        this.a.set(x-dx,y,z-dz);this.b.set(x+dx,y,z+dz)
        if(a.shotFraction(this.a,this.b)<.99)return false
      }
    }
    return true
  }

  private spaced(x:number,z:number,separation:number,skip=-1) {
    for(let i=0;i<this.zones.length;i++){
      const o=this.zones[i]
      if(i!==skip&&(x-o.x)**2+(z-o.z)**2<separation*separation)return false
    }
    return true
  }

  private routes(x:number,z:number,angle:number,own:number) {
    const r=this.radius, offset=r+halfPath+safety.minSafeRadiusM
    const dx=Math.cos(angle),dz=Math.sin(angle)
    for(let sign=-1;sign<=1;sign+=2) {
      for(let travel=0;travel<offset;travel+=.72) {
        const u=x+dx*travel*sign,v=z+dz*travel*sign
        if(!this.fits(u,v,halfPath)||!this.spaced(u,v,r+halfPath,own))return false
      }
      const u=x+dx*offset*sign,v=z+dz*offset*sign
      if(!this.fits(u,v,safety.minSafeRadiusM)||!this.spaced(u,v,r+safety.minSafeRadiusM,own))return false
    }
    return true
  }

  private hasRoutes(zone:Vector3,i:number,angle:number) {
    for(let j=0;j<4;j++)if(this.routes(zone.x,zone.z,angle+j*angularStep,i))return true
    return false
  }

  private floodDry() {
    const {points,links}=this.grid
    const visited=this.traversal
    for(let i=0;i<points.length;i++)visited[i]=this.spaced(points[i].x,points[i].z,this.radius+.45)?0:1
    let largest=0
    for(let i=0;i<points.length;i++){
      if(visited[i])continue
      let head=0,tail=1
      this.queue[0]=i;visited[i]=1
      while(head<tail){
        const from=this.queue[head++],a=points[from]
        for(const next of links[from]){
          if(visited[next])continue
          const b=points[next]
          if(!this.spaced((a.x+b.x)*.5,(a.z+b.z)*.5,this.radius+.45))continue
          this.queue[tail++]=next;visited[next]=1
        }
      }
      largest=Math.max(tail,largest)
    }
    return largest>=points.length*.60
  }

  private isNewIce(x:number,z:number){
    if(this.kind!=='frost')return true
    for(let i=0;i<this.priorCount;i++){
      const p=this.prior[i]
      if(Math.hypot(x-p.x,z-p.z)<this.radius*.75)return false
    }
    return true
  }

  private add(x:number,z:number,boss:Vector3,bossRadius:number,angle:number) {
    const r=this.radius, spawn=this.arena.data.playerSpawn
    if(!this.isNewIce(x,z)||Math.hypot(x-spawn[0],z-spawn[1])<Math.max(3,r+.7)
      ||!this.fits(x,z,r+.18)||Math.hypot(x-boss.x,z-boss.z)<r+bossRadius+.9
      ||!this.spaced(x,z,r*2+safety.minEscapeWidthM))return false
    this.zones.push(this.pool[this.zones.length].set(x,this.arena.height(x,z),z))
    const valid=this.zones.every((p,i)=>this.hasRoutes(p,i,angle))
    if(!valid)this.zones.pop()
    return valid
  }

  select(player:Vector3,boss:Vector3,bossRadius:number,random:()=>number) {
    this.clear()
    const angle=random()*Math.PI*2
    this.rollWind(angle)
    if(!this.capacity||this.radius<1.1)return false
    const r=this.radius
    // The player snapshot is a candidate, not a guarantee of a hit. The initial
    // spawn and the melee access around the boss always retain clearance.
    for(let i=0;i<9;i++){
      const a=angle+i*angularStep, offset=i===0?0:Math.min(r*1.25,4.4)
      const x=player.x+Math.cos(a)*offset,z=player.z+Math.sin(a)*offset
      if(this.add(x,z,boss,bossRadius,a))break
    }
    const points=this.grid.points
    // Stable seeded sequence sampling the entire validated floor.
    const at=Math.floor(random()*points.length)
    for(let i=0;i<Math.min(70,points.length)&&this.zones.length<this.capacity;i++){
      const p=points[(at+i*17+i*i)%points.length]
      this.add(p.x,p.z,boss,bossRadius,angle)
    }
    const slots=FIELD_ANOMALY_PROFILES[this.arena.data.id as keyof typeof FIELD_ANOMALY_PROFILES]?.anchors['open-floor'].slotsXZ??[]
    for(const [x,z] of slots) {
      if(this.zones.length>=this.capacity)break
      this.add(x,z,boss,bossRadius,angle)
    }
    const minimum=this.kind==='frost'||this.kind==='rain'||this.kind==='heat'||this.kind==='meteors'?2:1
    while(this.zones.length>=minimum&&!this.floodDry())this.zones.pop()
    if(this.zones.length<minimum){this.clear();return false}
    this.priorCount=this.zones.length
    for(let i=0;i<this.priorCount;i++)this.prior[i].copy(this.zones[i])
    return true
  }

  rollWind(angle:number) { this.direction.set(Math.cos(angle),0,Math.sin(angle)) }
  indexAt(x:number,z:number) {
    for(let i=0;i<this.zones.length;i++){
      const o=this.zones[i]
      if((x-o.x)**2+(z-o.z)**2<=this.radius*this.radius)return i
    }
    return -1
  }
  clear(){this.zones.length=0}
}
