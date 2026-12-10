import { Vector3 } from 'three'
import { Battle } from '../battle'
import { clamp, flatDistance, forward, mix, pointSegmentSquared, smooth, wrap, yawTo } from '../math'
import type { MonsterModel } from '../monster-model'
import { chooseAttack } from './ai'
import { attackIds, attacks, baseDamage, ganmelVoices, magicDamageScale, rage, roll, topple, wallClearance, type GanmelAttack } from './config'
import { aimBaseDamage, aimMoves, hammerTell, hammerDrop, hammerCatch, type AimAttack } from './aim-trial'
import { GanmelWarnings } from './warnings'

const rollClearance = 1.6
const mobileStep = .15
const riseTime = .64
const rageTime = 1.05
const fallAngle = 1.51
const lowRoll = 1.34
const fullTurn = Math.PI * 2

export class GanmelBattle extends Battle {
  readonly warnings = new GanmelWarnings()
  private readonly facing = new Vector3()
  private readonly origin = new Vector3()
  private readonly landing = new Vector3()
  private readonly previousCenter = new Vector3()
  private readonly previousHead = new Vector3()
  private readonly previousGrip = new Vector3()
  private readonly point = new Vector3()
  private readonly previousPlayer = new Vector3()
  private readonly velocity = new Vector3()
  private readonly history: GanmelAttack[] = []
  private readonly readyAt: Record<GanmelAttack, number> = {slam:0, offset:0, charge:0, sweep:0, jump:0, tremor:0, berserk:0}
  private id?: GanmelAttack
  private nextDecision = 0
  private nearTime = 0
  private rushDistance = 0
  private traveled = 0
  private runNumber = 0
  private rolled = lowRoll
  private locked = false
  private hit = false
  private impact = false
  private usedBerserk = false
  private nextTrail = 0
  private tipDamage = 0
  private protectedUntil = 0
  private reactionUntil = 0
  private fallFrom = 0
  private fallFor: number = topple.duration
  private fallDirection = 1
  private deathPitch = 0
  private pitch = 0
  private poseYaw = 0
  private bank = 0
  private footPivot = 1
  private fallYaw = 0
  private fallBank = 0
  private fallPivot = 1
  private wait = 0
  private aimSide = 0
  private nextAimSide = 1
  private readonly aimCenter = new Vector3()

  private get aimTrial() { return this.monster.data.id==='ganmel' && this.monster.data.soloImpactTuned===true }

  constructor(...args: ConstructorParameters<typeof Battle>) {
    super(...args)
    this.monster.groundHeight = this.arena.height
    this.reset()
  }

  override get lockTarget() {
    // Reuse the existing lock button. Even with this aim point, strikes still have to overlap the head.
    if(this.aimTrial && this.lock && this.bossState==='recovery' && (this.id==='slam'||this.id==='offset'))
      return this.monster.parts[0].center
    return super.lockTarget
  }

  override reset() {
    super.reset()
    // Battle initializes the shared controller before subclass fields exist.
    if (!this.warnings) return
    this.warnings.hide()
    this.id = undefined
    this.history.length = 0
    for (const id of attackIds) this.readyAt[id] = id === 'charge' ? 1 : 0
    this.nextDecision = .35
    this.nearTime = this.tipDamage = this.protectedUntil = this.reactionUntil = this.wait = 0
    this.runNumber = 0
    this.aimSide=0
    this.nextAimSide=1
    this.usedBerserk = false
    this.locked = this.hit = this.impact = false
    this.previousPlayer.copy(this.p)
    this.velocity.set(0, 0, 0)
    this.pose(0)
  }

  override update(...args: Parameters<Battle['update']>) {
    super.update(...args)
    if (this.outcome) this.warnings.hide()
  }

  protected override afterOpponentStep() {
    if (this.outcome) this.warnings.hide()
  }

  protected override canInterruptBoss() { return false }

  protected override magicBossDamage(damage: number) { return Math.round(damage * magicDamageScale) }

  protected override magicPartBonus(part: MonsterModel['parts'][number]) { return part.config.multiplier }

