import { Vector3 } from 'three'
import { Battle } from '../battle'
import { clamp, flatDistance, forward, pointSegmentSquared, smooth, wrap, yawTo } from '../math'
import type { HippoPose } from './model'
import { chooseAttack } from './ai'
import { attackIds, attacks, mudRules, rage, ultimate, type MudAttack } from './config'
import { SeekingMud } from './mud'
import { mudColor, MudVisuals, splashColor } from './visuals'

type Phase = 'intro' | 'ready' | 'windup' | 'active' | 'recovery' | 'rage' | 'focus' | 'release' | 'wave' | 'fatigue' | 'down'
const twoPi = Math.PI * 2
const pressReach = 2.2
const pressRadius = 3.5
const biteReach = 3.05
const biteRadius = 1.6

export class KabamagiaBattle extends Battle {
  readonly visuals = new MudVisuals()
  private readonly mud = new SeekingMud(mudRules.capacity)
  private readonly heading = new Vector3()
  private readonly side = new Vector3()
  private readonly origin = new Vector3()
  private readonly previous = new Vector3()
  private readonly previousPlayer = new Vector3()
  private readonly velocity = new Vector3()
  private readonly point = new Vector3()
  private readonly predicted = new Vector3()
  private readonly mudPoint = new Vector3()
  private readonly mouth = new Vector3()
  private readonly targets = [new Vector3(), new Vector3(), new Vector3()]
  private readonly history: MudAttack[] = []
  private readonly cooldownsAt = { charge: 0, bite: 0, press: 0, spit: 0, roll: 0, scatter: 0 }
  private phase: Phase = 'intro'
  private attackType?: MudAttack
  private meter = 0
  private muddyUntil = 0
  private nextAction = 0
  private nextSpecial = 0
  private nextParticles = 0
  private nextSuction = 0
  private flankTime = 0
  private hit = false
  private travel = 0
  private trail = 0
  private waveRadius = 0
  private stepCycle = 0
  private reactionUntil = 0
  private rollSign = 1
  private queued = false
  private cleared = false
  private readonly heightAt = (x: number, z: number) => this.arena.height(x, z)
  private readonly onMudContact = () => this.dirty()
  private readonly onAbsorb = (x: number, z: number) => {
    const before = this.meter
    this.meter = Math.min(100, before + (this.rage ? 12 : 10))
    if (this.meter === 100) this.queued = true
    if (this.elapsed >= this.nextSuction) {
      this.nextSuction = this.elapsed + .12
      this.point.set(x, this.heightAt(x,z), z)
      this.fx.sound('mud-suction', this.point, .75)
      this.fx.burst(this.point, mudColor, false, .44)
    }
    if (this.meter >= 80 && before < 80) this.fx.sound('mud-warning', this.m, .84)
  }

  constructor(monster:Battle['monster'],hunter:Battle['hunter'],arena:Battle['field'],
    fx:ConstructorParameters<typeof Battle>[3],weapon:ConstructorParameters<typeof Battle>[4],private readonly tactical=false) {
    super(monster,hunter,arena,fx,weapon)
    this.visuals.root.add(this.mud.mesh)
    this.monster.groundHeight = this.arena.height
    this.reset()
  }

  get reservesAttackWindow() { return !this.outcome && this.visuals.shots.some(shot=>shot.active) }
  override get bossResource() { return this.meter }
  override get mudSeconds() { return Math.max(0, this.muddyUntil - this.elapsed) }
  override get rageLabel() { return '怒り · 泥の吸収強化' }
  protected override get walkingScale() { return this.mudSeconds > 0 ? mudRules.walk : 1 }

  override reset() {
    super.reset()
    if (!this.visuals) return
    this.clearHazards()
    this.phase = 'intro'
    this.attackType = undefined
    this.meter = 0
    this.nextAction = this.nextSpecial = this.nextParticles = this.nextSuction = 0
    this.stepCycle = this.reactionUntil = this.flankTime = 0
    this.queued = this.cleared = false
    this.history.length = 0
    for (const id of attackIds) this.cooldownsAt[id] = 0
    this.previousPlayer.copy(this.p)
    this.velocity.set(0, 0, 0)
    this.pose({})
    this.monster.glowKabamagia(0, false)
  }

