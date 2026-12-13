import { Vector3 } from 'three'
import { Battle } from '../battle'
import { clamp, flatDistance, forward, mix, pointSegmentSquared, smooth, wrap, yawTo } from '../math'
import { gold, kokkoFlight, kokkoMoves as moves, isGoldMove, goldFanHalfAngle, goldShakeChances, violet, type GoldMove, mr4Dokudoku, mr4KokkoDamage, mr4KokkoMatchups, type KokkoMove } from './config'
import { beat, type KokkoPose } from './rig'
import { kokkoOpeningTime, kokkoVoices } from './voice'
import { KokkoVisuals } from './visuals'

type Trail={from:Vector3,to:Vector3,r:number,since:number,end:number}
type Residual={a:Action,key:number,start:number,radius:number,speed:number,color:number,hit:()=>void}
type GoldChain={first:KokkoMove,next:GoldMove|'cry',label:string}
const cutOff:GoldChain={first:'goldFan',next:'goldPeck',label:'回り込み狩り'}
const chase:GoldChain={first:'goldPeck',next:'goldLanes',label:'後退狩り'}
const ring:GoldChain={first:'magnet',next:'goldHalo',label:'帯電封じ'}
const inside:GoldChain={first:'goldHalo',next:'goldFan',label:'内懐返し'}
const zigzag:GoldChain={first:'goldLanes',next:'goldFan',label:'斜め抜け狩り'}
const crush:GoldChain={first:'goldPeck',next:'goldHalo',label:'踏み込み封じ'}
const claw:GoldChain={first:'scratch',next:'goldPeck',label:'掠め爪の追い金'}
const breath:GoldChain={first:'goldFan',next:'cry',label:'退き際の毒波'}
const peckLead=(chain?:GoldChain)=>chain===cutOff||chain===claw
type Action={chain?:GoldChain,chargeBait?:boolean,startPlayer:Vector3,id:KokkoMove,t:number, wind:number, from:Vector3, goal:Vector3, yaw:number, marks:Set<number>,
  pass:number, phase:number, side:number, goldMarks?:Vector3[], height:number, dist:number, safeYaw:number, hit:boolean, trail?:Trail}
const white=0xffefc6
const danger=0xff7556
const tau=Math.PI*2
const sample=(a:Vector3,b:Vector3)=>new Vector3().lerpVectors(a,b,.5)
const names={gold:'金粉付着',poison:'毒',clean:'なし'}
const lowFlight=2.95
const rearArc=70*Math.PI/180
const rearGroundRange=5.9
const rearAirRange=12
const tailDrop=(id:KokkoMove)=>id==='poisonDrop'||id==='goldDrop'
const goldPicks=['goldFan','goldPeck','goldLanes','goldHalo'] as const
const picks=['scratch','tail','cry','swap','charge','dust','rain'] as const
const trialPicks=[...picks,...goldPicks]

export class DokudokuBattle extends Battle {
  readonly visuals=new KokkoVisuals(this.arena)
  goldTrial=false
  private action?:Action
  private follow?:GoldChain
  private nextChain=0
  private soloTurns=1
  private readonly chainReuse=new Map<GoldChain,number>()
  private readonly recentMoves:KokkoMove[]=[]
  private moveOut=0
  private moveAcross=0
  private readonly escapeProbe=new Vector3()
  private recovery=0
  private restTime=1
  private last?:KokkoMove
  private next=new Map<KokkoMove,number>()
  private readonly trails:Trail[]=[]
  private readonly trailing:Residual[]=[]
  private nextRearDrop:'poisonDrop'|'goldDrop'='poisonDrop'
  private readonly dir=new Vector3()
  private readonly prev=new Vector3()
  private readonly point=new Vector3()
  private readonly mouth=new Vector3()
  private readonly previousPlayer=new Vector3()
  private readonly velocity=new Vector3()
  private lift=0
  private gait=0
  private intro=kokkoOpeningTime
  private introSpoken=false
  private defeatSpoken=false
  private nextScratchVoice=0
  private decide=0
  private topples=0
  private goldOn=false
  private coatedAt=0
  private shakes=0
  private chargeLevel=0
  private chargeDecay=0
  private magnetPending=false
  private chargedUntil=0
  private poison=0
  private poisonAt=0
  private strongUntil=0
  private exposure=0
  private poisonRetry=0
  private groundedAt=0
  private opening=0
  private ultimateCount=0
  private notice=''
  private noticeUntil=0
  private lateral=1

  constructor(...args:ConstructorParameters<typeof Battle>) { super(...args); this.reset() }
  override reset() {
    super.reset()
    if(!this.visuals) return
    this.visuals.clear();this.trails.length=this.trailing.length=0;this.next.clear();this.nextRearDrop='poisonDrop'
    this.action=undefined;this.follow=undefined;this.last=undefined;this.recovery=0;this.restTime=1
    this.nextChain=this.moveOut=this.moveAcross=0
    this.soloTurns=1;this.chainReuse.clear();this.recentMoves.length=0
    this.lift=this.gait=this.decide=this.opening=this.ultimateCount=this.topples=0
    this.intro=kokkoOpeningTime;this.introSpoken=this.defeatSpoken=false;this.nextScratchVoice=0
    this.previousPlayer.copy(this.p);this.velocity.set(0,0,0)
    this.goldOn=this.magnetPending=false;this.lateral=1
    this.coatedAt=this.shakes=this.chargeLevel=this.chargeDecay=this.chargedUntil=this.poison=this.poisonAt=this.strongUntil=this.exposure=this.poisonRetry=this.groundedAt=this.noticeUntil=0
    this.notice='';this.bossYaw=yawTo(this.m,this.p)
    this.setBoss('idle');this.callout='ドクドクコッコー · 深緑の密林'
    this.pose({},gold,0)
  }
  override get cameraFlightHeight() { return this.lift }
  protected override get bossGroundRadius() { return this.lift>2.4?0:super.bossGroundRadius }
  protected override get attackRecoveryScale() { return this.goldOn?1.15:1 }
  protected override get resolveSpellAfterBossStep() { return true }
  override get rageLabel() { return '怒り · 金の羽冠' }
  override get statusNotice() {
    return [
      this.goldOn?'金粉付着 '+('◆'.repeat(this.chargeLevel)+'◇'.repeat(3-this.chargeLevel))+(this.goldTrial?' · 回避で解除 '+goldShakeChances[this.shakes]+'%（'+(this.shakes+1)+'/12）':' · 回避あと'+(2-this.shakes)+'回'):'',
      this.poison?'毒 '+this.poison+'回'+(this.elapsed<this.strongUntil?' ×2':''):'',
      this.elapsed<this.chargedUntil?'電磁強化':'',
      this.lift>lowFlight?(this.canSnipeAir?'高空 · 狙撃は半減':'高空 · 攻撃無効'):this.lift>.54?'低空 · ダメージ半減':'',
      this.elapsed<this.noticeUntil?this.notice:'',
    ].filter(Boolean).join(' / ')
  }
  get kokkoPhase() { return this.action?.id??(this.recovery>0?'recovery':'neutral') }
  get kokkoTiming() { return this.action && {time:this.action.t,wind:this.action.wind,pass:this.action.pass,phase:this.action.phase,aim:this.action.goal.toArray(),yaw:this.action.yaw} }
  protected override onPlayerAttack() {
    if(!this.goldOn || !this.action || this.action.t>this.action.wind || this.action.id==='magnet'||this.action.id==='ultimate'||this.magnetPending) return
    if(this.elapsed-this.chargeDecay>3.4) this.chargeLevel=0
    this.chargeDecay=this.elapsed
    this.chargeLevel=Math.min(3,this.chargeLevel+1)
    if(this.chargeLevel===3){
      this.magnetPending=true;this.message('帯電最大 · 電磁熟考に備えろ')
      this.fx.sound('beam-charge',this.p,.63)
    }
  }
  protected override onDodge() {
    if(!this.goldOn) return
    if(!this.goldTrial){if(++this.shakes>=2) this.cleanGold();return}
    const odds=goldShakeChances[this.shakes++]
    if(odds===100 || Math.random()*100<odds) this.cleanGold()

  }
  protected override canInterruptBoss() { return false }
  private get canSnipeAir() { return this.monster.data.id===mr4Dokudoku.id && this.pursued.sniper }
  protected override acceptBossDamage() { return this.lift<=lowFlight || !!this.canSnipeAir }
  protected override findStrike(...args:Parameters<Battle['findStrike']>) {
    return this.acceptBossDamage()?super.findStrike(...args):undefined
  }
  protected override bossPartDamage(part:Battle['monster']['parts'][number],damage:number) {
    const offBalance=this.recovery>.55 && (this.last==='charge'||this.last==='ultimate'||this.last==='kick'||this.last==='poisonDrop'||this.last==='goldDrop')
    const exposed=offBalance && part.config.bone==='Head'?1.15:1
    const id=this.pursued.tachi?'tachi':this.pursued.naganotama?'naganotama':this.pursued.sniper?'sniper':this.pursued.mimic?'mimic':
      this.pursued.prankster?'prankster':this.pursued.reaper?'reaper':this.pursued.flare?'flare':'greatsword'
    const matchup=this.monster.data.id===mr4Dokudoku.id?mr4KokkoMatchups[id]:1
    return Math.max(1,Math.round(damage*(this.lift>.54?.5:1)*exposed*matchup))
  }
  protected override sniperQuestDistanceScale(distance:number) {
    const normal=super.sniperQuestDistanceScale(distance)
    return this.monster.data.id===mr4Dokudoku.id&&distance<6?Math.max(.57,normal):normal
  }
  protected override magicPartBonus(part:Battle['monster']['parts'][number]) { return part.config.multiplier }
  protected override animateBossDefeat() {
    const time=this.outcomeTime,t=smooth((time-.65)/1.34)
    const cry=beat(time,.57,1.27,2.49)+.38*beat(time,2.97,3.65,5.95)
    this.lift=Math.max(0,this.lift-.23)
    this.pose({collapse:t,neck:.27*t-.58*cry,head:-.35*cry,tailLift:-.49*t,spread:.36*t+.24*cry,flap:Math.sin(time*11)*.14*(1-t+cry),vibe:.45*(1-t)+cry*.3,shake:cry*.32},violet,.22*(1-t)+.18*cry)
  }
  override update(...args:Parameters<Battle['update']>) {
    super.update(...args)
    if(this.outcome) this.visuals.clear()
    if(this.outcome==='victory'&&!this.defeatSpoken) {
      this.defeatSpoken=true
      this.fx.sound(kokkoVoices.defeat,this.m)
    }
  }