  protected override bossPartDamage(part: MonsterModel['parts'][number], damage: number) {
    return this.bossState === 'fall' && part.config.name === '頭部' ? Math.round(damage * topple.headBonus) : damage
  }

  protected override applyMonsterHit(...args:Parameters<Battle['applyMonsterHit']>) {
    const part=args[0]
    const weak=this.aimTrial && part.config.name==='頭部' && !args[6]
    if(weak)args[3]=0xffe394
    const damage=super.applyMonsterHit(...args)
    if(weak && damage>0 && !this.outcome && !this.rolling) {
      this.fx.sound('crystal',part.center,.66)
      this.fx.burst(part.center,0xffefaf,false,.40)
    }
    return damage
  }

  protected override onBossHit(_magic: boolean, damage: number, part: MonsterModel['parts'][number]) {
    if (this.bossHp === 0) {
      this.fx.sound(ganmelVoices.defeat, this.m)
      this.deathPitch = this.pitch
      this.rememberFallPose()
      this.endAttack()
      return
    }
    if (!this.rolling) {
      if (!this.id && (this.bossState === 'idle' || this.bossState === 'approach' || this.bossState === 'turn')) {
        this.reactionUntil = this.elapsed + .15
      }
      return
    }
    if (part.config.name !== '頭部' || this.elapsed < this.protectedUntil) return
    this.tipDamage += Math.max(16, damage)
    this.reactionUntil = this.elapsed + .17
    this.fx.sound('hit-armor', part.center, .78)
    this.fx.burst(part.center, 0xffda83, false, .52)
    if (this.tipDamage >= topple.threshold) this.fall(topple.duration, true)
  }

  protected override animateBossDefeat() {
    const t = smooth(this.outcomeTime / .78)
    const side = Math.cos(this.deathPitch) < 0 ? Math.PI + fallAngle : fallAngle
    this.pose(this.deathPitch + wrap(side - this.deathPitch) * t,
      this.fallYaw * (1 - t), this.fallBank * (1 - t), 0, this.fallPivot * (1 - t))
  }

  private get rolling() { return this.bossState === 'attack' && (this.id === 'charge' || this.id === 'berserk') }

  protected override updateBoss(dt: number) {
    const observed = this.delta.copy(this.p).sub(this.previousPlayer).multiplyScalar(1 / dt)
    observed.y = 0
    this.velocity.lerp(observed, .12)
    this.previousPlayer.copy(this.p)
    const distance = flatDistance(this.m, this.p)
    this.nearTime = distance < 3.65 ? this.nearTime + dt : Math.max(0, this.nearTime - dt * 2.5)

    if (this.bossState === 'fall' || this.bossState === 'stagger') {
      this.updateFall()
      return
    }
    if (this.bossState === 'rage') {
      const t = this.bt / rageTime
      this.pose(-.32 * Math.sin(Math.PI * clamp(t, 0, 1)), 0, .115 * Math.sin(t * 38) * (1 - clamp(t, 0, 1)))
      if (t >= 1) this.release()
      return
    }
    if (this.id) {
      this.updateAttack(dt, this.id)
      return
    }
    if (!this.rage && this.bossHp <= this.monster.data.hp * rage.hpRatio) {
      this.rage = true
      this.monster.setEnraged(true)
      this.setBoss('rage')
      this.callout = '怒り · 暴走連続回転に注意'
      this.fx.sound('summon', this.m)
      this.fx.burst(this.monster.parts[0].center, 0xff6942, true, .74)
      return
    }
    if (this.elapsed >= this.nextDecision && this.elapsed >= this.wait) {
      this.nextDecision = this.elapsed + mobileStep
      const next = this.select(distance)
      if (next) {
        this.begin(next)
        return
      }
    }
    this.reposition(dt, distance)
  }