  override update(...args: Parameters<Battle['update']>) {
    super.update(...args)
    this.afterOpponentStep()
  }

  protected override afterOpponentStep() {
    if (this.outcome && !this.cleared) {
      this.cleared = true
      this.clearHazards()
      this.meter = 0
      this.monster.glowKabamagia(0, false)
    }
  }

  private clearHazards() {
    this.visuals.reset()
    this.mud.reset()
    this.muddyUntil = this.waveRadius = 0
  }

  protected override canInterruptBoss() { return false }
  protected override magicBossDamage(damage: number) { return Math.max(1, Math.round(damage * .61)) }
  protected override magicPartBonus(part: Battle['monster']['parts'][number]) { return part.config.multiplier }

  protected override onBossHit(_magic: boolean, dealt: number) {
    if (!this.bossHp) return
    this.meter = Math.max(0, this.meter - dealt * mudRules.lossPerDamage)
    if (this.phase === 'focus' && this.meter < ultimate.interrupt) {
      this.queued = false
      this.nextSpecial = this.elapsed + ultimate.down + ultimate.retry
      this.state('down', 'fall', '必殺技阻止 · ダウン')
      this.visuals.clearWarnings()
      this.fx.sound('mud-collapse', this.m, .82)
      this.fx.burst(this.m, 0xd5a06b, true, .90)
      this.fx.ring(this.m, .7, 3.8, .45, 0xc2854e)
    } else if (this.phase === 'ready') this.reactionUntil = this.elapsed + .14
  }

  protected override animateBossDefeat() {
    const t = smooth(this.outcomeTime / .85)
    this.pose({ pitch: .08 * t, bank: -1.51 * t, jaw: -.20 * t, crouch: -.28 * t })
  }

  protected override updateBoss(dt: number) {
    this.delta.copy(this.p).sub(this.previousPlayer).multiplyScalar(1 / dt)
    this.delta.y = 0
    this.velocity.lerp(this.delta, Math.min(1, dt * 8))
    this.previousPlayer.copy(this.p)
    this.mud.step(dt, this.elapsed, this.m, this.p, this.rage ? 2 : 1.5, this.heightAt, this.onMudContact, this.onAbsorb)
    this.updateShots(dt)
    if (this.outcome) return

    switch (this.phase) {
      case 'intro': this.intro(); break
      case 'ready': this.decide(dt); break
      case 'windup': this.windup(dt,this.attackType!); break
      case 'active': this.active(dt, this.attackType!); break
      case 'recovery': this.recover(this.attackType!); break
      case 'rage': this.enrage(); break
      case 'focus': this.focus(); break
      case 'release': this.releaseWave(); break
      case 'wave': this.updateWave(dt); break
      case 'fatigue': this.rest(); break
      case 'down': this.down(); break
    }

    this.visuals.coat(this.p, this.playerYaw, this.mudSeconds > 0, this.m, this.bossYaw, this.meter)
    const glow = this.phase === 'focus' || this.phase === 'release' || this.queued && this.meter === 100
      ? .69 + Math.sin(this.elapsed * 17) * .25 : this.meter >= 80 ? .26 + Math.sin(this.elapsed * 9) * .10 : 0
    this.monster.glowKabamagia(glow, this.rage)
    if ((this.rage || this.meter >= 60) && this.elapsed >= this.nextParticles) {
      this.nextParticles = this.elapsed + (this.meter >= 80 ? .28 : .48)
      this.point.copy(this.m)
      this.point.y += 1.20
      this.fx.burst(this.point, mudColor, false, .24)
    }
  }

  private state(phase: Phase, boss: Battle['bossState'], label = '') {
    this.phase = phase
    this.setBoss(boss)
    this.callout = label
  }

  private ready() {
    this.attackType = undefined
    this.visuals.clearWarnings()
    this.nextAction = this.elapsed + .18
    this.state('ready', 'idle')
  }

  private pose(p: HippoPose) {
    this.monster.root.rotation.y = this.bossYaw
    this.monster.poseKabamagia(p)
  }

  private intro() {
    if (this.bt <= .025) this.fx.sound('mud-roar', this.m)
    const arc = Math.sin(Math.PI * clamp(this.bt / 1.24, 0, 1))
    this.pose({ pitch: -.12 * arc, head: -.21 * arc, jaw: -.42 * arc, crouch: .04 * arc })
    if (this.bt >= 1.24) this.ready()
    else this.callout = 'カバマジア · 咆哮'
  }

