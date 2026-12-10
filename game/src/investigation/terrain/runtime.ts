import { Vector3, type Scene } from 'three'
import type { Battle } from '../../battle'
import type { HitVolume } from '../../flare/combat'
import type { Arena } from '../../world'
import { randomFor } from '../quest-generation/random'
import { WeatherPlacement } from '../weather/placement'
import type { WeatherPort } from '../weather/port'
import { Zone, type TerrainFrame } from './context'
import { terrain, terrainGeometry, type TerrainKind } from './definitions'
import { carve, drawFracture } from './effects/fracture'
import { drawGravity } from './effects/gravity'
import { drawSink } from './effects/sink'
import { drawCrystal } from './effects/crystal'
import { ShrinkingArena } from './effects/shrink'
import { drawWaves } from './effects/wave'
import { distanceSquared, segment } from './geometry'
import { TerrainVisuals } from './visuals'

export interface TerrainOptions {
  kind:TerrainKind; level:number; strength:number; seed:string; limit:number
  arena:Arena; battle:Battle; scene:Scene
  clock?:()=>number|undefined; notify?:(text:string)=>void; sound?:TerrainFrame['sound']
}
const silent=()=>{}
type Stage='idle'|'warning'|'active'|'restore'
const EPS=1e-6

export class TerrainRuntime implements WeatherPort {
  readonly monsterMultiplier=1
  private readonly random:()=>number
  private readonly placement:WeatherPlacement
  private readonly boundary?:ShrinkingArena
  private readonly visual:TerrainVisuals
  private readonly frame:TerrainFrame
  private readonly pool=Array.from({length:4},()=>new Zone())
  private readonly zones:Zone[]=[]
  private readonly temp=new Vector3()
  private readonly crystalTarget=new Vector3()
  private readonly repeat=new WeakMap<object,number>()
  private readonly defs
  private readonly level:number
  private time=0
  private due:number
  private at=0
  private stage:Stage='idle'
  private contactTime=0
  private lastImpact=-Infinity
  private cycles=0
  private restores=0
  private stopped=false