  private select(distance: number) {
    const yaw = yawTo(this.m, this.p)
    const heading = forward(yaw, this.facing)
    const edge = this.arena.edgeDistance(this.m.x, this.m.z)
    const clearForward = this.clearPath(this.m, heading, 2.8, .58) >= 2.7
    this.point.copy(heading).negate()
    const clearBack = this.clearPath(this.m, this.point, 2.1, .58) >= 2.05
    return chooseAttack({
      distance, angle: wrap(yaw - this.bossYaw), nearTime: this.nearTime, aimTrial:this.aimTrial,
      awaySpeed: this.velocity.dot(heading), raging: this.rage, berserkUsed: this.usedBerserk,
      flankSpace: edge >= wallClearance && !this.arena.blocksGround(this.m.x, this.m.z, wallClearance),
      forwardSpace: clearForward && clearBack,
      chargeSpace: this.clearPath(this.m, heading, 10, rollClearance),
      jumpSpace: !this.arena.blocksGround(this.p.x, this.p.z, .95)
        && this.clearPath(this.m, heading, distance, .95) >= distance - .03,
    }, this.history, id => this.elapsed >= this.readyAt[id])
  }

  private reposition(dt: number, distance: number) {
    const toward = yawTo(this.m, this.p)
    const edge = this.arena.edgeDistance(this.m.x, this.m.z)
    const crowded = edge < 3.15 || this.arena.blocksGround(this.m.x, this.m.z, 2.2)
    const setUpBerserk = this.rage && !this.usedBerserk && distance < 4.6 && this.elapsed >= this.readyAt.berserk && this.nearTime < 2.5
    const stepYaw = crowded ? Math.atan2(-this.m.x, -this.m.z)
      : setUpBerserk ? toward + Math.PI : distance < 2.0 ? toward + Math.PI * .61 : toward
    const angle = wrap(toward - this.bossYaw)
    this.bossYaw += clamp(angle, -this.monster.data.ai.turnSpeed * dt, this.monster.data.ai.turnSpeed * dt)
    const speed = this.monster.data.speed * (this.rage ? rage.speed : 1)
    const translate = this.elapsed >= this.wait && (crowded || distance > 3.05 || distance < 2 || setUpBerserk)
    if (translate) {
      const step = speed * dt
      if (!this.tryStep(forward(stepYaw, this.facing), step)) {
        if (!this.tryStep(forward(stepYaw + 1.15, this.facing), step)) this.tryStep(forward(stepYaw - 1.15, this.facing), step)
      }
    }
    const moving = translate && (distance > 3.05 || crowded || distance < 2 || setUpBerserk)
    this.bossState = moving ? 'approach' : Math.abs(angle) > .25 ? 'turn' : 'idle'
    const wave = this.elapsed * (moving ? 15 : 3.6)
    const reaction = clamp((this.reactionUntil - this.elapsed) / .15, 0, 1)
    this.pose((moving ? .22 : .045) * Math.sin(wave) - reaction * .24, 0,
      clamp(angle, -.55, .55) * .25, moving ? .09 * Math.abs(Math.sin(wave)) : 0)
  }

  private tryStep(heading: Vector3, distance: number) {
    const x = this.m.x + heading.x * distance, z = this.m.z + heading.z * distance
    if (this.arena.blocksGround(x, z, this.monster.data.radius + .13)) return false
    if (Math.hypot(this.p.x - x, this.p.z - z) < this.monster.data.radius + .4) return false
    this.keepOnGround(x, z)
    return true
  }

  private keepOnGround(x: number, z: number) { this.m.set(x, this.arena.height(x, z), z) }

  private clearPath(origin: Vector3, heading: Vector3, length: number, radius: number) {
    for (let passed = 0; passed < length; passed += .24) {
      const next = Math.min(passed + .24, length)
      if (this.arena.blocksGround(origin.x + heading.x * next, origin.z + heading.z * next, radius)) return passed
    }
    return length
  }

  private pose(pitch: number, yaw = 0, bank = 0, lift = 0, footPivot = 1) {
    this.pitch = pitch
    this.poseYaw = yaw
    this.bank = bank
    this.footPivot = footPivot
    this.monster.root.rotation.y = this.bossYaw
    this.monster.poseRigid(pitch, yaw, bank, lift, footPivot)
  }

