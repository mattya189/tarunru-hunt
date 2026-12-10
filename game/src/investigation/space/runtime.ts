import {Vector3,type Scene} from 'three'
import type {Battle} from '../../battle'
import type {Arena} from '../../world'
import type {SoundCue} from '../../battle-audio'
import type {WeatherPort} from '../weather/port'
import {randomFor} from '../quest-generation/random'
import {spaceDefinitions,spaceId,spaceStats,type SpaceFrame,type SpaceKind,type SpaceMarker} from './definitions'
import {fieldPolicy,spaceFits} from './fields'
import {SpaceVisuals} from './visuals'

export interface SpaceOptions {kind:SpaceKind;level:number;strength:number;seed:string;limit:number;arena:Arena;battle:Battle;scene:Scene;clock?:()=>number|undefined;notify?:(text:string)=>void;gauge?:(label:string,value:number|null)=>void;sound?:(cue:SoundCue,at:Vector3)=>void}
type Mark=SpaceMarker & {baseX:number;baseZ:number;birth:number;fire:number;end:number;spent:boolean;motion:number;baseAngle:number;turn:number}
type Point={x:number,z:number}
const TAU=Math.PI*2, clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x)), distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
const angleDelta=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
export class SpaceRuntime implements WeatherPort {
 readonly monsterMultiplier=1
 readonly stats:ReturnType<typeof spaceStats>
 private rng:()=>number
 private visual:SpaceVisuals
 private markers:Mark[]=[]
 private frame:SpaceFrame
 private v=new Vector3()
 private end=0
 private tickSum=0
 private t=0
 private next=0
 private lastUi=''
 private lastGauge=-1
 private stageAt=0
 private stageDuration=0
 private phase=0
 private announcePhase=0
 private phaseLockUntil=0
 private phaseBlendAt=0
 private iteration=0
 private counterWindow=0
 private counterPending=false
 private reservationGrace=0
 private deferral=0
 private skipped=0
 private postponed=0
 private impacts=0
 private normPhase=0
 private measure=0
 private gaugeLock=0
 private flip=0
 private grace=0
 private pulse=''
 private dead=false
 private alien=0
 private lastHudSecond=-1
 constructor(private o:SpaceOptions){
   if(!Number.isSafeInteger(o.level)||o.level<spaceDefinitions[o.kind].unlock||!(o.limit>0)||![1,2,3].includes(o.strength))throw Error('未解放または不正な特殊空間')
   this.stats=spaceStats(o.kind,o.level);this.rng=randomFor(o.seed+':space:'+o.kind)
   this.visual=new SpaceVisuals(o.scene,o.arena)
   this.frame={kind:o.kind,time:0,phase:0,alien:0,stage:'idle',progress:0,markers:this.markers}
   switch(o.kind){
    case 'invasion':this.next=this.stats.normalTime;break
    case 'rift':this.next=4;break
    case 'reversal':this.makeTiles();this.next=this.stats.flipInterval;break
    case 'sanctuary':this.makeSanctuary();this.next=this.stats.waveInterval;break
    case 'miasma':this.makePools(true);this.next=16;break
    case 'collapse':this.phase=1;this.next=5;break
   }
 }
 private get b(){return this.o.battle}
 private get ar(){return this.o.arena}
 get kind(){return this.o.kind}
 get spaceAttackTempo(){return this.kind==='invasion'&&this.normPhase===1?1+this.stats.speed:1}
 get spaceHunterPower(){return this.kind==='invasion'&&this.normPhase===1?1+this.stats.attack:1}
 spaceBreather(){if(this.counterPending&&!this.b.spaceReserved){this.counterPending=false;this.counterWindow=this.t+1.5}return this.t<this.counterWindow}
 quality(low:boolean){this.visual.quality(low)}
 dispose(){if(this.dead)return;this.dead=true;this.markers.length=0;this.frame.stage='idle';this.alien=0;this.normPhase=0;this.counterPending=false;this.counterWindow=0;this.measure=0;this.o.gauge?.('怪物瘴気',null);this.visual.dispose()}
 snapshot(){return {...this.frame,time:this.t,phase:this.phase,alien:this.alien,markers:this.markers.map(m=>({...m})),next:this.next,impactCount:this.impacts,postponed:this.postponed,skipped:this.skipped,pulse:this.pulse,gauge:this.measure,disposed:this.dead}}
 private say(text:string,sound?:SoundCue){if(text!==this.lastUi){this.lastUi=text;this.o.notify?.(text)}if(sound)this.o.sound?.(sound,this.b.p)}
 private mark(type:Mark['type'],x:number,z:number,r:number,active=false):Mark{
   const m:Mark={type,x,z,r,active,baseX:x,baseZ:z,birth:this.t,fire:Infinity,end:Infinity,spent:false,motion:this.rng()*TAU,baseAngle:0,turn:0}
   this.markers.push(m);return m
 }
 private setStage(s:SpaceFrame['stage'],duration=0){this.frame.stage=s;this.stageAt=this.t;this.stageDuration=duration;this.end=this.t+duration}
 private clear(){this.markers.length=0;this.tickSum=0;this.pulse='';this.setStage('idle')}
 private fits(x:number,z:number,r:number){return spaceFits(this.ar,x,z,r)}
 private path(a:Point,b:Point,margin=.55){
   const length=distance(a,b),n=Math.max(1,Math.ceil(length/.65)),boss=this.b.m,body=this.b.opponentGroundRadius
   for(let i=1;i<=n;i++){const f=i/n,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f
     if(!this.fits(x,z,margin)||Math.hypot(x-boss.x,z-boss.z)<body+margin)return false}
   return true
 }
 private walkBudget(seconds:number){return Math.max(0,seconds-.40)*Math.min(3.5,this.b.weapon.walk*.60)}
 /** Conservative straight-line escape only; obstacle detours are never presumed. */
 private reachable(mark:Point,r:number,warning:number){
   const p=this.b.p,len=distance(p,mark),entry=Math.max(0,len-Math.max(.15,r-.9)),budget=this.walkBudget(warning)
   if(entry>budget+.01)return false
   if(!entry)return this.fits(p.x,p.z,.5)&&distance(p,this.b.m)>this.b.opponentGroundRadius+.5
   const d=entry/len;return this.path(p,{x:p.x+(mark.x-p.x)*d,z:p.z+(mark.z-p.z)*d})
 }
 private circle(center:Point,lo:number,hi:number,r:number,type:Mark['type'],needPath=false){
   for(let i=0;i<64;i++){
     const a=this.rng()*TAU,d=lo+this.rng()*Math.max(0,hi-lo),x=center.x+Math.cos(a)*d,z=center.z+Math.sin(a)*d
     if(!this.fits(x,z,r+.20)||Math.hypot(x-this.b.m.x,z-this.b.m.z)<this.b.opponentGroundRadius+Math.min(r,2))continue
     if(this.markers.some(m=>distance(m,{x,z})<r+m.r+.5))continue
     if(needPath&&!this.reachable({x,z},r,3))continue
     return this.mark(type,x,z,r)
   }
 }
 private damage(m:Point,amount:number,note:string,throughGuard=true){
   if(this.t<this.reservationGrace||this.b.spaceReserved||this.b.outcome)return
   this.v.set(m.x,this.ar.height(m.x,m.z),m.z)
   const hit=this.b.weatherImpact(amount,this.v,note,throughGuard,'空間')
   if(hit)this.impacts++
 }
 private dot(inside:boolean,dt:number){
   if(!inside||this.t<this.reservationGrace||this.b.spaceReserved){this.tickSum=0;return}
   this.tickSum+=dt
   if(this.tickSum>=1){this.tickSum-=1;this.b.terrainDamageTick(this.stats.dot,spaceDefinitions[this.kind].name);this.impacts++}
 }
 private inMarker(m:SpaceMarker,p:Point,extra=0){
   if(m.type==='beam'||m.type==='crack'||m.shape==='rect'){
     const a=m.angle??0,dx=p.x-m.x,dz=p.z-m.z
     return Math.abs(dx*Math.cos(a)+dz*Math.sin(a))<=(m.length??0)/2+extra &&
       Math.abs(-dx*Math.sin(a)+dz*Math.cos(a))<=(m.width??0)/2+extra
   }
   if(m.shape==='sector'){return distance(m,p)<=m.r+extra&&Math.abs(angleDelta(Math.atan2(p.z-m.z,p.x-m.x),m.angle??0))<=(m.arc??0)/2}
   return distance(m,p)<=m.r+extra
 }
 private correctedRadius(base:number,safe=false){
   const policy=fieldPolicy(this.ar.data),scale=policy.corrections?.[spaceId(this.kind)]?.radius??1
   return Math.max(safe?Math.sqrt(Math.max(0,policy.minSafeArea??0)/Math.PI):0,Math.min(base*clamp(scale,.5,1.5),this.ar.radius*.27))
 }
 private correctedCount(base:number){
   const scale=fieldPolicy(this.ar.data).corrections?.[spaceId(this.kind)]?.count??1
   return Math.max(1,Math.min(5,Math.round(base*clamp(scale,.5,1.5))))
 }
 private makePools(clean:boolean){
   this.markers.length=0
   const count=this.correctedCount(clean?this.stats.pools:Math.min(this.kind==='collapse'?3:4,this.stats.pools)),r=this.correctedRadius(Math.min(this.stats.poolRadius,this.ar.radius*.15))
   if(clean){this.circle(this.b.p,1,7,Math.min(3.5,r),'cleanse',true)
     if(this.stats.level>=500)this.circle({x:0,z:0},3,this.ar.radius*.58,Math.min(3.4,r),'cleanse')}
   const capacity=Math.max(1,Math.floor((this.ar.data.boundary==='square'?4:Math.PI)*this.ar.radius**2*.28/(Math.PI*r*r)))
   for(let i=0;i<Math.min(count,capacity);i++)this.circle(i===0?this.b.p:{x:0,z:0},i===0?2:1,i===0?8:this.ar.radius*.7,r,'hazard')
   for(const m of this.markers){
     m.active=true
     if(m.type==='hazard'){m.width=m.r;if(clean&&this.stats.level>=100)m.r*=.72}
   }
 }
 private drift(dt:number,speed:number){
   if(!speed)return
   for(const m of this.markers){
     if(m.type!=='safe'&&m.type!=='hazard')continue
     const wave=this.t*.22+m.motion
     const dx=Math.cos(wave)*speed*dt,dz=Math.sin(wave)*speed*dt,x=m.x+dx,z=m.z+dz
     if(this.fits(x,z,m.r+.2)&&!this.markers.some(n=>n!==m&&distance(n,{x,z})<n.r+m.r+.25)) {m.x=x;m.z=z}
   }
 }
 private invasion(dt:number){
   const s=this.stats
   if(this.t>=this.next){
     if(!this.normPhase){this.normPhase=1;this.makePools(false);this.next=this.t+s.invasionTime;this.setStage('active',s.invasionTime);this.say('異界侵食 · 今が攻撃の好機','crystal')}
     else{this.normPhase=0;this.clear();this.next=this.t+s.normalTime;this.counterPending=true;this.say('異界が退いた · 反撃の機会','air-pressure')}
   }else if(this.next-this.t<=2&&this.frame.stage!=='warning'){this.setStage('warning',2);this.say(this.normPhase?'通常空間に戻る':'異界切替まで2秒','air-pressure')}
   this.alien+=clamp((this.normPhase?1:0)-this.alien,-dt/1.2,dt/1.2)
   if(this.normPhase){if(s.level>=500)this.drift(dt,.16);this.dot(this.markers.some(m=>this.inMarker(m,this.b.p)),dt)}
   const sec=Math.ceil(this.next-this.t)
   if(sec!==this.lastHudSecond){this.lastHudSecond=sec;this.say((this.normPhase?'異界終了':'異界侵食')+'まで '+sec+'秒')}
 }
 /** Fixed center, direction, end angle and timings are all selected BEFORE the warning. */
 private buildRifts(n:number,dmg:number,warn:number,turn:boolean){
   const p=this.b.p,base=this.rng()*TAU,half=Math.min(8.5,this.ar.radius*.40)
   for(let i=0;i<n;i++){
     const a=base+i*(n===2?Math.PI*.5:1.18),side=i===0?0:(i%2?1:-1)*1.8
     const x=p.x-Math.sin(a)*side,z=p.z+Math.cos(a)*side
     if(!this.fits(x,z,.5))continue
     const len=(dir:number)=>{let d=0;for(let j=.5;j<=half;j+=.5){if(!this.fits(x+Math.cos(a)*j*dir,z+Math.sin(a)*j*dir,this.stats.riftWidth*.51))break;d=j}return d}
     const l=len(-1),r=len(1);if(l+r<4)continue
     const cx=x+Math.cos(a)*(r-l)/2,cz=z+Math.sin(a)*(r-l)/2
     const m=this.mark('beam',cx,cz,this.stats.riftWidth/2);m.angle=m.baseAngle=a;m.length=l+r;m.width=this.stats.riftWidth
     m.turn=turn&&i===n-1?(this.rng()<.5?-1:1)*.48:0;m.fire=this.t+warn+i*.88;m.end=m.fire+(m.turn ? .8 : .52);m.motion=dmg
     if(m.turn){const target=this.mark('crack',cx,cz,m.r);target.angle=a+m.turn;target.length=m.length;target.width=.13;target.fire=m.fire;target.end=m.end;target.next=true}
     const portal=this.mark('rift',x-Math.cos(a)*l,z-Math.sin(a)*l,1.1);portal.angle=a;portal.fire=m.fire;portal.end=m.end
   }
   if(!this.markers.some(m=>m.type==='beam'))return false
   // A guaranteed route clearing ALL paths is stricter than relying on dodge invulnerability.
   for(let i=0;i<24;i++){
     const a=i*TAU/24,span=this.walkBudget(warn),q={x:p.x+Math.cos(a)*span,z:p.z+Math.sin(a)*span}
     if(this.path(p,q)&&this.markers.every(m=>m.type!=='beam'||[0,.2,.4,.6,.8,1].every(k=>!this.inMarker({...m,angle:m.baseAngle+m.turn*k},q,.58))))return true
   }
   this.markers.length=0;return false
 }
 private riftStep(){
   if(this.frame.stage==='idle'&&this.t>=this.next){this.clear()
     if(this.blocked()||!this.buildRifts(this.stats.count,this.stats.riftDamage,this.stats.riftWarning,this.stats.level>=500)){this.next=this.t+2;this.postponed++;return}
     this.setStage('warning',this.stats.riftWarning);this.say('断裂予告 · 地面の線と回転の終点を確認','crystal')
   }
   if(!this.markers.length)return
   if(this.blocked()){this.postponed++;this.clear();this.next=this.t+3;return}
   this.updateBeams()
   if(this.markers.every(m=>this.t>=m.end)){this.clear();this.next=this.t+this.stats.riftInterval}
 }
 private updateBeams(){
   for(const m of this.markers){m.active=this.t>=m.fire&&this.t<m.end
     if(!m.active||m.type!=='beam')continue
     this.frame.stage='active';m.angle=m.baseAngle+m.turn*clamp((this.t-m.fire)/(m.end-m.fire))
     if(!m.spent&&this.inMarker(m,this.b.p)){m.spent=true;this.damage(m,m.motion,'時空断裂')}
   }
 }
 private makeTiles(){
   this.markers.length=0
   const r=this.ar.radius,m=spaceStats('reversal',this.o.level),hi=m.cells>=8
   if(!this.ar.data.boundary&&hi){const n=m.cells>=12?12:8
      for(let i=0;i<n;i++){const t=this.mark('tile',0,0,r,((i+this.flip)%2)===0);t.shape='sector';t.angle=(i+.5)*TAU/n+this.iteration*TAU/(n*4);t.arc=TAU/n;t.next=!t.active}
   }else{const nx=hi?4:2,nz=hi?(m.cells>=12?3:2):2
      for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
        const t=this.mark('tile',-r+(i+.5)*2*r/nx,-r+(j+.5)*2*r/nz,0,((i+(this.iteration%2||hi?j:0)+this.flip)%2)===0)
        t.shape='rect';t.length=2*r/nx;t.width=2*r/nz;t.angle=0;t.next=!t.active
      }
   }
 }
 private tileSafe(p:Point,next:boolean){return this.markers.some(m=>m.type==='tile'&&!(next?m.next:m.active)&&this.inMarker(m,p))}
 private escapeTile(){
   const p=this.b.p,budget=this.walkBudget(2.4)
   const near=(q:Point)=>{if(this.tileSafe(q,true)&&this.fits(q.x,q.z,.6))return true
     for(let i=0;i<24;i++)for(const d of [1.2,budget*.65,budget]){const a=i*TAU/24,x=q.x+d*Math.cos(a),z=q.z+d*Math.sin(a)
       if(this.tileSafe({x,z},true)&&this.path(q,{x,z}))return true}
     return false}
   if(!near(p))return false
   // Melee opening at actual body, not merely somewhere on the map.
   for(let i=0;i<16;i++){const a=i*TAU/16,d=this.b.opponentGroundRadius+1.65,q={x:this.b.m.x+Math.cos(a)*d,z:this.b.m.z+Math.sin(a)*d}
      if(this.fits(q.x,q.z,.6)&&this.tileSafe(q,true))return true}
   return false
 }
 private reversal(dt:number){
   if(this.next-this.t<=2.4&&this.frame.stage!=='warning'){
     if(this.blocked()){this.next=this.t+3;this.postponed++;return}
     // At most one cycle of previously announced bridge circles. No new lethal tile geometry after a warning.
     this.markers=this.markers.filter(m=>m.type==='tile'||m.end>this.t);this.frame.markers=this.markers
     for(const m of this.markers)if(m.type==='safe'&&m.end===Infinity)m.end=this.next+.45
     const tiles=this.markers.filter(m=>m.type==='tile')
     tiles.forEach((m,i)=>{
       if(this.stats.level<500||this.flip===0){m.next=!m.active;return}
       const offset=(this.flip%4<2?1:-1)*(this.flip+1)
       if(m.shape==='sector'){m.next=Math.floor(((i+offset+tiles.length*8)%tiles.length)/2)%2===0;return}
       const row=Math.floor(i/4),col=i%4,variant=this.flip%3
       m.next=((variant===0?row+col:variant===1?col:row+Math.floor(col/2))+this.flip)%2===0
     })
     if(!this.escapeTile()){
       const p=this.b.p,angle=this.rng()*TAU;let bridge=false
       for(let i=0;i<16;i++){
         const a=angle+i*TAU/16,q={x:p.x+3.2*Math.cos(a),z:p.z+3.2*Math.sin(a)}
         if(this.fits(q.x,q.z,2.2)&&this.path(p,q)){this.mark('safe',q.x,q.z,2.1,true);bridge=true;break}
       }
       const boss=this.b.m;let opening=false
       for(let i=0;i<16;i++){
         const a=i*TAU/16,d=this.b.opponentGroundRadius+2.4,x=boss.x+Math.cos(a)*d,z=boss.z+Math.sin(a)*d
         if(this.fits(x,z,1.6)){this.mark('safe',x,z,1.6,true);opening=true;break}
       }
       if(!bridge||!opening){this.next=this.t+3;this.postponed++;return}
     }
     this.setStage('warning',2.4);this.say('反転予告 · 白い輪郭か聖印へ','crystal')
   }
   if(this.frame.stage==='warning'&&this.blocked()){this.setStage('active');this.next=this.t+4;this.postponed++}
   if(this.frame.stage==='warning'&&this.t>=this.next){
     this.flip++;for(const m of this.markers){if(m.type!=='tile')continue;m.active=!!m.next;m.next=!m.active}
     this.grace=this.t+.45;this.next=this.t+this.stats.flipInterval;this.setStage('active');this.say('光闇反転','air-pressure')
   }
   this.dot(this.t>this.grace&&this.markers.some(m=>m.type==='tile'&&m.active&&this.inMarker(m,this.b.p))&&!this.markers.some(m=>m.type==='safe'&&m.end>this.t&&this.inMarker(m,this.b.p)),dt)
 }
 private makeSanctuary(){
   this.markers.length=0;const s=this.stats,r=this.correctedRadius(Math.min(s.safeRadius,this.ar.radius*.24),true)
   for(let i=0;i<this.correctedCount(s.safeCount);i++)this.circle(i===0?this.b.p:{x:0,z:0},i===0?1:3,i===0?7:this.ar.radius*.62,r,'safe',i===0)
   for(const m of this.markers)m.active=true
 }
 private blocked(){return this.b.spaceReserved||this.t<this.reservationGrace}
 private nearestSafe(warning:number){return this.markers.some(m=>m.type==='safe'&&this.reachable(m,m.r,warning))}
 private sanctuary(dt:number){
   if(this.frame.stage!=='warning')this.drift(dt,this.stats.safeSpeed)
   if(this.frame.stage!=='warning'&&this.t>=this.next-3){
     if(this.blocked()||!this.nearestSafe(3)){this.makeSanctuary();this.postponed++;this.next=this.t+4;return}
     this.setStage('warning',3);this.say('浄化波まで3秒 · 白金の聖域へ','air-pressure')
   }
   if(this.frame.stage==='warning'&&this.blocked()){this.postponed++;this.setStage('active');this.next=this.t+4;return}
   if(this.frame.stage==='warning'&&this.t>=this.next){
     if(!this.markers.some(m=>this.inMarker(m,this.b.p)))this.damage(this.b.p,this.stats.waveDamage,'浄化波')
     this.o.sound?.('shockwave',this.b.p);this.setStage('active');this.next=this.t+this.stats.waveInterval
   }
 }
 private miasma(dt:number){
   if(this.t>=this.next){this.makePools(true);this.next=this.t+13+this.rng()*6}
   if(this.stats.level>=100)for(const m of this.markers)if(m.type==='hazard'&&m.width!==undefined)m.r=m.width*(.72+.28*clamp((this.t-m.birth)/5))
   if(this.stats.level>=500)this.drift(dt,.10+this.stats.level*.00012)
   if(!this.blocked()){
     const clean=this.markers.some(m=>m.type==='cleanse'&&this.inMarker(m,this.b.p))
     const toxic=this.markers.some(m=>m.type==='hazard'&&this.inMarker(m,this.b.p))
     this.measure=clamp(this.measure+(clean?-30:toxic?this.stats.buildup:-this.stats.natural)*dt,0,100)
     if(this.measure>=100&&this.t>=this.gaugeLock){this.b.terrainDamageTick(this.stats.burst,'瘴気爆発');this.impacts++;this.measure=30;this.gaugeLock=this.t+3;this.say('瘴気爆発 · 浄化領域へ','shockwave')}
   }
   const n=Math.floor(this.measure),warn=n>=80?2:n>=50?1:0
   if(warn>this.iteration)this.say(warn===2?'瘴気危険 · 青白い領域で浄化':'瘴気が蓄積','crystal')
   this.iteration=warn;if(n!==this.lastGauge){this.lastGauge=n;this.o.gauge?.('怪物瘴気 '+n+'%',n/100)}
   this.frame.stage='active'
 }
 private setPhase(p:number){
   this.clear();this.phase=p;this.phaseBlendAt=this.t;this.phaseLockUntil=this.t+1.6
   this.next=this.t+(p===4?3.6:4.4);this.deferral=0;this.iteration=0;this.grace=0
   if(p===2){this.makePools(false);for(const m of this.markers)m.active=true}
   this.setStage('transition',1.6);this.say(['','地殻異常','異界侵食','天変地異','世界終焉'][p]+' · 第'+p+'段階','air-pressure')
 }
 private postpone(final:boolean){
   this.clear();this.postponed++
   if(!this.deferral)this.deferral=this.t
   if(this.t-this.deferral>=6||this.o.limit-this.t<3.2){
     this.skipped++;this.deferral=0;this.next=this.t+(final?this.stats.endInterval:9)
     this.say('安全な退路がないため異変攻撃を見送り')
   }else{this.next=this.t+1;this.say('怪物の予告を優先 · 異変攻撃を延期')}
 }
 private makeCracks(count:number,lightning:boolean){
   for(let i=0;i<count;i++){
     const m=this.circle(this.b.p,0,8,lightning?2.2:2.8,'hazard')
     if(!m)continue
     if(!lightning){m.type='crack';m.r=.8;m.length=6.5;m.width=1.6;m.angle=this.rng()*TAU}
   }
   return this.markers.length>0
 }
 private collapse(){
   // Elapsed simulation time, never "remaining seconds after penalties". Advance one stage at a time.
   const external=this.o.clock?.(),elapsed=Number.isFinite(external)?Math.max(0,external!):this.t,limit=this.o.limit
   if(this.phase<4&&elapsed>=limit*this.phase/4&&this.t>=this.phaseLockUntil){this.setPhase(this.phase+1);return}
   if(this.phase<4&&this.announcePhase!==this.phase&&elapsed>=limit*this.phase/4-3){this.announcePhase=this.phase;this.say('3秒後に崩壊段階が変化','crystal')}
   if(this.frame.stage==='transition'){if(this.t<this.end)return;this.setStage('idle')}
   if(this.phase===2){this.dot(this.markers.some(m=>this.inMarker(m,this.b.p)),this.dt);return}
   if(this.frame.stage==='warning'&&this.blocked()){this.postpone(this.phase===4);return}
   if(this.frame.stage==='active'){
     if(this.blocked()){this.postpone(this.phase===4);return}
     if(this.pulse==='follow'||this.pulse==='wave'){this.updateBeams();if(this.markers.some(m=>this.t<m.end))return}
     if(this.t<this.end)return
     const follow=this.phase===4&&this.pulse==='end'&&this.stats.level>=500
     this.clear();this.next=this.t+(follow?2.4:this.phase===4?this.stats.endInterval:12)
     if(follow)this.pulse='follow-ready';return
   }
   if(this.frame.stage==='idle'&&this.t>=this.next){
     const follow=this.pulse==='follow-ready'
     if(this.blocked()){this.postpone(this.phase===4);return}
     this.clear()
     if(follow){
       if(!this.buildRifts(this.stats.level>=900?2:1,this.stats.riftDamage,2,false)){this.postpone(true);return}
       this.pulse='follow';this.setStage('warning',2);this.say('追撃断裂 · 予告線の外へ','crystal')
     }else if(this.phase===4){
       const r=this.correctedRadius(this.stats.safeRadius,true)
       for(let i=0;i<(this.stats.level>=500?3:2);i++)this.circle(i===0?this.b.p:{x:0,z:0},i===0?2:3,i===0?7:this.ar.radius*.68,r,'safe',i===0)
       if(!this.nearestSafe(3)){this.postpone(true);return}
       this.pulse='end';this.setStage('warning',3);this.say('終焉波動 · 白金の輪へ（3秒）','air-pressure')
     }else if(this.phase===3&&this.iteration%2===1){
       if(!this.buildRifts(this.stats.level>=500?2:1,Math.round(this.stats.riftDamage*.83),1.5,false)){this.postpone(false);return}
       this.pulse='wave';this.setStage('warning',1.5);this.say('地脈波 · 走る方向を確認','air-pressure')
     }else{
       const lightning=this.phase===3,warning=lightning?1.5:2
       if(!this.makeCracks(Math.min(3,this.stats.count),lightning)){this.postpone(false);return}
       this.pulse=lightning?'thunder':'fracture';this.setStage('warning',warning);this.say(lightning?'天雷 · 光る地面から離れて':'地殻亀裂 · 線の外へ','crystal')
     }
     return
   }
   if(this.frame.stage==='warning'&&this.t>=this.end){
     this.deferral=0;this.iteration++
     if(this.pulse==='end'){
       if(!this.markers.some(m=>this.inMarker(m,this.b.p)))this.damage(this.b.p,this.stats.endDamage,'終焉波動')
       for(const m of this.markers)m.active=true
       this.o.sound?.('shockwave',this.b.p);this.setStage('active',.75)
     }else if(this.pulse==='follow'||this.pulse==='wave'){
       this.setStage('active',.65);this.updateBeams()
     }else{
       for(const m of this.markers)m.active=true
       const hit=this.markers.find(m=>this.inMarker(m,this.b.p));if(hit)this.damage(hit,this.pulse==='thunder'?Math.round(this.stats.riftDamage*.77):Math.round(this.stats.riftDamage*.67),this.pulse==='thunder'?'天雷':'地殻爆発')
       this.o.sound?.('earth-slam',this.b.p);this.setStage('active',.55)
     }
   }
 }
 private dt=0
 step(dt:number,_moved?:Vector3,_walkEnabled?:boolean){
   if(this.dead||this.b.outcome||!Number.isFinite(dt)||dt<=0)return
   // The battle runs fixed steps. Do not fast-forward hazards through a pause, suspended tab or frame spike.
   this.dt=Math.min(.10,dt);this.t+=this.dt
   if(this.b.spaceReserved)this.reservationGrace=this.t+.55
   switch(this.kind){
     case 'invasion':this.invasion(this.dt);break
     case 'rift':this.riftStep();break
     case 'reversal':this.reversal(this.dt);break
     case 'sanctuary':this.sanctuary(this.dt);break
     case 'miasma':this.miasma(this.dt);break
     case 'collapse':this.collapse();this.alien=clamp(((this.phase-1)+clamp((this.t-this.phaseBlendAt)/1.6)-1)/3);break
   }
   this.frame.time=this.t;this.frame.phase=this.phase;this.frame.alien=this.alien;this.frame.progress=this.stageDuration>0?clamp((this.t-this.stageAt)/this.stageDuration):0
   this.visual.render(this.frame)
 }
}
export function attachSpace(o:SpaceOptions){const runtime=new SpaceRuntime(o);try{o.battle.installWeather(runtime)}catch(e){runtime.dispose();throw e}return runtime}