  constructor(private readonly options:TerrainOptions){
    const {kind,arena,battle,scene,seed,strength}=options
    if(!Number.isSafeInteger(options.level)||options.level<terrain[kind].unlock||![1,2,3].includes(strength))throw new RangeError('未解放の地形異変')
    const lv=this.level=Math.min(1000,options.level)
    const defs=this.defs={
      fracture:terrain.fracture.stats(lv),gravity:terrain.gravity.stats(lv),sink:terrain.sink.stats(lv),
      crystal:terrain.crystal.stats(lv),shrink:terrain.shrink.stats(lv),wave:terrain.wave.stats(lv),
    }
    this.due=Math.max(4,terrain[kind].warning+1)
    this.random=randomFor(seed+':terrain:'+kind)
    const radius=kind==='fracture'?defs.fracture.length*.5+defs.fracture.width*.5:
      kind==='gravity'?defs.gravity.radius*1.35:kind==='sink'?defs.sink.radius:
      kind==='crystal'?Math.max(1.95,defs.crystal.radius+.65):kind==='wave'?Math.min(4.5,2.8+lv*.0017):0
    this.placement=new WeatherPlacement(arena,'terrain',radius,kind==='shrink'?0:defs[kind].count)
    this.visual=new TerrainVisuals(scene,arena)
    this.frame={battle,visual:this.visual,time:0,age:0,dt:0,warning:false,warningProgress:0,safe:true,zones:this.zones,
      sound:options.sound??silent,hit:(z,d,g)=>this.hit(z,d,g),contact:(z,d)=>this.contact(z,d)}
    if(kind==='shrink'){
      this.boundary=new ShrinkingArena(arena,options.limit,
        Math.max(defs.shrink.final,terrainGeometry(arena.data.id,arena.radius).minimum,(battle.opponentGroundRadius+5.5)/arena.radius),this.pool[0])
    }
  }
  get kind(){return this.options.kind}
  private get battle(){return this.options.battle}
  private get active(){return this.stage==='active'}
  private get duration(){
    switch(this.kind){
      case 'fracture':return (this.zones.length-1)*this.defs.fracture.spacing+1.13
      case 'wave':return (this.zones.length-1)*this.defs.wave.spacing+this.maxWaveLength()/this.defs.wave.speed+1.15
      case 'gravity':return this.defs.gravity.duration
      case 'sink':return this.defs.sink.duration
      case 'crystal':return this.defs.crystal.duration
      default:return 0
    }
  }
  private maxWaveLength(){
    let length=0
    for(const z of this.zones)length=Math.max(length,z.radial?z.radius:z.lines[0].length)
    return length
  }
  quality(low:boolean){this.visual.quality(low)}
  dispose(){
    if(this.stopped)return
    this.stopped=true
    this.visual.dispose();this.placement.clear();this.zones.length=0
  }
  snapshot(){
    return {kind:this.kind,stage:this.stage,time:this.time,at:this.at,cycles:this.cycles,restores:this.restores,
      boundary:this.boundary&&{step:this.boundary.stage,radius:this.boundary.radius},area:this.placement.walkableArea,
      zones:this.zones.map(z=>({x:z.point.x,z:z.point.z,radius:z.radius,hp:z.hp,spent:z.spent,lines:z.lines,radial:z.radial}))}
  }
  private say(message:string){this.options.notify?.(terrain[this.kind].name+' · '+message)}
  private hit(z:Zone,damage:number,guardable=false){
    if(this.time-this.lastImpact<.36)return false
    this.lastImpact=this.time
    return this.battle.weatherImpact(damage,z.point,terrain[this.kind].name,!guardable,'地形')!==false
  }
  private contact(z:Zone|undefined,damage:number){
    if(!z){this.contactTime=0;return}
    this.contactTime+=this.frame.dt
    if(this.contactTime+EPS>=1){
      this.contactTime-=1
      this.battle.terrainDamageTick(damage,terrain[this.kind].name)
    }
  }
  private playWave(z:Zone,index:number,pattern:number){
    const {arena}=this.options, half=this.defs.wave.width*.5
    z.radial=pattern===2&&index===0
    if(z.radial)return
    if(pattern===1&&index===1){
      const crossing=this.pool[0]
      z.point.copy(crossing.origin)
      z.origin.copy(crossing.origin)
      z.angle=crossing.angle+Math.PI*.5
    }else z.angle+=index*2.07
    const x=z.origin.x,pz=z.origin.z,dx=Math.cos(z.angle),dz=Math.sin(z.angle)
    // Bound the corridor budget across all simultaneous paths. A fixed center
    // plus sampling toward both rims keeps architecture and the bridge solid.
    const cap=Math.min(terrainGeometry(arena.data.id,arena.radius).lane,this.placement.walkableArea*.28/(this.defs.wave.width*this.placement.zones.length))
    const extend=(sign:number)=>{
      let t=0
      for(let next=.6;next<=cap*.50;next+=.6){
        const u=x+next*dx*sign,v=pz+next*dz*sign,[sx,sz]=arena.data.playerSpawn
        if(!this.placement.fits(u,v,half+.18)||Math.hypot(u-sx,v-sz)<half+1.6)break
        t=next
      }
      return t
    }
    const a=extend(-1),b=extend(1)
    if(a+b<2.4){z.radial=true;return}
    z.lines=[segment(x-a*dx,pz-a*dz,x+b*dx,pz+b*dz)]
  }

  private plan(){
    const {arena,level}=this.options,{p,m,opponentGroundRadius}=this.battle
    if(!this.placement.select(p,m,opponentGroundRadius,this.random))return false
    const direction=this.random()*Math.PI*2, kind=this.kind
    const pattern=Math.floor(this.random()*this.defs.wave.patterns)
    const r=this.placement.radius
    for(let i=0;i<this.placement.zones.length;i++){
      const v=this.placement.zones[i],z=this.pool[i]
      z.point.copy(v);z.origin.copy(v);z.angle=direction+i*.74;z.radius=r;z.lines=[];z.radial=false
      z.hp=0;z.brokenAt=-Infinity;z.spent=false;z.direction=1
      if(kind==='fracture')carve(z,r*2*this.defs.fracture.length/(this.defs.fracture.length+this.defs.fracture.width*1.5),i>0||level>=500)
      if(kind==='gravity'){z.radius=r/1.35;if(this.defs.gravity.reverse&&(i+this.cycles)%2===1)z.direction=-1}
      if(kind==='crystal'){
        z.radius=this.defs.crystal.radius*Math.min(1,r/1.95)
        z.hp=this.defs.crystal.hp
      }
      if(kind==='wave'){
        this.playWave(z,i,pattern)
        // A width-limited bridge can only host a short wave. Leave space
        // outside each ring and account for its entire sweep envelope.
        if(z.radial)z.radius=Math.min(r,Math.sqrt(this.placement.walkableArea*.07/Math.PI))
      }
      if(arena.edgeDistance(v.x,v.z)>z.radius)this.zones.push(z)
    }
    return this.zones.length>0
  }