  private begin(id: GanmelAttack) {
    this.id = id
    if(this.aimTrial && id==='offset') {
      this.aimSide=this.nextAimSide
      this.nextAimSide*=-1
    } else this.aimSide=0
    this.history.unshift(id)
    if (this.history.length > 3) this.history.pop()
    this.origin.copy(this.m)
    this.runNumber = 0
    this.hit = this.impact = this.locked = false
    this.rolled = lowRoll
    const attack = attacks[id]
    this.callout = attack.name + ' · ' + (this.aimTrial && id==='slam' ? '円の外へ' : attack.hint)
    this.fx.sound(attack.wake, this.m, .87)
    if (id === 'berserk') this.fx.sound(ganmelVoices.berserk, this.m)
    this.setBoss('windup')

    if (id === 'sweep' || id === 'tremor') {
      this.warnings.circle(this.m, attack.radius, id === 'tremor' ? 0xffdd7e : 0xffa247)
    } else if (id === 'berserk') {
      this.usedBerserk = true
      this.fx.burst(this.monster.parts[0].center, 0xffad53, true, .7)
      this.fx.ring(this.m, .6, 2.2, .6, 0xff8840, .60)
    }
  }

  private lockAim(id: GanmelAttack) {
    this.locked = true
    if (id === 'sweep' || id === 'tremor') return
    forward(this.bossYaw, this.facing)
    const attack = attacks[id]
    if (id === 'jump') {
      const distance = Math.min(flatDistance(this.m, this.p), 8.4)
      const heading = forward(yawTo(this.m, this.p), this.point)
      const length = this.clearPath(this.m, heading, distance, .96)
      this.landing.copy(this.m).addScaledVector(heading, length)
      this.landing.y = this.arena.height(this.landing.x, this.landing.z)
      this.warnings.circle(this.landing, attack.radius, 0xff843c)
    } else if (id === 'slam') {
      const range = this.clearPath(this.m, this.facing, attack.radius, .50)
      this.warnings.line(this.m, this.facing, range, 1.32, false)
    } else {
      const d = flatDistance(this.m, this.p)
      const length = id === 'berserk' ? clamp(d + 1.35, 3.5, 8.6) : clamp(d + 1.20, 6.0, 9.5)
      this.rushDistance = this.clearPath(this.m, this.facing, length, rollClearance)
      this.warnings.line(this.m, this.facing, this.rushDistance + .80, attack.radius * 2, id === 'berserk')
    }
  }

  private lockPracticeBlow(id:AimAttack) {
    const { radius }=aimMoves[id]
    const original=[this.pitch,this.poseYaw,this.bank] as const
    // Sample the rendered model's actual final head position, then restore the tell.
    // The warning and the hit use this same frozen point, so walking never retargets it.
    const first=this.aimSide
    for(const side of first===0?[0]:[first,-first]) {
      this.pose(...hammerDrop(1,side))
      this.aimCenter.copy(this.monster.parts[0].center)
      this.aimCenter.y=this.arena.height(this.aimCenter.x,this.aimCenter.z)
      this.pose(...original)
      if(this.arena.blocksGround(this.aimCenter.x,this.aimCenter.z,.85))continue
      // Allow a walk-out on at least one tangent, with room to turn back to the head.
      const yaw=yawTo(this.p,this.aimCenter)
      const distance=flatDistance(this.p,this.aimCenter)
      const clear=distance>radius+.12 || [-1,1].some(turn=>{
        const direction=forward(yaw+turn*Math.PI*.64,this.point)
        return this.clearPath(this.p,direction,radius+.60,.48)>=radius+.60
      })
      if(!clear)continue
      this.aimSide=side
      this.locked=true
      this.warnings.circle(this.aimCenter,radius,0xff6e4a)
      return true
    }
    this.release()
    return false
  }

