import { Group, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three'
import { clamp, flatDistance, forward, pointSegmentSquared } from '../math'
import { withContactAssist, type ContactVolume } from '../player-contact'
import type { Arena } from '../world'
import { FlareFire } from './fire'

export const emberHop = { distanceRatio:1, moveDuration:.36, duration:.42, cooldown:8,
  delay:.60, radius:1.5, damageRatio:.4, color:0xff792c } as const
export const maxEnergy = 300
export const focusCooldown = 8.5
const flareFollowupGrace=.60
const quickSpellPower=.75
const boltNearDamage=49, boltFarDamage=10
export const flareSpells = [
  { name:'フレアⅠ', sound:'flare-1', clip:'Flare1', cost:75, damage:180, radius:2.5, release:.20, duration:.50, dodgeDelay:.18, color:0xff792c },
  { name:'フレアⅡ', sound:'flare-2', clip:'Flare2', cost:180, damage:500, radius:4, release:.60, duration:1.20, dodgeDelay:.30, color:0xef183b },
  { name:'フレアⅢ', sound:'flare-3', clip:'Flare3', cost:300, damage:1100, radius:6, release:1.20, duration:2.20, dodgeDelay:.45, color:0xffbc42 },
] as const
export type Spell = {name:string;sound:(typeof flareSpells)[number]['sound'];clip:string;cost:number;damage:number;radius:number;release:number;duration:number;dodgeDelay:number;color:number}
export const quickSpells:Spell[]=flareSpells.map((s,i)=>({...s,name:s.name.replace('フレア','速詠フレア'),clip:'Quick'+(i+1),
  damage:Math.round(s.damage*quickSpellPower),radius:[2.25,3.6,5.4][i],release:[.15,.4,.8][i],duration:[.42,.92,1.72][i]}))
export type FlareAction='charge'|'skill'|'focus'
type Shot='bolt'|'focus'|'left'|'right'
type Cast={clip:string;release:number;duration:number;dodgeDelay:number;spell?:Spell;aimed?:boolean}
export type HitVolume=ContactVolume

export class FlareCombat {
  readonly fire=new FlareFire()
  energy=0
  cast?:Cast
  focusReady=0
  private windowEnd=-Infinity
  private boltPoseEnd=-Infinity
  pending?:FlareAction
  pendingQuick=false
  private shotReady=0
  private releases=0
  private releasedAt=-Infinity
  get projectiles(){return this.shots.filter(s=>s.active).map(s=>s.p)}
  private shots=Array.from({length:4},()=>({active:false,kind:'bolt' as Shot,p:new Vector3(),dir:new Vector3(),travel:0}))
  private previous=new Vector3()
  private ground=new Vector3()
  private ember=new Mesh(new RingGeometry(.86,1,40).rotateX(-Math.PI/2),new MeshBasicMaterial({color:emberHop.color,depthWrite:false,toneMapped:false}))
  private emberAt=Infinity
  cross=false
  readonly path=Array.from({length:32},()=>new Vector3())
  pathCount=0
  attach(root:Group) {
    this.ember.scale.setScalar(emberHop.radius)
    this.ember.visible=false
    root.add(this.fire.root,this.ember)
  }
  dispose(){
    this.stop();this.fire.dispose()
    this.ember.removeFromParent();this.ember.geometry.dispose();this.ember.material.dispose()
  }
  shotsWithin(center:Vector3,radius:number,clear=false) {
    let count=0
    if(Number.isFinite(this.emberAt) && this.pathScore(center,radius-1)<=1){
      count++
      if(clear){this.emberAt=Infinity;this.ember.visible=this.cross=false;this.pathCount=0}
    }
    for(const shot of this.shots)if(shot.active && flatDistance(center,shot.p)<=radius){
      count++
      if(clear)shot.active=false
    }
    return count
  }
  reset() { this.stop();this.energy=this.shotReady=this.focusReady=0 }
  get available() { return this.energy>=300?flareSpells[2]:this.energy>=180?flareSpells[1]:this.energy>=75?flareSpells[0]:undefined }
  open(elapsed:number,holdingAttack=false) { return !holdingAttack && elapsed<this.windowEnd-1e-9 }
  followupRemaining(elapsed:number) { return clamp((this.windowEnd-elapsed)/flareFollowupGrace,0,1) }
  followingBolt(elapsed:number) { return elapsed<this.boltPoseEnd-1e-9 }
  reserve(action:FlareAction,elapsed:number,holdingAttack=false) {
    if(elapsed>=this.windowEnd-1e-9)return false
    if(!this.pending){this.pending=action;this.pendingQuick=!holdingAttack}
    return true
  }
  cancelCombo() { this.windowEnd=this.boltPoseEnd=-Infinity;this.pending=undefined;this.pendingQuick=false }
  begin(attack:boolean,special:boolean,elapsed:number,aimed:boolean,focus=false,quick=false) {
    if(special){
      const tier=this.available
      if(!tier)return false
      const spell=quick?quickSpells[flareSpells.indexOf(tier)]:tier
      this.energy-=spell.cost
      this.cast={...spell,spell}
    }else if(focus){
      if(elapsed+1e-9<this.focusReady)return false
      this.focusReady=elapsed+focusCooldown
      this.cast=quick?{clip:'Twin',release:.15,duration:.55,dodgeDelay:.23,aimed}:
        {clip:'Focus',release:.35,duration:.70,dodgeDelay:.22,aimed}
    }else if(attack && elapsed>=this.shotReady){
      this.shotReady=elapsed+.90
      this.cast={clip:'EnergyShot',release:.25,duration:.50,dodgeDelay:.10,aimed}
    }else return false
    this.cancelCombo()
    this.releases=0;this.releasedAt=-Infinity
    return true
  }
  release(time:number,elapsed:number,recoveryScale=1) {
    const c=this.cast
    if(!c)return
    const twin=c.clip==='Twin'
    const at=this.releases===0?c.release:twin && this.releases===1?.30:Infinity
    // Legacy clips compare their actual simulation timestamp. Keep the original
    // release tick (including floating-point rounding) and its post-release dodge lock.
    const legacy=c.clip==='EnergyShot' || c.clip.startsWith('Flare')
    if((legacy?time:time+1e-9)<at)return
    this.releasedAt=legacy?time:at;this.releases++
    if(c.clip==='EnergyShot'){
      const remaining=Math.max(0,c.release+(c.duration-c.release)*recoveryScale-time)
      this.windowEnd=elapsed+remaining+flareFollowupGrace
      this.boltPoseEnd=elapsed+.45
    }
    return {cast:c,kind:(c.clip==='Focus'?'focus':twin?(this.releases===1?'left':'right'):'bolt') as Shot}
  }
  canDodge(time:number) { return !!this.cast && this.releases>0 && time+1e-9>=this.releasedAt+this.cast.dodgeDelay }
  launch(hand:Vector3,yaw:number,kind:Shot,aim?:Vector3) {
    const s=this.shots.find(shot=>!shot.active)
    if(!s)return
    s.active=true;s.travel=0;s.kind=kind;s.p.copy(hand)
    if(aim)s.dir.subVectors(aim,hand).normalize();else forward(yaw,s.dir)
    this.fire.erupt(hand,kind==='focus'?.65:.34)
  }
  tick(dt:number,arena:Arena,hit:(volume:HitVolume,damage:number,label?:string)=>number,elapsed:number,focusEnergy=15) {
    for(const s of this.shots){
      if(!s.active)continue
      this.previous.copy(s.p)
      const travel=Math.min(8-s.travel,dt*25)
      s.travel+=travel;s.p.addScaledVector(s.dir,travel)
      this.ground.copy(s.p);arena.resolve(this.ground,.05)
      if(this.ground.y>=s.p.y || flatDistance(this.ground,s.p)>.02 || s.kind!=='bolt' && arena.blocksFireball(this.previous,s.p,.12)){s.active=false;continue}
      const base=s.kind==='bolt',focus=s.kind==='focus',r=focus?.29:.19
      const damage=base?Math.round(boltNearDamage+(boltFarDamage-boltNearDamage)*clamp((s.travel-2)/6,0,1)):focus?68:42
      const dealt=hit(withContactAssist((c,radius)=>pointSegmentSquared(c,this.previous,s.p)/(radius+r)**2,'shot'),damage,base?undefined:focus?'集火弾':'連火弾')
      this.fire.orb(s.p,r,elapsed,s.kind==='left'?-1:1,s.dir)
      if(dealt>=0 || s.travel>=8)s.active=false
      if(dealt>0){
        this.energy=Math.min(300,this.energy+(base?dealt*.42:focus?focusEnergy:7.5))
        this.fire.erupt(s.p,focus?.86:.46)
      }
    }
    if(this.cross && elapsed<this.emberAt){
      for(let i=0;i<this.pathCount;i++){
        const p=this.path[i],glow=.13+.09*Math.sin(elapsed*22+i)
        const next=this.path[Math.min(i+1,this.pathCount-1)],last=this.path[Math.max(0,i-1)]
        const dx=next.x-last.x,dz=next.z-last.z,len=Math.hypot(dx,dz)||1
        const edge=.56*Math.sin(i*.68+elapsed*7)
        this.fire.flame(p.x,p.y+.12,p.z,.20,glow,0xff802d)
        this.fire.flame(p.x+edge*dz/len,p.y+.08,p.z-edge*dx/len,.15,glow*.7,0xffbb46)
      }
    }
    this.fire.finishFrame(dt)
  }
  plantEmber(p:Vector3,elapsed:number,cross=false) {
    this.cancelCombo();this.cross=cross;this.pathCount=1;this.path[0].copy(p)
    this.ember.position.copy(p).y+=.06;this.ember.visible=!cross
    this.emberAt=elapsed+emberHop.delay
  }
  trace(p:Vector3){
    if(this.cross && this.pathCount<this.path.length && this.path[this.pathCount-1].distanceToSquared(p)>.0001)
      this.path[this.pathCount++].copy(p)
  }
  pathScore(center:Vector3,radius:number,arena?:Arena) {
    let distance=Infinity
    for(let i=0;i<this.pathCount;i++){
      const a=this.path[Math.max(0,i-1)],b=this.path[i],x=b.x-a.x,z=b.z-a.z
      const t=clamp(((center.x-a.x)*x+(center.z-a.z)*z)/(x*x+z*z||1),0,1)
      const px=a.x+t*x,pz=a.z+t*z,dx=center.x-px,dz=center.z-pz
      const score=dx*dx+dz*dz
      if(score>=distance || score>(1+radius)**2)continue
      // A body part can overlap the ribbon through thin masonry. Clip that contact.
      const steps=arena?Math.ceil(Math.sqrt(score)/.16):0
      let blocked=false
      for(let j=1;j<=steps;j++)if(arena!.blocksGround(px+dx*j/steps,pz+dz*j/steps,.035)){blocked=true;break}
      if(!blocked)distance=score
    }
    return distance/(1+radius)**2
  }
  releaseEmber(elapsed:number){
    if(elapsed+1e-9<this.emberAt)return
    this.emberAt=Infinity;this.ember.visible=false
    return this.ember.position
  }
  stop() {
    this.cancelCombo();this.cast=undefined;this.emberAt=Infinity;this.cross=false;this.pathCount=0
    this.ember.visible=false;this.fire.clear()
    for(const shot of this.shots)shot.active=false
  }
}