  private advance(t:number,safe:boolean,major:boolean){
    const rule=terrain[this.kind]
    if(this.stage==='idle'){
      if(t<this.due||!safe)return
      if(!this.plan()){this.due=t+2;return}
      this.stage='warning';this.at=t+rule.warning;this.cycles++
      this.due=t+this.defs[this.kind as Exclude<TerrainKind,'shrink'>].interval
      this.say(this.kind==='fracture'?'矢印の方向へ連鎖爆発':this.kind==='gravity'?'紫は高重力・青は反重力':
        this.kind==='wave'?'矢印が波の進路':this.kind==='crystal'?'結晶が隆起する':'ひび割れから離れる')
    }else if(this.stage==='warning'&&t+EPS>=this.at){
      if(!safe){
        this.at=t+rule.warning
        this.say('敵の攻撃を優先して延期')
        return
      }
      this.stage='active'
      this.say(this.kind==='crystal'?'結晶を破壊できる':'発動')
      if(this.kind==='gravity')this.frame.sound('air-pressure',this.zones[0].point)
      if(this.kind==='sink'||this.kind==='crystal'){
        for(const z of this.zones){
          this.frame.sound(this.kind==='sink'?'earth-slam':'crystal',z.point)
          if(distanceSquared(z.point.x,z.point.z,this.battle.p.x,this.battle.p.z)<=z.radius*z.radius)
            this.hit(z,this.kind==='sink'?this.defs.sink.damage:this.defs.crystal.damage,this.kind==='crystal')
        }
      }
    }else if(this.active&&(t>=this.at+this.duration||major||(!safe&&(this.kind==='fracture'||this.kind==='wave')))){
      this.stage='restore';this.at=t;this.restores++;this.contactTime=0
      this.say(major?'必殺技を優先して終了':'効果終了')
    }else if(this.stage==='restore'&&t-this.at>=.9){
      this.stage='idle';this.zones.length=0;this.placement.clear()
      this.due=Math.max(this.due,t+1)
    }
  }

  step(dt:number){
    if(this.stopped||this.battle.outcome)return
    this.time+=dt
    const state=this.battle.weatherStatus
    const safe=!state.major&&!state.enemyAttacking&&!state.protectedPlayer
    const f=this.frame
    f.dt=dt;f.time=this.time;f.safe=safe
    this.visual.begin()
    if(this.boundary){
      this.boundary.draw(f,this.defs.shrink,this.options.clock?.()??this.time,text=>this.options.notify?.(text),state.major)
    }else {
      this.advance(this.time,safe,state.major)
      f.age=this.time-this.at;f.warning=this.stage==='warning'
      f.warningProgress=Math.min(1,Math.max(0,1+f.age/terrain[this.kind].warning))
      if(this.stage==='warning'||this.stage==='active'){
        switch(this.kind){
          case 'fracture':drawFracture(f,this.defs.fracture,this.placement.radius);break
          case 'gravity':drawGravity(f,this.defs.gravity,this.temp);break
          case 'sink':drawSink(f,this.defs.sink,false);break
          case 'crystal':drawCrystal(f,this.defs.crystal);break
          case 'wave':drawWaves(f,this.defs.wave);break
        }
      }else if(this.stage==='restore'){
        if(this.kind==='sink')drawSink(f,this.defs.sink,true)
        if(this.kind==='crystal')drawCrystal(f,this.defs.crystal,true)
        if(this.kind==='fracture'||this.kind==='wave'||this.kind==='gravity'){
          for(const z of this.zones){
            for(const l of z.lines)this.visual.band(l.ax,l.az,l.bx,l.bz,.09,0x876348,false)
            if(this.kind==='gravity')this.visual.ring(z.point.x,z.point.z,0,z.radius*(1-f.age/.9),0x7674a9,false,true)
          }
        }
      }
    }
    this.visual.end()
  }