  private pose(p:KokkoPose,color=gold,glow=0) {
    this.monster.root.rotation.y=this.bossYaw
    this.monster.poseKokko(this.elapsed,p,this.lift)
    this.monster.glowKokko(color,glow)
  }
  private ready(id:KokkoMove) { return this.elapsed>=(this.next.get(id)??0) }
  private message(message:string) { this.notice=message;this.noticeUntil=this.elapsed+1.22 }
  private cleanGold(fromDodge=true) {
    if(!this.goldOn) return
    this.goldOn=false;this.shakes=this.chargeLevel=0
    if(fromDodge){
      this.message('金粉を振り落とした')
      this.fx.burst(this.p,gold,false,.68)
    }
  }
  private cleanGoldOnEvade() { if(!this.goldTrial) this.cleanGold() }
  private coat() {
    if(this.goldOn) return
    this.goldOn=true;this.coatedAt=this.elapsed;this.shakes=this.chargeLevel=0
    this.message('金粉付着 · 回避で振り落とせ')
    this.fx.burst(this.p,gold,false,.6)
  }
  private infect(ticks=4,strong=false) {
    if(strong) this.strongUntil=this.elapsed+4.8
    if(this.poison || this.elapsed<this.poisonRetry) return
    this.poison=ticks;this.poisonAt=this.elapsed+.91
  }
  private contactStatus(kind:'gold'|'poison'|'swap') {
    if(this.playerCollisionImmune) { this.cleanGoldOnEvade();return }
    if(kind==='gold') this.coat()
    else if(kind==='poison') this.infect()
    else {
      if(this.goldOn && this.poison) {this.message('毒と金粉が拮抗 · 状態はそのまま');return}
      if(this.goldOn){this.cleanGold(false);this.poisonRetry=0;this.infect();this.message('金粉 → 毒')}
      else if(this.poison){this.poison=0;this.strongUntil=0;this.coat();this.message('毒 → 金粉')}
      else {this.poisonRetry=0;this.infect(2);this.message('毒の奇跡 · 短い毒')}
    }
  }
  private damage(n:number,source:Vector3,id:KokkoMove,kind?:'gold'|'poison'|'strong'|'guardPoison',unblockable=false,heavy=false) {
    if(this.playerCollisionImmune) { this.cleanGoldOnEvade();return false }
    const precise=this.playerJustGuarding&&!unblockable
    const mr4=this.monster.data.id===mr4Dokudoku.id
    const tuned=mr4KokkoDamage[id==='ultimate'||id==='kick'&&heavy?'heavy':n<=16?'light':'main']
    const result=this.resolvePlayerDamage({damage:mr4&&!isGoldMove(id)?tuned:n,knockdown:heavy,unblockable,
      lightReaction:mr4&&!heavy?{stun:.20,immunity:.74}:n<=18?{stun:.21,immunity:.33}:undefined},source,
      mr4?1:(this.rage?1.11:1)*(this.elapsed<this.chargedUntil?.88:1),1,undefined,moves[id].label)
    if(result==='hit'||result==='guarded'&&kind==='guardPoison'&&!precise) {
      if(kind==='gold') this.coat()
      if(kind==='poison'||kind==='guardPoison'||kind==='strong')
        this.infect(4,(kind==='strong'&&this.goldOn)||this.elapsed<this.chargedUntil)
    }
    return result
  }
  private addTrail(from:Vector3,to:Vector3,r:number,duration:number):Trail {
    const trail={from:from.clone(),to:to.clone(),r,since:this.elapsed,end:this.elapsed+duration}
    if(this.trails.length>=7) this.trails.shift()
    this.trails.push(trail)
    return trail
  }
  private fieldTick(dt:number) {
    let inside=false
    for(let i=this.trails.length-1;i>=0;i--){
      const t=this.trails[i]
      if(this.elapsed>=t.end){this.trails.splice(i,1);continue}
      if(pointSegmentSquared(this.p,t.from,t.to)<=t.r*t.r) inside=true
      this.visuals.trail(i,t.from,t.to,t.r,this.elapsed-t.since,t.end-this.elapsed)
    }
    this.exposure=inside&&!this.playerCollisionImmune?this.exposure+dt:Math.max(0,this.exposure-dt*2)
    if(this.exposure>=.48){this.infect();this.exposure=0}
    if(this.poison && this.elapsed>=this.poisonAt){
      const n=(this.goldTrial?3:2)*(this.elapsed<this.strongUntil?2:1)
      this.poison--;this.poisonAt+=.91
      this.resolvePlayerDamage({damage:n,knockdown:false,lightReaction:{stun:0,immunity:0}},this.p,1,1,'status-expiry','毒')
      if(!this.poison) this.poisonRetry=this.elapsed+.63
    }
    if(!this.magnetPending && this.chargeLevel>0 && this.elapsed>=this.chargeDecay+3.4) this.chargeLevel=0
    if(this.goldOn) this.visuals.aura(this.p,this.elapsed,gold,.47,19,.85)
    if(this.poison) this.visuals.aura(this.p,this.elapsed+1.23,violet,.38,14,.62)
  }
  private readonly coatings=new WeakMap<Battle,ReturnType<DokudokuBattle['coating']>>()
  private coating(){
    const {goldOn,coatedAt,shakes,chargeLevel,chargeDecay,poison,poisonAt,strongUntil,exposure,poisonRetry,notice,noticeUntil}=this
    return {goldOn,coatedAt,shakes,chargeLevel,chargeDecay,poison,poisonAt,strongUntil,exposure,poisonRetry,notice,noticeUntil}
  }
  override coopStatus(p:Battle){
    if(this.coopTarget===p)return this.statusNotice
    const c=this.coatings.get(p)
    return [c?.goldOn?'金粉':'',c?.poison?'毒 '+c.poison+'回':''].filter(Boolean).join(' / ')
  }
  override coopStep(target:Battle,dt:number,clock:number){
    if(target!==this.coopTarget){
      if(this.coopTarget)this.coatings.set(this.coopTarget,this.coating())
      Object.assign(this,this.coatings.get(target)??{goldOn:false,coatedAt:0,shakes:0,chargeLevel:0,chargeDecay:0,poison:0,poisonAt:0,strongUntil:0,exposure:0,poisonRetry:0,notice:'',noticeUntil:0})
      this.previousPlayer.copy(target.p)
    }
    super.coopStep(target,dt,clock)
    for(const seat of this.party?.()??[]){
      if(seat===target)continue
      const c=this.coatings.get(seat)
      if(!c)continue
      if(c.poison&&clock>=c.poisonAt){
        const damage=(this.goldTrial?3:2)*(clock<c.strongUntil?2:1)
        c.poison--;c.poisonAt+=.91
        seat.coopPoison(damage)
        if(!c.poison)c.poisonRetry=clock+.63
      }
    }
  }
  protected override updateBoss(dt:number) {
    this.velocity.lerp(this.dir.copy(this.p).sub(this.previousPlayer).setY(0).multiplyScalar(1/dt),.24)
    this.previousPlayer.copy(this.p)
    if(this.goldTrial) {
      const dx=this.p.x-this.m.x,dz=this.p.z-this.m.z,d=Math.max(.5,Math.hypot(dx,dz))
      const weight=1-Math.exp(-dt*2.7)
      this.moveOut=mix(this.moveOut,clamp((dx*this.velocity.x+dz*this.velocity.z)/d,-9,9),weight)
      this.moveAcross=mix(this.moveAcross,clamp((dz*this.velocity.x-dx*this.velocity.z)/d,-9,9),weight)
    }
    this.visuals.start()
    this.fieldTick(dt)
    for(let i=this.trailing.length-1;i>=0;i--){
      const pending=this.trailing[i]
      pending.a.t+=dt
      this.wave(pending.a,pending.key,pending.start,pending.radius,pending.speed,dt,pending.color,pending.hit)
      if(pending.a.id==='dust'){
        const a=pending.a
        this.visuals.lane(a.from,this.point.copy(a.from).addScaledVector(forward(a.safeYaw,this.dir),60),2.15,white,.56,true)
      }
      if((pending.a.t-pending.start)*pending.speed>pending.radius+2) this.trailing.splice(i,1)
    }
    if(this.outcome){this.visuals.finish();return}
    if(this.intro>0){
      const t=kokkoOpeningTime-this.intro
      this.intro-=dt
      if(!this.introSpoken) { this.introSpoken=true; this.fx.sound(kokkoVoices.intro,this.m) }
      const roar=.58*beat(t,.52,.82,1.2)+beat(t,1.4,2.04,3.14)
      this.pose({neck:-.72*roar,head:-.39*roar,spread:.74*roar,flap:Math.sin(t*15)*roar*.42,crouch:-.16*roar,vibe:roar,shake:.13*roar},gold,roar*.33)
      if(this.intro<=0){this.setBoss('idle');this.callout=''}
    } else if(this.action) {
      this.action.t+=dt
      this.updateMove(this.action,dt)
    } else if(this.recovery>0) {
      this.recovery-=dt
      const t=this.restTime-this.recovery,q=clamp(t/this.restTime,0,1)
      const down=this.last==='charge'
      const fall=down?beat(t,-.10,.32,this.restTime-.06):0
      const jolt=beat(t,-.22,.09,.66)
      if(down&&q<.22) this.visuals.aura(this.m,this.elapsed,violet,1.53,44,(1-q*4)*.79)
      this.pose({collapse:fall,bank:down?-Math.sin(t*17)*.17*Math.exp(-t*3):0,head:.23*jolt+.39*fall,tailLift:-.45*fall,
        spread:.43*jolt+.35*fall,tuck:down?.22*fall:0,crouch:-.26*jolt,flap:Math.sin(t*16)*jolt*.17,vibe:jolt}, this.last==='poisonDrop'?violet:gold,.38*jolt)
      if(this.recovery<=0){this.setBoss('idle');this.callout='';this.decide=this.elapsed+.10}
    } else {
      if(!this.follow || this.elapsed>=this.decide) {
        const follow=this.follow
        this.follow=undefined
        if(follow&&this.canFollow(follow)) {
          this.nextChain=this.elapsed+(this.rage?7.5:10.5)
          this.chainReuse.set(follow,this.elapsed+24);this.soloTurns=0
          this.begin(follow.next,0,follow)
        } else if(follow) {
          // A cancelled combo must not turn into an unexpectedly fast unrelated attack.
          this.recovery=this.restTime=Math.max(0,moves[follow.first].rest-this.restTime-.10)
          if(this.recovery>0) this.setBoss('recovery')
        } else {
          const id=this.decideAttack()
          if(id) this.begin(id)
          else this.stalk(dt)
        }
      }
    }
    this.visuals.finish()
  }
  private decideAttack():KokkoMove|undefined {
    if(this.elapsed<this.decide) return
    if(!this.rage && this.bossHp<=this.monster.data.hp*.42){
      this.rage=true;this.monster.setEnraged(true)
      this.fx.sound(kokkoVoices.rage,this.m)
      // Keep the rage line from being replaced by the next tell in the same update.
      this.decide=this.elapsed+.48
      return
    }
    const d=flatDistance(this.m,this.p)
    if(this.goldTrial&&!this.goldOn) this.magnetPending=false
    if(this.magnetPending&&this.ready('magnet')&&(!this.goldTrial||d<10.9)) return 'magnet'
    if(this.opening<3) {
      const id=(['dust','charge','rain'] as const)[this.opening]
      if(d<15.5 || this.elapsed>3+this.opening*5) {
        // Keep the first gold tutorial, then read movement instead of scheduling
        // the same charge and rain in every solo trial.
        this.opening=this.goldTrial?3:this.opening+1
        return id
      }
    }
    if(this.rage&&this.goldOn&&this.elapsed>this.coatedAt+5.0&&this.ready('magnet')&&(!this.goldTrial||d<10.9)) return 'magnet'
    if((!this.ultimateCount && (this.elapsed>32||this.bossHp<.55*this.monster.data.hp)
      ||this.ultimateCount>0&&this.rage&&this.elapsed>(this.monster.data.id===mr4Dokudoku.id?64:53))&&this.ready('ultimate')) return 'ultimate'
    const distBias:Partial<Record<KokkoMove,number>>={
      scratch:d<3.9?30:0, tail:this.inRear(rearGroundRange)?31:0, cry:d<13?19:0,
      swap:d<17&&(this.goldOn||this.poison)?27:8, charge:(d>3?26:13)+clamp((this.elapsed-(this.next.get('charge')??0))*2.5,0,21),
      dust:this.goldOn?7:30,rain:d<18?24:10,
      goldFan:d>=1.5&&d<=7.2?32:0,
      goldPeck:d>=2.8&&d<=13.5?29:0,
      goldLanes:d>=4.6&&d<=15?34:0,
      goldHalo:d>=2.9&&d<=6.3?34:0,
    }
    if(this.goldTrial) {
      const lateral=clamp(Math.abs(this.moveAcross)-1.25,0,4), retreat=clamp(this.moveOut-1.0,0,4)
      if(distBias.goldFan) distBias.goldFan+=lateral*4.4
      if(distBias.goldPeck) distBias.goldPeck+=retreat*4.2
      if(distBias.goldLanes) distBias.goldLanes+=retreat*1.3
      if(distBias.goldHalo && this.moveOut<-.85) distBias.goldHalo+=8
      if(d<3.5){
        if(distBias.tail)distBias.tail+=18
        else if(distBias.scratch)distBias.scratch+=11
      }
      if(distBias.cry&&this.goldOn&&!this.poison&&d<=11)distBias.cry+=19
      if(distBias.swap && this.goldOn&&!this.poison) distBias.swap*=.55
      if(distBias.swap && this.poison&&!this.goldOn&&d<14) distBias.swap+=18
      if(distBias.swap && this.poison&&this.goldOn) distBias.swap=0
      if(d>10&&Math.abs(this.moveAcross)>2.8) distBias.rain=(distBias.rain??0)+22
    }
    let best:KokkoMove|undefined,score=0
    for(const id of this.goldTrial?trialPicks:picks) {
      if(!this.ready(id)||id===this.last || id==='rain'&&this.elapsed-this.groundedAt<7) continue
      const weight=(distBias[id]??0)*(isGoldMove(id)&&this.goldOn?.64:1)
      const novelty=this.goldTrial&&this.recentMoves.includes(id)?13:0
      const s=weight-novelty+Math.random()*12
      if(weight>0&&s>score){best=id;score=s}
    }
    if(this.goldTrial && (best==='cry'||best==='swap'))return best
    if(d>6.5&&best!=='charge'&&best!=='rain'&&best!=='dust'&&(!best||!isGoldMove(best))&&Math.random()<.55){this.decide=this.elapsed+.51;return}
    return best
  }
  private stalk(dt:number) {
    const d=flatDistance(this.m,this.p)
    this.bossYaw+=clamp(wrap(yawTo(this.m,this.p)-this.bossYaw),-5.2*dt,5.2*dt)
    const walking=d>2.4
    if(walking){
      this.setBoss('approach')
      this.moveEntity(this.m,forward(this.bossYaw,this.dir),dt*this.monster.data.speed*(this.rage?1.12:1),this.monster.data.radius,this.p,.44)
      this.gait+=dt*12.5
    }
    this.pose({stride:walking?.79:0,gait:this.gait,neck:walking?.21:0,head:walking?.12:0,tailSwing:.15*Math.sin(this.elapsed*2.4),vibe:walking?.52:.12},gold,this.rage?.29:0)
  }
  private playerInHitRecovery() {
    return this.playerState==='hit'||this.playerState==='guardBreak'||this.playerState==='down'||this.playerState==='rise'
  }
  private canFollow(chain:GoldChain) {
    if(this.playerInHitRecovery()||this.trailing.length>0||!this.ready(chain.next)) return false
    if(this.elapsed<(this.chainReuse.get(chain)??0))return false
    const d=flatDistance(this.m,this.p)
    if(chain===cutOff && (d<2.35||d>11.25) || chain===chase && (d<4.6||d>12.6)
      || chain===ring && (!this.goldOn||d<2.75||d>5.35)
      || chain===inside && (d<1.82||d>2.64) || chain===zigzag && (d<2.25||d>5.8)
      || chain===crush && (d<2.85||d>5.25) || chain===claw&&(d<4.05||d>9)
      || chain===breath&&(d<9.15||d>12.8||this.goldOn||this.poison)) return false
    const radial=yawTo(this.m,this.p)
    const angles=chain.next==='goldHalo'?[0,Math.PI]:
      chain.next==='goldFan'?[0,1.3,-1.3,Math.PI/2,-Math.PI/2]:
        chain.next==='cry'?[0,.25,-.25]:[Math.PI/2,-Math.PI/2]
    const length=chain.next==='cry'?16.1-d:chain.next==='goldFan'?5.1:3
    // The last marker must actually exit the next attack, not merely be on valid terrain.
    for(const angle of angles) {
      const heading=radial+angle
      let clear=true
      for(let i=1,steps=Math.ceil(length/.5);i<=steps&&clear;i++){
        const step=length*i/steps
        const x=this.p.x+Math.sin(heading)*step,z=this.p.z+Math.cos(heading)*step
        const dest=this.escapeProbe.set(x,this.arena.height(x,z),z)
        this.arena.resolve(dest,.54)
        const r=flatDistance(dest,this.m)
        if(Math.hypot(dest.x-x,dest.z-z)>.16 || r<this.monster.data.radius+.54
          ||this.trails.some(t=>pointSegmentSquared(dest,t.from,t.to)<(t.r+.30)**2))clear=false
        else if(chain.next==='goldHalo'&&(r<2.35||r>5.75))return true
        else if(chain.next==='goldFan'&&(r>8.05||Math.abs(wrap(yawTo(this.m,dest)-radial))>goldFanHalfAngle+.08))return true
        else if(chain.next==='cry'&&r>15.53)return true
      }
      if(clear&&(chain.next==='goldLanes'||chain.next==='goldPeck'))return true
    }
    return false
  }
  private pickFollow(a:Action) {
    if(!this.goldTrial||a.chain||a.hit||this.elapsed<this.nextChain||!this.soloTurns||this.playerInHitRecovery()) return
    const travelX=this.p.x-a.startPlayer.x, travelZ=this.p.z-a.startPlayer.z
    const cross=Math.abs(travelX*Math.cos(a.yaw)-travelZ*Math.sin(a.yaw))
    const d=flatDistance(this.m,this.p),retreat=d-a.dist
    const chain=a.id==='goldFan'&&(cross>1.60||cross>.85&&Math.abs(this.moveAcross)>2.4)?cutOff:
      a.id==='goldFan'&&retreat>2.1?breath:
      a.id==='goldPeck'&&(retreat>1.35||retreat>.62&&this.moveOut>1.9)?chase:
      a.id==='goldPeck'&&retreat< -1.05?crush:
      a.id==='magnet'&&a.chargeBait?ring:
      a.id==='goldHalo'&&retreat< -1.05?inside:
      a.id==='goldLanes'&&cross>1.35&&retreat< -.65?zigzag:
      a.id==='scratch'&&retreat>1.05?claw:undefined
    return chain&&this.canFollow(chain)?chain:undefined
  }
  private begin(id:KokkoMove,height=0,chain?:GoldChain) {
    const wind=moves[id].wind*(id==='scratch'&&this.elapsed<this.chargedUntil?.58:id==='scratch'&&this.rage?.88:1)
    const yaw=id==='tail'||tailDrop(id)?this.bossYaw:yawTo(this.m,this.p)
    const from=this.m.clone()
    const a:Action={id,t:0,wind,from,goal:this.p.clone(),startPlayer:this.p.clone(),yaw,
      marks:new Set(),pass:1,phase:0,side:this.lateral,chain,chargeBait:id==='magnet'&&this.magnetPending,
      height,dist:flatDistance(from,this.p),safeYaw:yaw+(this.lateral>0?.46:-.46),hit:false}
    this.lateral*=-1
    if(this.goldTrial){
      this.recentMoves.unshift(id)
      if(this.recentMoves.length>3)this.recentMoves.pop()
    }
    this.action=a
    this.next.set(id,this.elapsed+moves[id].cd)
    this.setBoss('windup')
    const cue=id==='ultimate'||id==='magnet'?'vortex':id==='rain'?'air-pressure':id==='charge'||id==='cry'?'wyvern-roar':'beam-charge'
    this.fx.sound(cue,this.m,id==='charge'||id==='cry'?.42:.57)
    if(id==='scratch') {
      if(this.elapsed>=this.nextScratchVoice) {
        this.nextScratchVoice=this.elapsed+4.6
        this.fx.sound(kokkoVoices.scratch,this.m)
      }
    } else if(!isGoldMove(id)&&id!=='charge'&&id!=='kick'&&id!=='cry') this.fx.sound(kokkoVoices[id],this.m)
    this.callout=moves[id].label+' · '+moves[id].tell
    if(id==='swap') {
      const state=this.goldOn&&this.poison?'毒＋金粉 → そのまま':this.goldOn?names.gold+' → '+names.poison:this.poison?names.poison+' → '+names.gold:names.clean+' → 短い毒'
      this.callout=moves[id].label+' · '+state
    }
    if(id==='ultimate') this.ultimateCount++
    if(id==='magnet'){this.magnetPending=false;this.chargeLevel=0}
    if(isGoldMove(id)) this.placeGold(a,id)
    if(chain) this.callout=chain.label+' · '+moves[id].label+' · '+moves[id].tell
    if(id==='charge') this.edgeGoal(a,0)
    // Only the kick tracks a new landing point. The tail uses the original rear tell.
    if(id==='kick') this.landGoal(a,0)
  }
  private finish(id:KokkoMove) {
    const prior=this.action
    this.follow=prior&&this.pickFollow(prior)
    if(prior&&!prior.chain&&!this.follow)this.soloTurns=1
    this.action=undefined
    this.last=id
    this.recovery=this.restTime=this.follow?(this.rage?.44:.52):moves[id].rest+(id==='charge'?clamp((flatDistance(this.m,this.p)-7)/6.35,0,1.85):0)
    if(id==='charge') { this.topples++; this.fx.sound(kokkoVoices.topple,this.m) }
    this.lift=0
    if(id==='kick'||id==='poisonDrop'||id==='goldDrop') this.groundedAt=this.elapsed
    this.setBoss(id==='charge'?'fall':'recovery')
    this.callout=this.follow?this.follow.label+' · 追撃に備えろ':id==='charge'?'コケ突進 · 転倒した！':id==='kick'||id.includes('Drop')?'着地 · 反撃のチャンス':id==='ultimate'?'金粉吸い込み · 息切れ':''
  }
  private aim(a:Action,dt:number,rate=6) {
    if(a.t<a.wind*.70) a.yaw=yawTo(this.m,this.p)
    this.bossYaw+=clamp(wrap(a.yaw-this.bossYaw),-rate*dt,rate*dt)
  }
  private marked(a:Action,key:number,t:number) {
    if(a.t<t||a.marks.has(key)) return false
    a.marks.add(key);return true
  }
  private inRear(range:number,yaw=this.bossYaw) {
    const distance=flatDistance(this.m,this.p)
    return distance>.01&&distance<=range&&Math.abs(wrap(yawTo(this.m,this.p)-yaw-Math.PI))<=rearArc
  }
  private frontal(r:number,arc:number,yaw=this.bossYaw) {
    return flatDistance(this.m,this.p)<=r&&Math.abs(wrap(yawTo(this.m,this.p)-yaw))<arc
  }
  private wave(a:Action,key:number,start:number,radius:number,speed:number,dt:number,color:number,hit:()=>void) {
    const t=a.t-start,r=t*speed
    if(t<0||r>radius+1.85) return
    const limit=Math.max(.1,Math.min(r,radius))
    const show=clamp((radius+1.85-r)/1.85,0,1)
    this.visuals.wave(a.from,limit,this.elapsed,color,show)
    const d=flatDistance(a.from,this.p)
    if(d<=radius+.48&&d<=r+.59&&d>=r-speed*dt-.89&&this.marked(a,key,start)) hit()
  }
  private edgeGoal(a:Action, lead:number) {
    const p=this.point.copy(this.p).addScaledVector(this.velocity,lead)
    a.yaw=yawTo(a.from,p)
    const x=a.from.x,z=a.from.z,r=this.arena.radius-this.monster.data.radius-.24
    const sx=Math.sin(a.yaw),sz=Math.cos(a.yaw)
    const b=x*sx+z*sz
    const travel=Math.min(58,Math.max(1,-b+Math.sqrt(Math.max(0,b*b-(x*x+z*z-r*r)))))
    a.goal.copy(a.from).addScaledVector(forward(a.yaw,this.dir),travel)
    this.arena.resolve(a.goal,this.monster.data.radius+.17)
    a.dist=flatDistance(a.from,a.goal)
  }
  private landGoal(a:Action,lead:number) {
    a.goal.copy(this.p).addScaledVector(this.velocity,lead)
    this.arena.resolve(a.goal,2.35)
    a.yaw=yawTo(this.m,a.goal)
  }
  private placeGold(a:Action,k:GoldMove) {
    const side=forward(a.yaw+Math.PI/2,new Vector3()).multiplyScalar(a.side)
    if(peckLead(a.chain) && side.dot(this.velocity)<-.4) side.negate()
    if(k==='goldPeck') {
      const lead=peckLead(a.chain)?Math.min(.39,1.85/Math.max(1,this.velocity.length())):.16
      const first=a.goal.addScaledVector(this.velocity,lead)
      this.arena.resolve(first,1.88)
      const second=first.clone().addScaledVector(side,peckLead(a.chain)?3.15:2.85)
      this.arena.resolve(second,1.88)
      a.goldMarks=flatDistance(first,second)>2.4?[first,second]:[first]
    } else if(k==='goldLanes') {
      const f=forward(a.yaw,new Vector3())
      const lane=(offset:number)=> {
        const start=a.from.clone().addScaledVector(side,offset).addScaledVector(f,1.2)
        const end=start.clone().addScaledVector(f,14)
        this.arena.resolve(start,.95);this.arena.resolve(end,.95)
        return [start,end]
      }
      const [start,end]=lane(0), [start2,end2]=lane(a.chain===chase?2.65:3.0)
      a.goldMarks=flatDistance(start2,end2)>3 && flatDistance(start,start2)>2 &&
        flatDistance(end,end2)>2?[start,end,start2,end2]:[start,end]
    }
  }
  private goldMove(a:Action,k:GoldMove,dt:number) {
    const t=a.t,w=a.wind,after=t-w
    const load=smooth(t/w)*(1-smooth((after+.06)/.33))
    const strike=beat(after,-.12,.07,.48)+
      ((k==='goldPeck'||k==='goldLanes')?.65*beat(after,.30,.47,.80):0)
    this.bossYaw+=clamp(wrap(a.yaw-this.bossYaw),-dt*8,dt*8)
    const tail=k==='goldLanes', head=k==='goldPeck', halo=k==='goldHalo'
    this.pose({crouch:-.24*load-.19*strike,neck:(head?.43:-.40)*load+(head?.96:.38)*strike,
      head:(head?-.52:-.25)*load+(head?-.63:.23)*strike,spread:(halo?.98:.68)*load+.52*strike,
      flap:Math.sin(t*19)*.20*load+(halo?.64:.42)*strike,tailLift:(tail?.82:.26)*load+.28*strike,
      tailSwing:a.side*(tail?-.75*load+1.19*strike:.21*strike),tailSnap:tail?.86*strike:0,
      bank:a.side*.19*strike,twist:a.side*(tail?.40:.22)*strike,vibe:.60*load+.47*strike},gold,.40*load+.60*strike)
    const labelColor=gold
    const warning=.62+.32*smooth(t/w)
    const apply=(i:number,at:number,where:Vector3,inside:boolean,n:number)=>{
      if(!this.marked(a,i,at)) return
      this.fx.sound(i===0?'air-pressure':'metal-swipe',where,.63)
      this.fx.burst(where,labelColor,false,.86)
      if(!a.hit&&inside)a.hit=!!this.damage(n,where,k,'gold')
    }
    if(this.marked(a,19,w)) this.setBoss('attack')
    if(k==='goldFan'){
      const r=7.8
      if(after<.26)this.visuals.goldFan(a.from,a.yaw,r,after<0?warning:Math.max(0,1-after/.26))
      this.monster.emitter(a.side>0?'WingHandL':'WingHandR',this.mouth)
      if(after>=0&&after<.38)
        this.visuals.spray(this.mouth,this.point.copy(a.from).addScaledVector(forward(a.yaw,this.dir),r*.88),t,gold,1-after/.39)
      apply(0,w,a.from,this.frontal(r,goldFanHalfAngle,a.yaw),22)
    } else if(head) {
      a.goldMarks?.forEach((center,i)=>{
        const at=w+i*.42, r=i?1.70:1.95
        if(t<at)this.visuals.ring(center,r,gold,warning*(i&&after<0?.66:1))
        else if(t<at+.31)this.visuals.wave(center,r*smooth((t-at)/.23),t,gold,1-(t-at)/.31)
        apply(i,at,center,flatDistance(this.p,center)<=r,18)
      })
    } else if(tail) {
      const marks=a.goldMarks!
      for(let i=0;i<marks.length;i+=2){
        const from=marks[i],to=marks[i+1],at=w+i*(a.chain===chase?.17:.22)
        const age=t-at, width=.92, d=flatDistance(from,to)
        if(age<.21)this.visuals.lane(from,to,width,gold,warning)
        const f=this.dir.copy(to).sub(from).setY(0).normalize()
        const x=this.p.x-from.x,z=this.p.z-from.z
        const along=x*f.x+z*f.z
        const side=Math.abs(x*f.z-z*f.x)
        if(age>=0&&age<.28)
          this.visuals.spray(from,this.point.copy(from).lerp(to,smooth(age/.16)),t,gold,1-age/.28)
        apply(i,at,from,along>=0&&along<=d&&side<=width,24)
      }
    } else {
      if(after<.29)this.visuals.goldHalo(a.from,after<0?warning:1-after/.29)
      if(after>=0&&after<.31)this.visuals.wave(a.from,3.6+1.8*smooth(after/.25),t,gold,1-after/.31)
      const d=flatDistance(a.from,this.p)
      apply(0,w,a.from,d>=2.65&&d<=5.4,22)
    }
    if(after>(head||tail?.83:.47)) this.finish(k)
  }
  private updateMove(a:Action,dt:number) {
    const t=a.t,w=a.wind,p=smooth(t/w), post=t-w
    const k=a.id
    if(isGoldMove(k)){this.goldMove(a,k,dt);return}
    if(k==='charge'){this.chargeMove(a,dt);return}
    if(k==='rain'){this.rainMove(a,dt);return}
    if(k==='kick'||k==='poisonDrop'||k==='goldDrop'){this.airEnd(a,dt);return}
    if(k==='ultimate'){this.ultimate(a,dt);return}
    if(k==='magnet'){this.magnet(a,dt);return}
    if(t<w&&k!=='tail') {
      if(a.chain)this.bossYaw+=clamp(wrap(a.yaw-this.bossYaw),-dt*7,dt*7)
      else this.aim(a,dt)
    }
    if(this.marked(a,19,w)) this.setBoss('attack')
    if(k==='scratch'){
      const snap=beat(t,w-.15,w+.075,w+.40)
      if(t>=w&&t<w+.14) {
        this.moveEntity(this.m,forward(a.yaw,this.dir),dt*4.75,this.monster.data.radius,this.p,.44)
        if(!a.hit&&this.frontal(3.23,1.0,a.yaw)){
          a.hit=true;this.damage(15,a.from,k,'poison')
        }
      }
      if(this.marked(a,0,w)) this.fx.sound('metal-swipe',this.m,.52)
      this.pose({pitch:-.17*p+.31*snap,strike:a.side*(.43*p+.62*snap),neck:.55*snap,head:-.28*snap,
        spread:.24+.28*snap,flap:a.side*.48*snap,twist:.35*a.side*snap,tailLift:.20*p,tailSwing:-.51*a.side*snap,vibe:snap},violet,.25+.39*p)
      if(t>w+.36) this.finish(k)
      return
    }
    if(k==='tail'){
      const left=beat(t,w-.22,w+.01,w+.36),right=beat(t,w+.25,w+.53,w+.96),slam=beat(t,w+.83,w+1.15,w+1.61)
      this.bossYaw=a.yaw+a.side*(left-.93*right)*.69
      this.pose({tailSwing:a.side*(1.01*left-1.1*right),tailLift:1.27*beat(t,w+.52,w+.94,w+1.19)-.82*slam,
        tailSnap:.98*slam,vibe:.75*(left+right+slam),bank:a.side*(left-right)*.24,neck:-.18*slam,
        head:.22*slam,crouch:-.11*p-.24*slam,spread:.30+.36*slam,flap:.35*slam},violet,.21+.54*slam)
      const tailImpact=this.point.copy(a.from).addScaledVector(forward(a.yaw,this.dir),-2.50)
      const hits=[w,w+.52,w+1.14]
      hits.forEach((time,i)=>{
        if(t>=time-.20 && t<time && i===2) this.visuals.ring(tailImpact,1.95,danger,.69)
        if(this.marked(a,i,time)){
          this.fx.sound(i===2?'shockwave':'metal-swipe',this.m,.70)
          if(i===2){
            this.fx.burst(tailImpact,violet,false,.72)
            if(flatDistance(tailImpact,this.p)<=1.95) this.damage(28,tailImpact,k,'poison')
          } else if(this.inRear(4.1,a.yaw)) this.damage(16,this.m,k)
        }
      })
      this.wave(a,8,w+1.31,60,25.2,dt,violet,()=>this.damage(12,a.from,k,'guardPoison'))
      if(t>w+1.79){
        this.trailing.push({a,key:8,start:w+1.31,radius:60,speed:25.2,color:violet,hit:()=>this.damage(12,a.from,k,'guardPoison')})
        this.finish(k)
      }
      return
    }
    const color=k==='cry'?violet:k==='swap'?0xdc9bff:gold
    const pulse=beat(t,w-.21,w+.10,w+.69)
    this.pose({head:-.24*p+.31*pulse,neck:-.54*p+.81*pulse,spread:.69*p+.28*pulse,flap:Math.sin(t*18)*(.18+.58*pulse),
      tailLift:.2*p,tailSwing:.12*Math.sin(t*6),vibe:.43*p+.5*pulse,shake:.51*p,crouch:-.16*p+.10*pulse},color,.53*p)
    if(t<w){
      this.visuals.ring(a.from,.7+2.8*p,color,.7)
      if(k==='dust'){
        const d=Math.min(120,this.arena.radius*2.05)
        this.visuals.lane(a.from,this.point.copy(a.from).addScaledVector(forward(a.safeYaw,this.dir),d),2.15,white,p,true)
      }
    }
    if(this.marked(a,0,w)) {
      this.fx.sound(k==='cry'?'wyvern-roar':k==='dust'?'air-pressure':'shield-on',this.m,.73)
      this.fx.burst(this.m,color,k!=='dust',1)
    }
    const radius=k==='dust'?60:k==='swap'?17:15
    this.wave(a,1,w,radius,k==='dust'?23:20,dt,color,()=>{
      if(k==='dust'){
        const dx=this.p.x-a.from.x,dz=this.p.z-a.from.z
        if(dx*Math.sin(a.safeYaw)+dz*Math.cos(a.safeYaw)<0||Math.abs(dx*Math.cos(a.safeYaw)-dz*Math.sin(a.safeYaw))>2.15) this.contactStatus('gold')
      } else if(k==='swap') this.contactStatus('swap')
      else this.damage(13,a.from,k,'strong',true)
    })
    if(t>w+(k==='dust'?.80:k==='cry'?.84:.95)) this.finishWithWave(a,k,radius,k==='dust'?23:20,color)
  }