  private updatePracticeBlow(dt:number,id:AimAttack) {
    const move=aimMoves[id]
    if(this.bossState==='windup') {
      if(!this.locked) {
        // Turn toward the player only during the first part of the windup.
        this.bossYaw+=clamp(wrap(yawTo(this.m,this.p)-this.bossYaw),-8*dt,8*dt)
        if(this.bt>=move.lock && !this.lockPracticeBlow(id))return
      }
      this.pose(...hammerTell(this.bt/move.windup,this.aimSide))
      if(this.bt>=move.windup)this.setBoss('attack')
      return
    }
    if(this.bossState==='attack') {
      const t=clamp(this.bt/move.active,0,1)
      this.pose(...hammerDrop(t,this.aimSide))
      if(t<1)return
      this.impactFx(this.aimCenter,move.radius)
      if(flatDistance(this.p,this.aimCenter)<=move.radius && Math.abs(this.p.y-this.aimCenter.y)<1.25) {
        this.damage(id,this.aimCenter)
      }
      if(!this.outcome) {
        this.beginRecovery()
        this.callout='反撃のチャンス · 止まった頭部を狙おう'
        this.warnings.aimAtHead(this.monster.parts[0].center,0)
      }
      return
    }
    this.pose(...hammerCatch(this.bt,move.recovery,this.aimSide))
    if(this.bt>=move.recovery)this.release()
    else if(this.bt<move.recovery-.38)this.warnings.aimAtHead(this.monster.parts[0].center,this.bt)
    else this.warnings.hide()
  }

  private updateAttack(dt: number, id: GanmelAttack) {
    if(this.aimTrial && (id==='slam'||id==='offset')) {
      this.updatePracticeBlow(dt,id)
      return
    }
    if (this.bossState === 'windup') {
      this.windup(dt, id)
    } else if (this.bossState === 'attack') {
      if (this.rolling) this.updateRoll(dt, id)
      else this.active(dt, id)
    } else {
      this.recover(id)
    }
  }

  private windup(dt: number, id: GanmelAttack) {
    const attack = attacks[id]
    const repeated = id === 'berserk' && this.runNumber > 0
    const duration = repeated ? (this.aimTrial ? .96 : roll.turnTime) : id === 'berserk' ? attack.windup : attack.windup / (this.rage ? rage.tempo : 1)
    const t = clamp(this.bt / duration, 0, 1)
    const u = smooth(t)
    if (!this.locked) {
      const turn = wrap(yawTo(this.m, this.p) - this.bossYaw)
      const step = (repeated ? 12 : 8) * dt
      if (id !== 'sweep' && id !== 'tremor') this.bossYaw += clamp(turn, -step, step)
      if (t >= (repeated ? .52 : .49)) this.lockAim(id)
    }
    switch (id) {
      case 'slam': this.pose(-.74 * u); break
      case 'charge': this.pose(lowRoll * u, 0, -.12 * Math.sin(t * Math.PI), 0, 1 - u); break
      case 'sweep': this.pose(1.20 * u, -.82 * u); break
      case 'jump': this.pose(-.58 * u, 0, 0, .01 * u); break
      case 'tremor': this.pose(.09 * u, 0, .18 * u, .34 * u); break
      case 'berserk': {
        const angle = repeated ? this.rolled : lowRoll * smooth((t - .26) / .74)
        this.pose(angle, 0, .085 * Math.sin(t * 45) * (1 - t), 0, repeated ? 0 : 1 - u)
        break
      }
    }
    if (t >= 1) this.activate(id)
  }

  private activate(id: GanmelAttack) {
    const rolling = id === 'charge' || id === 'berserk'
    this.origin.copy(this.m)
    this.hit = this.impact = false
    this.traveled = 0
    this.nextTrail = 0
    this.setBoss('attack')
    if (id !== 'jump') this.warnings.hide()
    if (id === 'charge') this.fx.sound(ganmelVoices.charge, this.m)
    if (id === 'jump') this.fx.sound(ganmelVoices.jump, this.m)
    if (rolling) {
      if (!this.runNumber) this.rolled = lowRoll
      this.fx.sound('beast-rush', this.m)
    } else if (id === 'sweep') this.fx.sound('metal-swipe', this.m)
    this.previousCenter.copy(this.m)
    this.previousHead.copy(this.monster.parts[0].center)
    this.previousGrip.copy(this.monster.parts[5].center)
  }