  walkScale(position:Vector3){
    if(!this.active||this.battle.weatherStatus.enemyAttacking||this.battle.weatherStatus.major)return 1
    if(this.kind!=='sink'&&this.kind!=='gravity')return 1
    for(const z of this.zones){
      if(distanceSquared(position.x,position.z,z.point.x,z.point.z)<=z.radius*z.radius)
        return this.kind==='sink'?1-this.defs.sink.slow:z.direction>0?1-this.defs.gravity.slow:1
    }
    return 1
  }
  bossDestination(position:Vector3,radius:number){return this.boundary?.destination(position,radius)}

  private hurt(z:Zone,damage:number){
    if(z.hp<=0||!(damage>0))return 0
    const dealt=Math.min(z.hp,Math.max(1,Math.round(damage)))
    z.hp-=dealt
    if(z.hp===0){
      z.brokenAt=this.time
      this.frame.sound('crystal',z.point)
      this.battle.terrainBlast(z.point,this.defs.crystal.burstRadius,this.defs.crystal.burstDamage)
      this.say('結晶破壊 · エネルギー放出')
    }
    return dealt
  }

  solid(from:Vector3,to:Vector3,radius:number,actor:'player'|'monster'|'rush'){
    if(this.kind!=='crystal'||!this.active||this.battle.weatherStatus.major)return false
    const dx=to.x-from.x,dz=to.z-from.z, d2=dx*dx+dz*dz
    if(d2<EPS)return false
    for(const z of this.zones){
      if(z.hp<=0)continue
      const r=z.radius+radius,x=z.point.x-from.x,depth=z.point.z-from.z
      if(x*x+depth*depth<r*r&&actor==='player'){
        // A player who was already standing on the rise can always walk out.
        if(distanceSquared(to.x,to.z,z.point.x,z.point.z)>=x*x+depth*depth)continue
      }
      const t=Math.max(0,Math.min(1,(x*dx+depth*dz)/d2))
      if(distanceSquared(from.x+t*dx,from.z+t*dz,z.point.x,z.point.z)>=r*r)continue
      if(actor==='rush')this.hurt(z,z.hp)
      if(actor==='monster'){this.hurt(z,z.hp);return false}
      return true
    }
    return false
  }

  shoot(from:Vector3,to:Vector3,damage:number){
    if(this.kind!=='crystal'||!this.active)return false
    const dx=to.x-from.x,dz=to.z-from.z,dy=to.y-from.y,a=dx*dx+dz*dz
    if(a<EPS)return false
    let first:Zone|undefined,nearest=1
    for(const z of this.zones){
      if(z.hp<=0)continue
      const x=from.x-z.point.x,depth=from.z-z.point.z
      const b=x*dx+depth*dz,c=x*x+depth*depth-z.radius*z.radius
      const det=b*b-a*c
      if(det<0)continue
      let entry=Math.max(0,(-b-Math.sqrt(det))/a)
      let exit=Math.min(1,(-b+Math.sqrt(det))/a)
      if(Math.abs(dy)>EPS){
        const lower=(z.point.y-from.y)/dy,upper=(z.point.y+this.defs.crystal.height-from.y)/dy
        entry=Math.max(entry,Math.min(lower,upper));exit=Math.min(exit,Math.max(lower,upper))
      }else if(from.y<z.point.y||from.y>z.point.y+this.defs.crystal.height)continue
      if(exit<entry||entry>nearest)continue
      first=z;nearest=entry
    }
    if(!first)return false
    this.hurt(first,damage)
    return true
  }
  strike(damage:number,volume:HitVolume,repeatKey?:object,area=false){
    if(this.kind!=='crystal'||!this.active)return 0
    if(repeatKey&&(this.repeat.get(repeatKey)??-9)>this.time-.32)return 0
    let best:Zone|undefined,score=1,amount=0
    for(const z of this.zones){
      if(z.hp<=0)continue
      this.crystalTarget.copy(z.point).y+=1.10
      const test=volume(this.crystalTarget,z.radius*.8)
      if(!Number.isFinite(test)||test>score)continue
      if(area){amount+=this.hurt(z,damage);continue}
      score=test;best=z
    }
    if(best)amount+=this.hurt(best,damage)
    if(amount&&repeatKey)this.repeat.set(repeatKey,this.time)
    return amount
  }
}

export function attachTerrain(options:TerrainOptions){
  const runtime=new TerrainRuntime(options)
  try{options.battle.installWeather(runtime)}catch(error){runtime.dispose();throw error}
  return runtime
}