  private decide(dt: number) {
    if (this.mayStartAttack && !this.rage && this.bossHp <= this.monster.data.hp * rage.hp) {
      this.rage = true
      this.state('rage', 'rage', '怒り · 泥の吸収が加速')
      this.fx.sound('mud-roar', this.m, 1.08)
      return
    }
    if (this.mayStartAttack && this.queued && this.elapsed >= this.nextSpecial) {
      this.beginSpecial()
      return
    }
    const yaw = yawTo(this.m, this.p)
    const angle = wrap(yaw - this.bossYaw)
    const front = Math.abs(angle)
    const distance = flatDistance(this.m, this.p)
    this.flankTime = distance < 4.5 && front > .78 && front < 1.98
      ? this.flankTime + dt : Math.max(0, this.flankTime - dt * 2.8)
    const edge = this.arena.edgeDistance(this.m.x, this.m.z)
    if (this.mayStartAttack && this.elapsed >= this.nextAction && this.elapsed >= this.reactionUntil) {
      this.nextAction = this.elapsed + .13
      const direction = forward(yaw, this.heading)
      const side = forward(this.bossYaw + Math.sign(angle || 1) * Math.PI / 2, this.side)
      const next = chooseAttack({
        distance, angle: front, flankTime: this.flankTime, retreat: clamp(this.velocity.dot(direction), -6, 6),
        mud: this.mud.count, meter: this.meter, chargeSpace: front < .75 && distance > 4 ? this.clearPath(direction, 12) : 0,
        rollSpace: front > .75 && distance < 4.5 ? this.clearPath(side, 4) : 0,
        tactics:this.tactical?{
          lateral:this.velocity.dot(side), committed:this.guarding||this.playerState==='charge'||this.playerState==='drink',
          edge:this.arena.edgeDistance(this.p.x,this.p.z),
        }:undefined,
      }, this.history, id => this.elapsed >= this.cooldownsAt[id])
      if (next) { this.begin(next, yaw, angle); return }
    }

    const holdFlank = this.flankTime > 0 && this.elapsed >= this.cooldownsAt.roll && edge > 4
    const turning = holdFlank ? .40 : this.monster.data.ai.turnSpeed
    this.bossYaw += clamp(angle, -turning * dt, turning * dt)
    const moving = (distance > 3.65 && front < 1.05 && !holdFlank || edge < 3.6) && this.elapsed >= this.reactionUntil
    let moved = false
    if (moving) {
      const stepYaw = edge < 3.6 ? Math.atan2(-this.m.x, -this.m.z) : this.bossYaw +
        (this.tactical && !this.mayStartAttack && distance<8 ? .82 : 0)
      const step = this.monster.data.speed * (this.rage ? rage.movement : 1) * dt
      moved = this.tryStep(forward(stepYaw, this.heading), step) ||
        this.tryStep(forward(stepYaw + .78, this.heading), step) ||
        this.tryStep(forward(stepYaw - .78, this.heading), step)
    }
    this.bossState = moved ? 'approach' : front > .28 ? 'turn' : 'idle'
    const walking = moved || front > .48
    const old = Math.floor(this.stepCycle / Math.PI)
    if (walking) this.stepCycle += dt * (moved ? 10 : 6)
    if (Math.floor(this.stepCycle / Math.PI) !== old) this.fx.sound('mud-step', this.m, .68)
    const reaction = Math.max(0, this.reactionUntil - this.elapsed)
    this.pose({ pitch: -.72 * reaction, crouch: Math.sin(this.elapsed * 3.4) * .031, gait: this.stepCycle,
      stride: moved ? .30 : walking ? .095 : 0, turn: clamp(angle, -1, 1) })
  }

  private clearPath(direction: Vector3, limit: number) {
    for (let distance = .3; distance < limit; distance += .3) {
      if (this.arena.blocksGround(this.m.x + direction.x * distance, this.m.z + direction.z * distance, 2.35)) return distance - .3
    }
    return this.arena.blocksGround(this.m.x + direction.x * limit, this.m.z + direction.z * limit, 2.35)
      ? Math.max(0, limit - .3) : limit
  }