  private active(dt: number, id: GanmelAttack) {
    const attack = attacks[id]
    const duration = attack.active / (id !== 'jump' && this.rage ? rage.tempo : 1)
    const t = clamp(this.bt / duration, 0, 1)
    switch (id) {
      case 'slam':
        this.pose(mix(-.74, 1.50, t * t))
        if (t >= .76) this.checkHead(attack.radius, .71, id)
        if (t >= .95 && !this.impact) {
          this.point.copy(this.monster.parts[0].center)
          this.point.y = this.arena.height(this.point.x, this.point.z)
          this.impactFx(this.point, 1.45)
        }
        break
      case 'sweep':
        this.pose(1.20, -.82 + fullTurn * t)
        this.checkHead(attack.radius, .62, id)
        break
      case 'jump': {
        const travel = smooth(t)
        this.keepOnGround(mix(this.origin.x, this.landing.x, travel), mix(this.origin.z, this.landing.z, travel))
        this.pose(mix(-.58, .58, t), 0, 0, Math.sin(t * Math.PI) * 2.38)
        if (t >= 1) {
          this.impactFx(this.landing, attack.radius)
          this.fx.sound(ganmelVoices.land, this.landing)
          if (flatDistance(this.p, this.landing) <= attack.radius) this.damage(id, this.landing)
        }
        break
      }
      case 'tremor': {
        const progress = clamp(this.bt / .13, 0, 1)
        this.pose(.09 * (1 - progress), 0, .18 * (1 - progress), .34 * (1 - progress * progress))
        if (progress === 1 && !this.impact) {
          this.impact = true
          this.fx.sound('shockwave', this.m, .73)
          this.fx.ring(this.m, .4, attack.radius, .23, 0xffdc81)
        }
        if (this.impact && !this.hit && flatDistance(this.p, this.m) <= mix(.4, attack.radius, clamp((this.bt - .13) / (duration - .13), 0, 1))) {
          this.hit = true
          if (this.staggerPlayer(.60)) this.fx.sound('hit-armor', this.p, .65)
        }
        break
      }
    }
    this.previousHead.copy(this.monster.parts[0].center)
    if (t >= 1 && !this.outcome) this.beginRecovery()
  }

  private checkHead(range: number, radius: number, id: GanmelAttack) {
    if (this.hit || flatDistance(this.p, this.m) > range) return
    this.point.copy(this.p)
    this.point.y += .75
    const head = this.monster.parts[0].center
    if (pointSegmentSquared(this.point, this.previousHead, head) < radius * radius) this.damage(id, this.m)
  }

  private updateRoll(dt: number, id: GanmelAttack) {
    const berserk = id === 'berserk'
    const distance = Math.min(this.rushDistance - this.traveled, dt * this.monster.data.speed
      * (berserk ? roll.berserkSpeed : roll.speed) * (this.rage ? rage.speed : 1))
    const allowed = this.clearPath(this.m, this.facing, distance, rollClearance)
    this.keepOnGround(this.m.x + this.facing.x * allowed, this.m.z + this.facing.z * allowed)
    this.traveled += allowed
    this.rolled = wrap(this.rolled + allowed / roll.radius)
    const shake = this.elapsed < this.reactionUntil ? .13 * Math.sin(this.bt * 75) : 0
    this.pose(this.rolled + shake, 0, shake * .95, 0, 0)

    const head = this.monster.parts[0].center
    const handle = this.monster.parts[5].center
    this.point.copy(this.p)
    this.point.y = this.m.y
    this.previousCenter.y = this.m.y
    const bodyContact = pointSegmentSquared(this.point, this.previousCenter, this.m) < .93 ** 2
    this.point.y = this.p.y + .78
    if (!this.hit && (bodyContact || pointSegmentSquared(this.point, this.previousHead, head) < .85 ** 2
        || pointSegmentSquared(this.point, this.previousGrip, handle) < .55 ** 2)) {
      this.damage(id, this.m)
    }
    this.previousHead.copy(head)
    this.previousGrip.copy(handle)
    this.previousCenter.copy(this.m)
    if (this.bt >= this.nextTrail) {
      this.nextTrail = this.bt + .15
      this.fx.burst(this.m, 0xbda78b, false, .46)
      this.fx.burst(head, 0xffba53, false, .33)
      this.fx.ring(this.m, .48, 1.16, .29, 0xffcb9b, .30)
    }

    if (!this.outcome && (allowed < distance || this.traveled + .001 >= this.rushDistance)) {
      if (allowed < distance || this.rushDistance < 2) this.impactFx(this.m, 1.20)
      this.runNumber++
      if (!berserk) this.beginRecovery()
      else if (this.runNumber >= roll.count) this.fall(roll.fatigue, false)
      else {
        this.locked = false
        this.setBoss('windup')
        this.callout = attacks.berserk.name + ' · ' + (this.runNumber + 1) + ' / ' + roll.count
        this.fx.sound('beam-charge', this.m, .73)
      }
    }
  }

