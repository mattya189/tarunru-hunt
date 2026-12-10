import {certified} from '../space/catalog'
import { Vector3, type Scene } from 'three'
import type { Arena } from '../../world'
import type { Battle } from '../../battle'
import { randomFor } from '../quest-generation/random'
import { MAX_WEATHER_ZONES, weatherId, WEATHER_FIELDS, WEATHER_TARGET, weatherStats, type WeatherKind } from './definitions'
import type { WeatherPort } from './port'
import { WeatherVisuals } from './visuals'
import { WeatherPlacement } from './placement'

export type WeatherNotice={state:'warning'|'active'|'clear';text:string}
const windMarkers=['→','↘','↓','↙','←','↖','↑','↗']
const eps=1e-7

export class WeatherRuntime implements WeatherPort {
  private time=0
  private stage=0
  private due:number
  private started=0
  private at=0
  private end=0
  private remainingDrift=0
  private puddle=-1
  private electrified=0
  private contactTime=0
  private pulse=0
  private lastImpact=-Infinity
  private lastUnsafe=-Infinity
  private alive=true
  private readonly phase=new Float32Array(MAX_WEATHER_ZONES)
  private readonly relative=new Float32Array(MAX_WEATHER_ZONES)
  private readonly deadlines=new Float64Array(MAX_WEATHER_ZONES)
  private readonly lastWalk=new Vector3()
  private readonly travel=new Vector3()
  private readonly random:()=>number
  private readonly place:WeatherPlacement
  private readonly visual:WeatherVisuals
  private readonly stats:ReturnType<typeof weatherStats>
  private checks=0
  private hits=0
  private cancelled=0
  private cycles=0

  constructor(readonly kind:WeatherKind,level:number,strength:number,seed:string,private readonly battle:Battle,
    private readonly arena:Arena,scene:Scene,private readonly notify:(n:WeatherNotice)=>void=()=>{},
    private readonly sound:(kind:WeatherKind,p:Vector3)=>void=()=>{}) {
    this.stats=weatherStats(kind,level,strength)
    this.due=this.stats.first
    this.random=randomFor(seed+':weather-deluxe:'+kind)
    this.place=new WeatherPlacement(arena,kind,this.stats.radius,this.stats.count)
    this.visual=new WeatherVisuals(scene,arena,kind,this.stats.color,MAX_WEATHER_ZONES)
  }

  get monsterMultiplier() { return this.kind==='red-moon'&&this.stage===2?1+this.stats.force:1 }
  quality(low:boolean) { this.visual.quality(low) }
  snapshot() {
    const origin=this.place.zones[0],{direction,radius}=this.place
    return {kind:this.kind,time:this.time,stage:this.stage,pulse:this.pulse,radius,phase:Array.from(this.phase.slice(0,this.place.zones.length)),
      origin:[origin?.x??0,origin?.z??0] as const, direction:[direction.x,direction.z] as const, strikeAt:this.at,
      zones:this.place.zones.map(z=>[z.x,z.z] as const),checks:this.checks,hits:this.hits,cancelled:this.cancelled,cycles:this.cycles,
      playableArea:this.place.walkableArea}
  }

  private select() {
    if(!this.place.select(this.battle.p,this.battle.m,this.battle.monster.data.radius,this.random))return false
    this.visual.zones(this.place.zones,this.place.radius,this.place.direction)
    return true
  }
  private text(state:WeatherNotice['state'],text:string){this.notify({state,text})}
  private clearZones(){this.place.clear();this.visual.clearZones();this.phase.fill(0)}
  private finish(text:string){
    this.stage=0;this.remainingDrift=0;this.contactTime=0;this.at=0
    this.clearZones()
    this.text('clear',text)
  }
  private waveEnd(delay=.8){
    this.stage=2;this.end=this.time+delay
  }
  private attack(index:number,unblockable=false) {
    this.checks++
    const p=this.battle.p
    if(this.place.indexAt(p.x,p.z)!==index||this.time-this.lastImpact<.90)return
    this.lastImpact=this.time
    if(this.battle.weatherImpact(this.stats.damage,this.place.zones[index],this.stats.name,unblockable))this.hits++
  }
  private dot(index:number,dt:number,unblockable:boolean) {
    if(index<0){this.contactTime=0;return}
    this.contactTime+=dt
    if(this.contactTime+eps>=this.stats.spacing){this.contactTime-=this.stats.spacing;this.attack(index,unblockable)}
  }