  private tryStep(direction: Vector3, distance: number, enforceGap = true) {
    const x = this.m.x + direction.x * distance, z = this.m.z + direction.z * distance
    if (this.arena.blocksGround(x, z, 2.30)) return false
    if (enforceGap && Math.hypot(this.p.x - x, this.p.z - z) < 2.18) return false
    this.m.set(x, this.heightAt(x, z), z)
    return true
  }

  private begin(id: MudAttack, yaw: number, angle: number) {
    this.attackType = id
    this.history.unshift(id)
    if (this.history.length > 3) this.history.pop()
    this.cooldownsAt[id] = this.elapsed + attacks[id].cooldown
    this.hit = false
    this.travel = this.trail = 0
    if (id !== 'roll' && id !== 'scatter') this.bossYaw = yaw
    this.rollSign = Math.sign(angle || 1)
    forward(this.bossYaw, this.heading)
    forward(this.bossYaw + this.rollSign * Math.PI / 2, this.side)
    this.state('windup', 'windup', attacks[id].name + ' · ' + attacks[id].hint)
    this.fx.sound(id === 'spit' ? 'mud-spit' : id === 'scatter' ? 'mud-warning' : 'mud-growl', this.m, .75)
    this.lockAttack(id)
  }

  private lockAttack(id: MudAttack) {
    this.origin.copy(this.m)
    if (id === 'charge' || id === 'roll') {
      const direction = id === 'charge' ? this.heading : this.side
      this.travel = this.clearPath(direction, id === 'charge' ? clamp(flatDistance(this.m,this.p) + 1.5, 6.5, 12) : 4.15)
      this.visuals.path(this.m.x, this.m.y, this.m.z, Math.atan2(direction.x, direction.z), this.travel, id === 'charge' ? 2.9 : 3.8)
    } else if (id === 'press' || id === 'bite') {
      this.point.copy(this.m).addScaledVector(this.heading, id === 'press' ? pressReach : biteReach)
      this.visuals.circle(0, this.point.x, this.heightAt(this.point.x, this.point.z), this.point.z, id === 'press' ? pressRadius : biteRadius)
    } else if (id === 'spit') {
      this.predicted.copy(this.p)
      if(this.tactical) {
        this.predicted.x+=clamp(this.velocity.x*.45,-2.7,2.7)
        this.predicted.z+=clamp(this.velocity.z*.45,-2.7,2.7)
        this.arena.resolve(this.predicted,1.3)
      }
      const distance = clamp(flatDistance(this.m,this.predicted) + .30, 6.3, 16)
      const heading=yawTo(this.m,this.predicted)
      this.targets.forEach((target, i) => {
        const angle = heading + (i-1) * (this.tactical?.37:.51)
        target.set(this.m.x + Math.sin(angle)*distance, 0, this.m.z + Math.cos(angle)*distance)
        this.arena.resolve(target, 1.25)
        this.visuals.circle(i, target.x, target.y, target.z, 1.18)
      })
    } else this.scatter(false)
  }

  private windup(dt:number,id: MudAttack) {
    const duration = attacks[id].windup / (this.rage ? rage.tempo : 1)
    if(this.tactical && id==='charge' && duration-this.bt>.37) {
      this.predicted.copy(this.p)
      this.predicted.x+=clamp(this.velocity.x*.18,-1.4,1.4)
      this.predicted.z+=clamp(this.velocity.z*.18,-1.4,1.4)
      const turn=wrap(yawTo(this.m,this.predicted)-this.bossYaw)
      this.bossYaw+=clamp(turn,-dt*3.7,dt*3.7)
      forward(this.bossYaw,this.heading)
      forward(this.bossYaw+this.rollSign*Math.PI/2,this.side)
      this.lockAttack(id)
    }
    const t = smooth(this.bt / duration)
    switch (id) {
      case 'charge': this.pose({ pitch: .19*t, crouch: -.15*t, head: .20*t, paw: -.13*t }); break
      case 'bite': this.pose({ head: -.18*t, jaw: -.38*t, pitch: -.06*t }); break
      case 'press': this.pose({ pitch: -.49*t, paw: .84*t, head: -.11*t, jaw: -.14*t }); break
      case 'spit': this.pose({ head: -.26*t, jaw: -.24*t, pitch: -.08*t }); break
      case 'roll': this.pose({ bank: -this.rollSign*.26*t, crouch: -.17*t, paw: .16*t }); break
      case 'scatter': this.pose({ bank: Math.sin(t*39)*.1*t, pitch: -.12*t, head: Math.sin(t*42)*.09*t, jaw: -.15*t }); break
    }
    if (this.bt + 1e-8 < duration) return
    if (id !== 'spit') this.visuals.clearWarnings()
    this.state('active', 'attack', attacks[id].name)
    if (id === 'charge' || id === 'roll') this.fx.sound(id === 'charge' ? 'beast-rush' : 'beast-spin', this.m)
  }