  private finishWithWave(a:Action,k:'dust'|'cry'|'swap',radius:number,speed:number,color:number) {
    this.trailing.push({a,key:1,start:a.wind,radius,speed,color,hit:()=>{
      if(k==='dust'){
        const dx=this.p.x-a.from.x,dz=this.p.z-a.from.z
        if(dx*Math.sin(a.safeYaw)+dz*Math.cos(a.safeYaw)<0||Math.abs(dx*Math.cos(a.safeYaw)-dz*Math.sin(a.safeYaw))>2.15) this.contactStatus('gold')
      } else if(k==='swap') this.contactStatus('swap')
      else this.damage(13,a.from,k,'strong',true)
    }})
    this.finish(k)
  }
  private chargeMove(a:Action,dt:number) {
    const age=a.t-a.phase, two=a.pass===2, wind=two?.71:a.wind
    if(!a.trail) {
      const q=smooth(age/wind)
      if(age<wind*.65) this.edgeGoal(a,two?.12:.09)
      this.bossYaw+=clamp(wrap(a.yaw-this.bossYaw),-dt*9.8,dt*9.8)
      this.visuals.lane(a.from,a.goal,1.31,danger,q)
      this.pose({pitch:.33*q,neck:-.28*q,head:-.32*q,spread:.4*q,crouch:-.29*q,tuck:.22*q,flap:Math.sin(age*16)*.25,
        tailLift:.52*q,tailSwing:a.side*.33*q,vibe:.83*q,shake:.48*q},violet,.54*q)
      if(age>=wind) {
        this.bossYaw=a.yaw;this.setBoss('attack')
        a.trail=this.addTrail(a.from,a.from,1.23,6.7)
        this.fx.sound('wyvern-roar',this.m,two?.51:.45)
        if(!two) this.fx.sound(kokkoVoices.charge,this.m)
      }
      return
    }
    const speed=(two?22:20.6)*(this.rage?1.09:1)
    this.prev.copy(this.m)
    const dist=flatDistance(this.m,a.goal)
    if(dist>0.001) this.moveEntity(this.m,this.dir.copy(a.goal).sub(this.m).setY(0).normalize(),Math.min(dist,speed*dt),this.monster.data.radius,this.p,0)
    a.trail.to.copy(this.m);a.trail.end=this.elapsed+6.7
    if(!a.hit&&pointSegmentSquared(this.p,this.prev,this.m)<1.31**2){a.hit=true;this.damage(two?31:26,this.m,'charge','poison',false,true)}
    this.gait+=dt*(two?32:28)
    const edge=1-clamp(dist/3.1,0,1)
    this.pose({stride:1.29,gait:this.gait,pitch:.33+edge*.34,bank:Math.sin(this.gait*.50)*.12,
      neck:.35,head:-.24+.45*edge,tuck:.06,spread:.26+.46*edge,flap:Math.sin(this.gait)*.35,tailLift:.26+edge*.37,tailSwing:Math.sin(this.gait*.55)*.27,vibe:1.0,shake:.15},violet,.6)
    this.monster.emitter('Tail05',this.mouth)
    this.visuals.spray(this.mouth,sample(this.prev,a.trail.from),this.elapsed,violet,.45)
    if(dist<.32 || flatDistance(this.prev,this.m)<.008 || age>wind+3.07) {
      if(!two){
        a.pass=2;a.phase=a.t;a.from.copy(this.m);a.trail=undefined;a.hit=false;this.edgeGoal(a,.09)
        this.setBoss('windup');this.callout='コケ突進 · 返し突進！ 線の横へ'
        this.fx.sound('air-pressure',this.m,.76)
      } else {
        this.fx.sound('elastic-slam',this.m,.94);this.fx.burst(this.m,violet,true,1.12)
        this.finish('charge')
      }
    }
  }
  private magnet(a:Action,dt:number) {
    const t=a.t,w=a.wind,p=smooth(t/w),post=t-w
    const flare=beat(t,w-.02,w+.32,w+.76)
    this.aim(a,dt,7)
    const active=this.elapsed<this.chargedUntil
    if(t<w) {
      this.visuals.ring(a.from,10.5,danger,.37+.56*p)
      this.visuals.aura(this.m,t,gold,2.1,90,.45+.50*p)
    }
    if(this.marked(a,0,w)){
      this.setBoss('attack');this.chargedUntil=this.elapsed+7.4;this.next.set('scratch',this.elapsed)
      this.callout='電磁熟考 · 金粉を引き寄せる！'
      this.fx.sound('beam-release',this.m,.7)
    }
    this.monster.emitter('Head',this.mouth)
    if(post>=0&&post<.66){
      this.visuals.inhale(this.mouth,this.m,t*1.46)
      if(this.goldOn&&flatDistance(this.m,this.p)<10.5){
        if(this.playerCollisionImmune) this.cleanGoldOnEvade()
        else this.moveEntity(this.p,this.dir.copy(this.m).sub(this.p).setY(0).normalize(),dt*8.8*(1-post*.56),.44,this.m,this.bossGroundRadius)
      }
    }
    if(post>.54&&post<1.42){
      const contacts=[.62,1.09]
      for(const [i,at] of contacts.entries()) if(this.marked(a,5+i,w+at)){
        if(this.frontal(3.18,1.08) && this.damage(15,this.m,'scratch','poison')) a.hit=true
        this.fx.sound('metal-swipe',this.m,.58)
      }
    }
    const claw=beat(post,.42,.62,.92)-beat(post,.90,1.09,1.39)
    this.pose({neck:-.48*p+.61*flare,head:.25*flare,spread:.75*p+.2*flare,flap:Math.sin(t*24)*p*.62,shake:p*.94,
      tailLift:.38*p,tailSwing:.47*Math.sin(t*15)*p,tailSnap:flare,twist:claw*.5,strike:claw*.94,
      pitch:claw*.32,crouch:-.18*p,vibe:active?.86:.48},gold,.42+.46*p)
    if(post>1.43) this.finish('magnet')
  }
  private rainMove(a:Action,dt:number) {
    const t=a.t,w=a.wind,q=smooth(t/w),s=clamp((t-w)/3.18,0,1)
    if(t<w) {
      this.aim(a,dt,8)
      this.visuals.ring(a.from,2.46,gold,.31+.49*q)
    } else {
      if(this.marked(a,0,w)){
        this.setBoss('attack');a.yaw=yawTo(a.from,this.p);this.fx.sound('wing-dive',this.m,.82)
      }
      const radius=8.1
      const f=smooth(s),side=Math.sin(s*Math.PI*1.15)*radius*a.side
      const x=a.from.x+Math.sin(a.yaw)*(f*11-1.3*Math.sin(s*Math.PI))+Math.cos(a.yaw)*side
      const z=a.from.z+Math.cos(a.yaw)*(f*11-1.3*Math.sin(s*Math.PI))-Math.sin(a.yaw)*side
      this.prev.copy(this.m);this.m.set(x,0,z);this.arena.resolve(this.m,1.4)
      // Hold the flight heading through landing selection so the hunter can flank.
      if(s<.74) this.bossYaw+=clamp(wrap(yawTo(this.m,this.p)-this.bossYaw),-dt*4.9,dt*4.9)
      this.lift=Math.min(kokkoFlight.rain,kokkoFlight.rain*smooth(s/.40)+Math.sin(s*11)*.20*s)
      this.point.copy(this.p).addScaledVector(this.velocity,.20)
      if(s<.54) a.goal.lerp(this.point,.095)
      const direction=forward(a.yaw+Math.PI*.5,this.dir)
      a.goal.addScaledVector(direction,dt*2.45*a.side)
      this.arena.resolve(a.goal,1.7)
      this.visuals.ring(a.goal,2.38,gold,.64+.23*Math.sin(t*16))
      this.monster.emitter('Head',this.mouth)
      if(s>.26&&s<.90){
        this.visuals.spray(this.mouth,a.goal,this.elapsed,gold)
        this.visuals.aura(a.goal,this.elapsed,gold,2.30,45,.86)
        if(!a.hit && flatDistance(this.p,a.goal)<2.34) {
          if(this.playerCollisionImmune){this.cleanGoldOnEvade();a.hit=true}
          else if(this.damage(14,a.goal,'rain','gold',true)) a.hit=true
        }
      }
    }
    const liftWave=t<w?Math.sin(t*19)*q*.34:Math.sin((t-w)*21.4)*(.82-.27*s)
    const wing=1-.65*Math.sin(Math.PI*s)
    this.pose({crouch:t<w?-.41*q:0,pitch:-.42*q+.76*s,bank:a.side*Math.sin(Math.PI*s)*.45,
      spread:t<w?.24+.95*q:.67+.46*wing,flap:liftWave,tuck:.89*smooth(s/.38),talon:.35*q*(1-s),
      neck:-.37+.59*s,head:.28*s,tailLift:-.44*q+.83*s,tailSwing:a.side*(.43+.25*s),vibe:.6+.4*q},gold,.27+.52*s)
    if(t>w+3.16) this.startRainLanding()
  }
  private startRainLanding() {
    if(!this.inRear(rearAirRange)) {
      this.begin('kick',this.lift)
      return
    }
    const id=this.nextRearDrop
    this.nextRearDrop=id==='poisonDrop'?'goldDrop':'poisonDrop'
    this.begin(id,this.lift)
  }
  private airEnd(a:Action,dt:number) {
    const kick=a.id==='kick', poison=a.id==='poisonDrop', color=poison?violet:gold
    const t=a.t,w=a.wind,land=w+(kick?.71:.93),burst=land+(kick?.20:poison?.15:.44)
    const q=smooth(t/w), dive=clamp((t-w)/(land-w),0,1), slam=beat(t,land-.17,land+.06,land+.56)
    if(kick&&t<w*.73) this.landGoal(a,.18)
    if(t>=w) {
      const progress=smooth(dive)**(kick?1.38:1.03)
      const bodyLanding=kick?a.goal:this.point.copy(a.goal)
        .addScaledVector(forward(a.yaw,this.dir),Math.min(2.05,a.dist*.65))
      this.m.lerpVectors(a.from,bodyLanding,progress)
      this.arena.resolve(this.m,this.monster.data.radius)
    }
    if(kick) this.bossYaw+=clamp(wrap(a.yaw-this.bossYaw),-dt*9,dt*9)
    else this.bossYaw=a.yaw
    const high=kick?.53:.69
    this.lift=t<w?mix(a.height,poison||!kick?kokkoFlight.drop:kokkoFlight.low,q*.42):
      Math.max(0,mix(a.height,poison||!kick?kokkoFlight.drop:kokkoFlight.low,.42)*(1-dive**(1+high))+(kick?0:Math.sin(dive*Math.PI)*1.02))
    if(dive>.79 && dive<1 && this.lift<2.95) this.lift=Math.min(this.lift,2.45)
    if(t>=land) this.lift=0
    const r=kick?7.2:poison?5.7:6.3
    if(t<burst) {
      this.visuals.ring(a.goal,kick?2.12:2.28,danger,.94)
      this.visuals.ring(a.goal,r,color,.48+.32*q)
      if(!kick && !poison && t>=land) this.visuals.aura(a.goal,t,gold,r*.82,85,.92)
    }
    if(this.marked(a,0,w)){this.setBoss('attack');this.fx.sound('wing-dive',this.m,.87)}
    if(this.marked(a,1,land)){
      this.fx.sound(kick?'emperor-impact':'elastic-slam',a.goal,.88)
      this.fx.burst(a.goal,color,true,1.1)
      if(flatDistance(this.p,a.goal)<2.27){
        a.hit=!!this.damage(kick?37:29,a.goal,a.id,poison?'poison':'gold',false,true)
      }
    }
    if(this.marked(a,2,burst)){
      this.fx.sound('shockwave',a.goal,.82)
      if(poison) this.addTrail(a.goal,a.goal,3.45,4.9)
    }
    if(t>=burst&&t<burst+.52) {
      const rad=r*clamp((t-burst)/.39,0,1)
      this.visuals.wave(a.goal,rad,t,color,1-(t-burst)/.58)
      const d=flatDistance(this.p,a.goal)
      if(!a.hit&&d<=r&&d<rad+.31&&this.marked(a,3,burst)) this.damage(kick?26:poison?23:24,a.goal,a.id,poison?'poison':'gold')
    }
    const spin=kick?0:-tau*smooth(clamp((dive+.03)/.85,0,1))
    const pullback=beat(t,0,w*.75,land)
    this.pose({pitch:kick?-.62*q+.94*dive-.24*slam:.13*q+.24*slam,bank:a.side*.26*(pullback+.35*slam),
      tailLift:kick?.44*q:-.31*q+1.01*beat(dive,.18,.68,1.03),tailSnap:slam*.91,tailSwing:a.side*.36*pullback,
      spin,neck:.39*q-.66*dive,head:-.58*q+.56*dive,spread:.91-.65*pullback+.28*slam,
      flap:Math.sin(t*23)*.48*(1-dive),tuck:kick?.33*(1-dive):.95*(1-dive),talon:kick?q*(1-.26*dive):.18*slam,
      strike:kick?a.side*mix(.3,1.45,dive)*(1-.65*slam):0,crouch:-.33*slam,vibe:.71+.26*slam},color,.42+.45*pullback)
    if(t<land){
      this.monster.emitter(kick?(a.side>0?'FootL':'FootR'):'Tail07',this.mouth)
      this.visuals.aura(this.mouth,t,color,.63,47,.86)
    }
    if(t>burst+.54) this.finish(a.id)
  }
  private ultimate(a:Action,dt:number) {
    const t=a.t,w=a.wind,p=smooth(t/w)
    this.aim(a,dt,4.8)
    this.monster.emitter('Head',this.mouth)
    const blast=beat(t,w-.12,w+.16,w+.75)
    if(t<w){
      this.visuals.inhale(this.mouth,this.m,t)
      const r=5.5+17*(1-p)
      this.visuals.ring(a.from,r,gold,.49+.45*Math.sin(t*8)**2)
      if(t>w-.66) this.visuals.ring(a.from,3.1+.4*Math.sin(t*18),white,.90)
    }
    if(this.marked(a,10,w-.92)) this.fx.sound(kokkoVoices.blast,this.m)
    if(this.marked(a,9,w)){
      this.setBoss('attack')
      this.fx.sound('beam-release',this.m,.98)
      this.fx.sound('shockwave',this.m,.94)
      this.fx.burst(this.m,gold,true,1.30)
    }
    this.pose({neck:-.68*p+1.35*blast,head:-.38*p+.69*blast,tailLift:.51*p-.9*blast,
      tailSnap:blast,tailSwing:.17*Math.sin(t*20)*p,shake:p*.87,spread:.64*p+.59*blast,
      flap:Math.sin(t*26)*(.2*p+.58*blast),pitch:-.21*p+.40*blast,vibe:p,crouch:-.16*p-.12*blast},gold,.62*p+.29*blast)
    const hit=()=>this.damage(61,a.from,'ultimate',undefined,true,true)
    this.wave(a,1,w,62,24,dt,gold,hit)
    if(t>w+1.02){
      this.trailing.push({a,key:1,start:w,radius:62,speed:24,color:gold,hit})
      this.finish(a.id)
    }
  }
}