  private begin() {
    const d=this.stats
    if(d.count>0&&!this.select()){this.due=this.time+2;return}
    if(this.kind==='gale')this.place.rollWind(this.random()*Math.PI*2)
    this.cycles++;this.started=this.time;this.due=this.time+d.interval
    this.phase.fill(1);this.relative.fill(-d.warning)
    this.stage=1;this.at=this.time+d.warning;this.pulse=0
    if(this.kind==='meteors'){
      for(let i=0;i<this.place.zones.length;i++)this.deadlines[i]=this.at+d.spacing*i
    }
    const direction=windMarkers[(Math.round(Math.atan2(this.place.direction.z,this.place.direction.x)*4/Math.PI)+8)%8]
    this.text('warning',this.kind==='gale'?'暴風予告 '+direction: this.kind==='red-moon'?'赤月 · 強化予告':
      d.name+' · '+this.place.zones.length+'か所予告')
  }

  private rain(safe:boolean,major:boolean,dt:number) {
    const d=this.stats
    if(!this.place.zones.length){
      if(this.time<d.first||!safe||this.time<this.due)return
      if(this.select()){
        this.phase.fill(0);this.stage=0;this.electrified=0;this.puddle=-1;this.due=this.time+3
        this.text('clear','豪雨 · 水たまりは無害')
      }else this.due=this.time+2
      return
    }
    if(this.stage===0 && safe && this.time>=this.due) {
      if(this.electrified>=2){
        this.finish('豪雨 · 水たまり消滅');this.due=this.time+1.25;return
      }
      const p=this.battle.p
      let nearest=Infinity,next=-1
      for(let i=0;i<this.place.zones.length;i++){
        if(i===this.puddle)continue
        const o=this.place.zones[i],distance=(p.x-o.x)**2+(p.z-o.z)**2
        if(distance<nearest){nearest=distance;next=i}
      }
      if(next<0)return
      this.puddle=next;this.stage=1;this.at=this.time+d.warning;this.phase[next]=1
      this.cycles++;this.due=this.time+d.interval
      this.text('warning','豪雨 · 黄縁の水たまりに落雷')
    }
    if(this.stage===1&&this.time+eps>=this.at){
      if(!safe){this.cancelled++;this.at=this.time+d.warning;this.text('warning','豪雨 · 落雷延期')}
      else {
        this.stage=2;this.end=this.time+d.duration;this.phase[this.puddle]=2;this.electrified++
        this.sound('rain',this.place.zones[this.puddle]);this.text('active','豪雨 · 感電中')
      }
    }
    if(this.stage===2){
      if(safe)this.dot(this.place.indexAt(this.battle.p.x,this.battle.p.z)===this.puddle?this.puddle:-1,dt,false)
      if(this.time+eps>=this.end||major){
        this.stage=0;this.contactTime=0;this.phase[this.puddle]=0
        this.text('clear','豪雨 · 感電終了')
      }else {
        this.phase[this.puddle]=safe?2:3
        if(!safe)this.contactTime=0
      }
    }
    if(this.puddle>=0)this.relative[this.puddle]=this.time-this.at
  }

  private meteor(safe:boolean) {
    const zones=this.place.zones
    if(!safe&&this.time>=this.deadlines[this.pulse]){
      this.cancelled++
      for(let i=this.pulse;i<zones.length;i++)this.deadlines[i]=this.time+this.stats.warning+(i-this.pulse)*this.stats.spacing
      this.at=this.deadlines[this.pulse]
      this.text('warning','隕石雨 · 敵の攻撃を優先して延期')
    }
    for(let i=0;i<zones.length;i++){
      const age=this.time-this.deadlines[i]
      this.relative[i]=age
      this.phase[i]=i>=this.pulse?1:age<.36?2:age<1.12?3:4
    }
    if(safe&&this.pulse<zones.length&&this.time+eps>=this.deadlines[this.pulse]){
      const i=this.pulse++
      this.stage=2;this.phase[i]=2;this.sound('meteors',zones[i]);this.attack(i,true)
      this.text('active','隕石雨 · '+this.pulse+' / '+zones.length+' 着弾')
    }
    if(this.pulse>=zones.length&&this.time>=this.deadlines[zones.length-1]+1.12)this.finish('隕石雨 · 終了')
  }