  private active(dt: number, id: MudAttack) {
    const time = attacks[id].active / (this.rage ? rage.tempo : 1)
    const t = clamp(this.bt / time, 0, 1)
    if (id === 'charge' || id === 'roll') this.moveAttack(dt, id, t)
    else if (id === 'bite') {
      this.pose({ head: .145 * t, jaw: -.38 * (1 - t), pitch: .12 * t })
      if (t >= .52 && !this.hit) {
        this.fx.sound('beast-swipe', this.m)
        this.checkFront(biteReach, biteRadius, id)
        this.hit = true
      }
    } else if (id === 'press') {
      this.pose({ pitch: -.49 + .69 * smooth(t), paw: .84 * (1 - smooth(t)), jaw: -.1 * (1-t) })
      if (t >= .73 && !this.hit) {
        this.checkFront(pressReach, pressRadius, id)
        this.impact(this.point, pressRadius, .11)
        for (let i=0; i<3; i++) {
          const angle = this.bossYaw + i*twoPi/3
          this.mudAt(this.m.x + Math.sin(angle)*4, this.m.z + Math.cos(angle)*4, 1.06)
        }
        this.hit = true
      }
    } else if (id === 'spit') {
      this.pose({ head: -.25 + .39 * smooth(t), jaw: -.24 - .20 * Math.sin(t*Math.PI) })
      if (t >= .40 && !this.hit) { this.fire(); this.hit = true }
    } else {
      this.pose({ bank: Math.sin(t*28)*.17*(1-t), head: .11, jaw: -.24*(1-t) })
      if (t >= .43 && !this.hit) {
        this.scatter(true)
        this.fx.sound('mud-splash', this.m)
        this.fx.burst(this.m, splashColor, true, .75)
        this.hit = true
      }
    }
    if (t >= 1) this.state('recovery', 'recovery', '攻撃後の隙')
  }

  private moveAttack(dt: number, id: 'charge' | 'roll', t: number) {
    const isCharge = id === 'charge'
    const direction = isCharge ? this.heading : this.side
    const distance = this.travel * smooth(t)
    const step = Math.max(0, distance - flatDistance(this.origin, this.m))
    this.previous.copy(this.m)
    this.tryStep(direction, step, false)
    this.stepCycle += dt * 25
    this.pose(isCharge
      ? { pitch: .15 + Math.sin(t*Math.PI)*.12, head: .16, gait: this.stepCycle, stride: .60 }
      : { bank: -this.rollSign*(.26 + 1.22*smooth(t)), paw: .30, crouch: -.19 })
    if (!this.hit && t >= .12) {
      const a = this.previous.addScaledVector(this.heading, isCharge ? 1.55 : .18)
      const b = this.point.copy(this.m).addScaledVector(this.heading, isCharge ? 1.55 : .18)
      const radius = isCharge ? 1.42 : 1.86
      if (pointSegmentSquared(this.p, a, b) <= radius * radius && flatDistance(this.p,b) < 3.1) {
        this.hit = true
        this.hurt(id, b)
      }
    }
    if (this.trail < 2 && t >= (this.trail === 0 ? .24 : .74)) {
      const shift = this.trail++ === 0 ? 1.10 : -1.10
      const across = isCharge ? this.side : this.heading
      this.point.copy(this.m).addScaledVector(direction, -1.05).addScaledVector(across, shift)
      this.mudAt(this.point.x, this.point.z, isCharge ? .83 : 1.14)
      this.fx.burst(this.point, 0x99734f, false, .72)
      this.fx.sound('mud-step', this.m)
      if (t > .7) this.fx.shake = Math.max(this.fx.shake, .07)
    }
  }