  private damage(id: GanmelAttack, source: Vector3) {
    if (this.hit) return
    this.hit = true
    const nominal=id==='slam'||id==='offset'?aimMoves[id].damage:aimBaseDamage[id]
    this.damagePlayer({ damage: this.aimTrial ? nominal : Math.round(attacks[id].damage * baseDamage),
      knockdown: false, soloImpact: this.aimTrial ? 'fixed' : undefined },
      source, this.aimTrial ? 1 : this.rage ? rage.damage : 1, 1, undefined, attacks[id].name)
  }

  private impactFx(source: Vector3, radius: number) {
    this.impact = true
    this.fx.sound('earth-slam', source)
    this.fx.burst(source, 0xc7af91, true, .62)
    this.fx.ring(source, .35, radius, .32, 0xffb378)
    this.fx.shake = Math.max(this.fx.shake, .096)
  }

  private beginRecovery() {
    this.warnings.hide()
    this.rememberFallPose()
    this.setBoss('recovery')
    this.callout = '攻撃後の隙'
  }

  private recover(id: GanmelAttack) {
    const duration = attacks[id].recovery * (this.rage ? rage.recovery : 1)
    const straighten = smooth((this.bt / duration - .18) / .82)
    this.pose(this.fallFrom + wrap(-this.fallFrom) * straighten, wrap(this.fallYaw) * (1 - straighten),
      this.fallBank * (1 - straighten), 0, mix(this.fallPivot, 1, straighten))
    if (this.bt >= duration) this.release()
  }

  private rememberFallPose() {
    this.fallFrom = this.pitch
    this.fallYaw = wrap(this.poseYaw)
    this.fallBank = this.bank
    this.fallPivot = this.footPivot
  }

  private fall(duration: number, interrupted: boolean) {
    this.rememberFallPose()
    this.fallDirection = Math.sin(this.pitch) < 0 ? -1 : 1
    this.fallFor = duration
    this.tipDamage = 0
    this.endAttack()
    this.setBoss('fall')
    this.callout = interrupted ? '回転転倒 · 頭部ダメージ1.3倍' : '暴走の反動 · 頭部ダメージ1.3倍'
    this.fx.sound('shield-break', this.m)
    if (interrupted) this.fx.sound(ganmelVoices.stagger, this.m)
    this.fx.burst(this.monster.parts[0].center, 0xffcf73, true, .67)
    this.fx.ring(this.m, .4, 2.1, .44, 0xffb65d, .68)
  }

  private updateFall() {
    const side = this.fallDirection * fallAngle
    if (this.bossState === 'fall') {
      const settle = smooth(this.bt / .23)
      this.pose(this.fallFrom + wrap(side - this.fallFrom) * settle, this.fallYaw * (1 - settle),
        this.fallBank * (1 - settle), 0, this.fallPivot * (1 - settle))
      if (this.bt >= this.fallFor) {
        this.setBoss('stagger')
        this.callout = '起き上がり'
      }
    } else {
      const t = smooth(this.bt / riseTime)
      this.pose(side * (1 - t), 0, 0, 0, t)
      if (this.bt >= riseTime) {
        this.protectedUntil = this.elapsed + topple.protection
        this.release()
      }
    }
  }

  private endAttack() {
    if (this.id) this.readyAt[this.id] = this.elapsed + attacks[this.id].cooldown
    this.id = undefined
    this.warnings.hide()
  }

  private release() {
    this.endAttack()
    this.setBoss('idle')
    this.wait = this.elapsed + .24
    this.callout = ''
  }
}