  private drift(dt:number,moved:Vector3,walk:boolean,safe:boolean) {
    if(!walk||!safe){this.remainingDrift=0;return}
    const d=this.stats
    if(this.kind==='gale'){
      if(this.arena.edgeDistance(this.battle.p.x,this.battle.p.z)>1.4){
        const ease=Math.max(0,Math.min(1,(this.time-this.at)/.39,(this.end-this.time)/.49))
        this.battle.weatherDrift(this.place.direction,d.force*ease*dt)
      }
      return
    }
    if(this.place.indexAt(this.battle.p.x,this.battle.p.z)<0){this.remainingDrift=0;return}
    if(moved.lengthSq()>.000025){
      this.travel.set(moved.x,0,moved.z).normalize()
      if(this.lastWalk.lengthSq()<.01)this.lastWalk.copy(this.travel)
      else this.lastWalk.lerp(this.travel,Math.min(1,dt*12)).normalize()
      this.remainingDrift=d.force
      return
    }
    const speed=Math.min(this.remainingDrift,dt*this.remainingDrift*8)
    this.battle.weatherDrift(this.lastWalk,speed)
    this.remainingDrift=Math.max(0,this.remainingDrift-speed-dt*.18)
  }

  step(dt:number,moved:Vector3,walk:boolean){
    if(!this.alive||!(dt>0))return
    this.time+=dt
    const state=this.battle.weatherStatus
    const unsafe=state.major||state.protectedPlayer||state.enemyAttacking||(state.recovering&&this.time-this.lastImpact>.41)
    if(unsafe)this.lastUnsafe=this.time
    const safe=!unsafe
    const d=this.stats, kind=this.kind
    if(kind==='fog'){
      if(!this.stage){this.stage=2;this.text('active','濃霧 · 敵の予告と照準は有効')}
    }else if(kind==='rain')this.rain(safe,state.major,dt)
    else {
      if(this.stage===0&&this.time>=this.due&&(safe||kind==='red-moon'))this.begin()
      if(this.stage&&kind==='meteors')this.meteor(safe)
      else {
        if(this.stage===1&&this.time+eps>=this.at){
          if(!safe&&kind!=='red-moon'){
            this.cancelled++
            if(this.time-this.started>5)this.finish(d.name+' · 敵の攻撃を優先')
            else this.at=this.time+d.warning
          }else {
            this.waveEnd(d.duration)
            this.phase.fill(2)
            this.text('active',kind==='red-moon'?'赤月 · 全対象 攻撃強化':d.name+' · 発動')
            this.sound(kind,this.place.zones[0]??this.battle.p)
            if(kind==='thunder')for(let i=0;i<this.place.zones.length;i++)this.attack(i)
          }
        }
        if(this.stage===2){
          if(state.major&&kind!=='red-moon')this.finish(d.name+' · 必殺技を優先')
          else if(this.time+eps>=this.end)this.finish(kind==='red-moon'?'赤月 · 攻撃強化終了':d.name+' · 効果終了')
          else {
            if(kind==='heat')this.dot(safe?this.place.indexAt(this.battle.p.x,this.battle.p.z):-1,dt,true)
            if(kind==='gale'||kind==='frost')this.drift(dt,moved,walk,safe)
            if(kind==='heat'||kind==='frost')this.phase.fill(safe?2:3)
          }
        }
        this.relative.fill(this.time-this.at)
      }
    }
    this.visual.frame(dt,this.time,this.stage,d.visibility,this.time-this.lastUnsafe<.25,
      this.phase,this.relative,this.place.direction,this.battle.reticleTargets)
  }

  dispose(){
    if(!this.alive)return
    this.alive=false;this.stage=0;this.remainingDrift=0;this.contactTime=0
    this.clearZones();this.visual.dispose();this.text('clear','')
  }
}

export function attachWeather(opts:{
  kind:WeatherKind;level:number;strength:number;seed:string;targetCount:number;battle:Battle;arena:Arena;scene:Scene
  notify?:(n:WeatherNotice)=>void;sound?:(kind:WeatherKind,at:Vector3)=>void
}){
  const extra=opts.targetCount===1&&opts.battle.sceneModels.length===1&&certified(opts.arena.data.id,weatherId(opts.kind),2,opts.battle.sceneModels[0].data.id)
  if((!extra&&!WEATHER_FIELDS.includes(opts.arena.data.id)) || opts.targetCount<1 || opts.targetCount>(opts.kind==='red-moon'?3:1) ||
    opts.battle.sceneModels.length!==opts.targetCount || (!extra&&opts.battle.sceneModels.some(model=>model.data.id!==WEATHER_TARGET)))
    throw Error('未検証の天候・遭遇の組み合わせ')
  const w=new WeatherRuntime(opts.kind,opts.level,opts.strength,opts.seed,opts.battle,opts.arena,opts.scene,opts.notify,opts.sound)
  try{opts.battle.installWeather(w)}catch(e){w.dispose();throw e}
  return w
}