  private recover(id: MudAttack) {
    const t = 1-smooth(this.bt / attacks[id].recovery)
    switch (id) {
      case 'charge': this.pose({ pitch: .15*t, head: .16*t, crouch: -.12*Math.sin(t*Math.PI) }); break
      case 'bite': this.pose({ head: .145*t, pitch: .12*t }); break
      case 'press': this.pose({ pitch: .20*t, crouch: -.12*t }); break
      case 'spit': this.pose({ head: .14*t, jaw: -.24*t }); break
      case 'roll': this.pose({ bank: -this.rollSign*1.48*t, paw: .3*t, crouch: -.19*t }); break
      case 'scatter': this.pose({ head: .11*t }); break
    }
    if (!t && (id !== 'spit' || !this.visuals.shots.some(shot => shot.active))) this.ready()
  }

  private checkFront(reach: number, radius: number, id: MudAttack) {
    this.point.copy(this.m).addScaledVector(this.heading, reach)
    this.point.y = this.heightAt(this.point.x, this.point.z)
    const forwardAmount = (this.p.x - this.m.x) * this.heading.x + (this.p.z - this.m.z) * this.heading.z
    if (forwardAmount > .62 && flatDistance(this.point, this.p) <= radius) this.hurt(id, this.m)
  }

  private hurt(id: MudAttack, source: Vector3) {
    if (this.outcome) return false
    return this.damagePlayer({ damage: Math.round(this.weapon.hp * attacks[id].damage), knockdown: false },
      source, this.monster.data.power*(this.rage ? rage.damage : 1), this.mudSeconds ? mudRules.damage : 1, undefined, attacks[id].name)
  }

  private mudAt(x: number, z: number, radius: number) {
    if(this.tactical) {
      this.mudPoint.set(x,0,z)
      this.arena.resolve(this.mudPoint,radius+.14)
      this.mud.spawn(this.mudPoint.x,this.mudPoint.z,radius)
      return
    }
    const edge = this.arena.radius - radius - .14
    this.mud.spawn(clamp(x, -edge, edge), clamp(z, -edge, edge), radius)
  }

  private scatter(spawn: boolean) {
    const count = this.rage ? 8 : attacks.scatter.mud
    const range = this.arena.radius - 1.4
    for (let i=0; i<count; i++) {
      const angle = this.bossYaw + (i + .5) * twoPi / count
      const distance = 4.9 + (i % 2) * 1.14
      const x = clamp(this.m.x + Math.sin(angle)*distance, -range, range)
      const z = clamp(this.m.z + Math.cos(angle)*distance, -range, range)
      const radius = .86 + i % 3 * .11
      if (spawn) this.mudAt(x,z,radius)
      else if(this.tactical) {
        this.mudPoint.set(x,0,z)
        this.arena.resolve(this.mudPoint,radius+.14)
        this.visuals.circle(i,this.mudPoint.x,this.mudPoint.y,this.mudPoint.z,radius)
      } else this.visuals.circle(i,x,this.heightAt(x,z),z,radius)
    }
  }

  private fire() {
    this.monster.emitter('KabamagiaMouth', this.mouth)
    this.visuals.shots.forEach((shot, i) => {
      shot.start.copy(this.mouth)
      shot.end.copy(this.targets[i])
      shot.age = 0
      shot.flight = clamp(flatDistance(shot.start, shot.end) / 14, .5, 1.08)
      shot.active = shot.mesh.visible = true
      shot.mesh.position.copy(shot.start)
      shot.mesh.scale.setScalar(.37)
    })
    this.fx.sound('mud-spit', this.m)
  }

  private updateShots(dt: number) {
    for (let i=0; i<this.visuals.shots.length; i++) {
      const shot = this.visuals.shots[i]
      if (!shot.active) continue
      shot.age += dt
      const t = clamp(shot.age / shot.flight, 0, 1)
      shot.mesh.position.lerpVectors(shot.start, shot.end, t).y += 2.1 * 4 * t * (1 - t)
      shot.mesh.rotation.set(t*9, t*11, t*5)
      if (t < 1) continue
      shot.active = shot.mesh.visible = false
      this.visuals.hideCircle(i)
      this.mudAt(shot.end.x, shot.end.z, 1.04)
      if (flatDistance(shot.end, this.p) <= 1.18) this.hurt('spit', shot.end)
      this.impact(shot.end, 1.18, .029)
    }
  }

  private impact(source: Vector3, radius: number, shake: number) {
    this.fx.sound('mud-splash', source)
    this.fx.burst(source, splashColor, true, .66)
    this.fx.ring(source, .28, radius, .26, 0xc98c56, .69)
    this.fx.shake = Math.max(shake, this.fx.shake)
  }

  private dirty() {
    this.muddyUntil = this.elapsed + mudRules.duration
  }

  private enrage() {
    const arc = Math.sin(Math.PI * clamp(this.bt / .88, 0, 1))
    this.pose({ head: -.27*arc, jaw: -.45*arc, bank: Math.sin(this.bt*37)*.10*arc })
    if (this.bt >= .88) this.ready()
  }

  private beginSpecial() {
    this.queued = false
    // Hits during the current attack still count before focus begins.
    if (this.meter < ultimate.interrupt) {
      this.nextSpecial = this.elapsed + .8
      return
    }
    this.state('focus', 'windup', '泥魔大崩壊 · 攻撃して泥力を80%未満に')
    this.visuals.circle(0, this.m.x, this.m.y, this.m.z, ultimate.radius)
    this.fx.sound('mud-warning', this.m, 1.2)
  }

  private focus() {
    const t = clamp(this.bt / ultimate.focus, 0, 1)
    this.pose({ head: .18*t, jaw: -.06*t, crouch: -.23*t, bank: Math.sin(this.bt*41)*.045*t })
    if (t >= 1) {
      this.state('release', 'windup', '泥魔大崩壊 · 波に合わせて回避・ガード')
      this.fx.sound('mud-roar', this.m, 1.17)
    }
  }

  private releaseWave() {
    const t = clamp(this.bt / ultimate.release, 0, 1)
    const raise = Math.sin(t * Math.PI)
    this.pose({ pitch: -.61*raise + .26*smooth((t-.68)/.32), paw: 1.03*raise, jaw: -.48*raise, head: -.20*raise })
    if (t < 1) return
    this.visuals.clearWarnings()
    this.waveRadius = 0
    this.hit = false
    this.meter = 0
    this.queued = false
    this.state('wave', 'attack', '泥魔大崩壊')
    this.fx.sound('mud-collapse', this.m, 1.25)
    this.fx.ring(this.m, .40, ultimate.radius, ultimate.radius/ultimate.speed, 0x9b6137, .78)
    this.fx.burst(this.m, 0xa76c42, true, 1)
    this.fx.shake = Math.max(this.fx.shake, .29)
  }

  private updateWave(dt: number) {
    const previous = this.waveRadius
    this.waveRadius = Math.min(ultimate.radius, previous + ultimate.speed*dt)
    const distance = flatDistance(this.m, this.p)
    if (!this.hit && previous <= distance + .36 && this.waveRadius >= distance - .36 && distance <= ultimate.radius + .05) {
      this.hit = true
      const multiplier = this.monster.data.power*(this.rage ? rage.damage : 1)
      if (this.damagePlayer({ damage: Math.round(this.weapon.hp * ultimate.damage), knockdown: true, foresight:false },
        this.m, multiplier, this.mudSeconds ? mudRules.damage : 1, undefined, '泥魔大崩壊')) this.dirty()
    }
    this.visuals.wave(this.m, this.waveRadius, this.arena)
    if (this.waveRadius >= ultimate.radius) {
      this.visuals.wave(this.m, 0, this.arena)
      this.nextSpecial = this.elapsed + ultimate.fatigue + 2.0
      this.state('fatigue', 'recovery', '疲労 · 反撃の好機')
    }
  }

  private rest() {
    const t = Math.min(1, this.bt / ultimate.fatigue)
    this.pose({ pitch: .10*(1-t), crouch: -.17*(1-smooth((t-.77)/.23)), jaw: -.08*(1+Math.sin(this.bt*7))*(1-t) })
    if (t >= 1) this.ready()
  }

  private down() {
    const fall = smooth(this.bt / .39)
    const rise = 1 - smooth((this.bt - (ultimate.down-.56)) / .56)
    this.pose({ bank: 1.48*fall*rise, head: -.12*rise, jaw: -.22*rise, crouch: -.28*fall*rise })
    if (this.bt >= ultimate.down) this.ready()
  }
}
