import { Triangle, Vector3 } from 'three'
import { Battle } from '../battle'
import { clamp, flatDistance, forward, mix, pointSegmentSquared, smooth, wrap, yawTo } from '../math'
import { attentionGain, attentionPerSecond, duration, flight, flightHeights, label, moves, rageOdds, tailBones, tailTurnOffsets, ultimate, type ImpactClass, type WyvernMove } from './config'
import { tailSweep, type WyvernPose } from './rig'
import { WyvernVisuals, fire, frost, spreadRadius } from './visuals'
import { chooseMove, comboMove } from './tactics'

type Phase = 'intro' | 'ready' | 'rage' | 'wind' | 'active' | 'rest'
type TurnSide = 1 | -1
type Impact = { id: WyvernMove; ice: boolean; side: TurnSide; awarded: boolean; damaged: boolean; hits: Set<number> }
type Hazard = { point: Vector3; radius: number; at: number; until: number; hit: number; damage: number; token: Impact; detonated: boolean }
type BladeWave = { start: Vector3; point: Vector3; yaw: number; direction: Vector3; at: number; token: Impact }

const restBladeBearing = 2.565
const tripleYaw = [-.32, 0, .32]
const shardYaw = [-.57, 0, .57]
const tailTap = { stun: .14, immunity: .17 }
const tailPoints = tailBones.slice(1, -1)
const tailTurn: Partial<Record<WyvernMove, number>> = tailTurnOffsets
const turnImpact = -1
const spiralBodyWidth = 1.8
const spiralTailWidth = 6.8
const spiralTailRear = 5.5
const spiralTailContact = .86
const rangeSpin = 6.7
const rangeBreath = 7.4
const breathAngle = .61
const phaseState = { intro: 'idle', ready: 'idle', rage: 'rage', wind: 'windup', active: 'attack', rest: 'recovery' } as const

export class ManbunwaldoBattle extends Battle {
  onEncounterQuality(quality:'low'|'medium'|'high') { this.monster.setWyvernShadow(quality!=='low') }
  readonly visuals = new WyvernVisuals(this.arena)
  private phase: Phase = 'intro'
  private attackToken?: Impact
  private readonly recent: WyvernMove[] = []
  private readonly cooldown = new Map<WyvernMove, number>()
  private readonly events = new Set<number>()
  private readonly hazards: Hazard[] = []
  private readonly waves: BladeWave[] = []
  private readonly origin = new Vector3()
  private readonly landingPoint = new Vector3()
  private readonly heading = new Vector3()
  private readonly offset = new Vector3()
  private readonly foot = new Vector3()
  private readonly previousFlight = new Vector3()
  private readonly previousPlayer = new Vector3()
  private readonly motion = new Vector3()
  private readonly blade = new Vector3()
  private readonly tip = new Vector3()
  private readonly mouth = new Vector3()
  private readonly path = Array.from({ length: tailPoints.length + 1 }, () => new Vector3())
  private readonly oldPath = this.path.map(() => new Vector3())
  private readonly test = new Vector3()
  private readonly surface = new Triangle()
  private readonly tailNearest = new Vector3()
  private visualYaw = 0
  private windYaw = 0
  private windTravel = 0
  private nextTailSide: TurnSide = 1
  private attention = 0
  private hitCount = 0
  private rageQueued = false
  private spiralQueued = false
  private spreadQueued = false
  private rageDeadline = 0
  private specialReady = 0
  private flightReady = 0
  private nextThink = 0
  private reactionUntil = 0
  private nextParticle = 0
  private lastYaw = 0
  private aimCenter = 0
  private gait = 0
  private flank = 0
  private dodgeBias = 0
  private rangedPressure = 0
  private wasShooting = false
  private chainCount = 0
  private continuation?: WyvernMove
  private airborne = false
  private flightLift = 0
  private trailActive = false
  private yawLocked = false
  private impactIndex = 20
  private restLength = 0
  private finalPose: WyvernPose = {}
  private balanceDamage = 0
  private exhausted = false

  constructor(...args: ConstructorParameters<typeof Battle>) {
    super(...args)
    this.reset()
  }
  override get cameraFlightHeight() { return this.flightLift }
  override get attentionLevel() { return this.attention }
  override get rageLabel() { return '怒り · 氷属性' }
  override get statusNotice() {
    return this.airborne ? (this.flightLift > 4 ? '上空にいる · 地面の予告を見ろ' : '飛翔中') : ''
  }
  protected override get bossGroundRadius() { return this.airborne ? 0 : super.bossGroundRadius }
  protected override canInterruptBoss() { return false }
  protected override acceptBossDamage() { return !this.airborne }
  protected override findStrike(...args: Parameters<Battle['findStrike']>) {
    return this.airborne ? undefined : super.findStrike(...args)
  }
  protected override get resolveSpellAfterBossStep() { return true }
  protected override magicBossDamage(damage: number) { return Math.max(1, Math.round(damage * .64)) }
  protected override bossPartDamage(_part: Battle['monster']['parts'][number], damage: number) {
    return this.reaper ? Math.max(1, Math.round(damage * .83)) : damage
  }
  protected override magicPartBonus(part: Battle['monster']['parts'][number]) { return part.config.multiplier }

  override reset() {
    super.reset()
    if (!this.visuals) return
    this.visuals.hide()
    this.hazards.length = this.waves.length = this.recent.length = 0
    this.cooldown.clear()
    this.events.clear()
    this.attackToken = this.continuation = undefined
    this.nextTailSide = 1
    this.attention = this.hitCount = this.gait = this.flank = this.dodgeBias = this.rangedPressure = 0
    this.nextThink = this.reactionUntil = this.nextParticle = this.specialReady = this.flightReady = 0
    this.balanceDamage = this.chainCount = this.rageDeadline = this.flightLift = 0
    this.rageQueued = this.spiralQueued = this.spreadQueued = this.airborne = this.exhausted = false
    this.trailActive = this.yawLocked = this.wasShooting = false
    this.previousPlayer.copy(this.p)
    this.motion.set(0, 0, 0)
    this.state('intro', 'マンブンワルド · 咆哮')
    this.pose({})
  }

  override update(...args: Parameters<Battle['update']>) {
    super.update(...args)
    if (this.outcome) this.visuals.hide()
  }

  protected override onDodge(direction: Vector3) {
    const yaw = yawTo(this.m, this.p)
    const side = direction.dot(forward(yaw + Math.PI * .5, this.heading))
    this.dodgeBias = mix(this.dodgeBias, side, .30)
  }

  protected override onBossHit(_magic: boolean, damage: number) {
    this.balanceDamage += damage
    if (this.phase !== 'ready' && this.phase !== 'rest') return
    if (this.balanceDamage >= this.monster.data.ai.stagger && !this.exhausted && this.elapsed >= this.reactionUntil) {
      this.balanceDamage = 0
      this.reactionUntil = this.elapsed + .36
      if (this.phase === 'rest') this.restLength = Math.max(this.restLength, this.bt + .30)
      this.continuation = undefined
    } else if (this.phase === 'ready') this.reactionUntil = Math.max(this.reactionUntil, this.elapsed + .09)
  }

  protected override animateBossDefeat() {
    this.airborne = false
    this.flightLift = 0
    const t = smooth(this.outcomeTime / 1.1)
    this.pose({ roll: -1.43 * t, pitch: .11 * t, crouch: -.15 * t, spread: -.35 * t, jaw: .28 * (1 - t), curl: .36 * t })
  }

  protected override updateBoss(dt: number) {
    if (this.phase !== 'intro' && !this.outcome && !(this.attackToken && ultimate(this.attackToken.id))) {
      this.gainAttention(dt * attentionPerSecond)
    }
    this.delta.copy(this.p).sub(this.previousPlayer).setY(0).multiplyScalar(1 / dt)
    this.motion.lerp(this.delta, Math.min(dt * 9, 1))
    this.previousPlayer.copy(this.p)
    const shooting = this.flare?.cast?.clip === 'EnergyShot'
    if (shooting && !this.wasShooting && flatDistance(this.m, this.p) > 5) this.rangedPressure = Math.min(5, this.rangedPressure + .72)
    this.wasShooting = shooting
    this.rangedPressure = Math.max(0, this.rangedPressure - dt * .16)
    this.dodgeBias *= 1 - dt * .026
    if (this.rage && this.elapsed >= this.rageDeadline) this.spiralQueued = true
    this.visuals.begin(this.attackToken?.ice ?? this.rage)
    this.trailActive = false
    this.flightLift = 0

    switch (this.phase) {
      case 'intro': {
        this.once(0, () => this.fx.sound('wyvern-roar', this.m))
        const show = Math.sin(Math.PI * clamp(this.bt / 1.45, 0, 1))
        this.pose({ pitch: -.21 * show, jaw: .55 * show, spread: .64 * show, tailLift: .34 * show })
        if (this.bt >= 1.45) this.ready()
        break
      }
      case 'ready': this.decide(dt); break
      case 'rage': {
        const pulse = Math.sin(Math.PI * clamp(this.bt / 1.1, 0, 1))
        this.pose({ pitch: -.27 * pulse, jaw: .56 * pulse, spread: pulse, tailLift: .39 * pulse, wave: pulse })
        if (this.bt >= 1.1) this.ready()
        break
      }
      case 'wind': this.wind(dt); break
      case 'active': this.active(); break
      case 'rest': this.recover(); break
    }

    if (!this.outcome) this.updateHazards()
    this.visuals.iceTail(this.blade, this.tip, this.rage, this.elapsed)
    this.visuals.trail(this.blade, this.tip, this.trailActive, this.attackToken?.ice ? frost : fire)
    if ((this.rage || this.trailActive) && this.elapsed >= this.nextParticle) {
      this.nextParticle = this.elapsed + (this.airborne || this.trailActive ? .15 : .37)
      this.fx.burst(this.tip, this.rage ? frost : fire, false, .37)
    }
    this.visuals.end()
  }

  private state(phase: Phase, notice = '') {
    this.phase = phase
    this.callout = notice
    this.setBoss(phaseState[phase])
  }

  private ready() {
    this.attackToken = undefined
    this.chainCount = 0
    this.nextThink = this.elapsed + .2
    this.state('ready')
  }

  private decide(dt: number) {
    if (this.rageQueued) {
      this.rageQueued = false
      this.rage = true
      this.rageDeadline = this.elapsed + 17 + Math.random() * 4
      this.monster.setEnraged(true)
      this.fx.sound('wyvern-freeze', this.m)
      this.fx.sound('wyvern-roar', this.m, .72)
      this.fx.ring(this.m, .6, 5.1, .73, frost)
      this.fx.burst(this.m, frost, true, 1.35)
      this.state('rage', '氷化 · 尻尾に冷気が集まる')
      return
    }

    const yaw = yawTo(this.m, this.p)
    const error = wrap(yaw - this.bossYaw)
    const distance = flatDistance(this.m, this.p)
    const edge = this.arena.edgeDistance(this.p.x, this.p.z)
    const bossEdge = this.arena.edgeDistance(this.m.x, this.m.z)
    const radial = this.motion.dot(forward(yaw, this.heading))
    const previous = this.recent[0]
    const allowed = this.elapsed >= this.specialReady && this.elapsed >= this.flightReady &&
      (!previous || !flight(previous))
    const pending = this.spiralQueued || this.spreadQueued
    if (allowed && this.elapsed >= this.nextThink) {
      if (this.spiralQueued && this.escapeAvailable('spiral', yaw)) { this.begin('spiral'); return }
      if (this.spreadQueued && !this.spiralQueued && (!this.rage || this.rageDeadline - this.elapsed > 9) &&
        this.escapeAvailable('spread', yaw)) { this.begin('spread'); return }
    }

    this.flank = clamp(this.flank + (Math.abs(error) > .72 && distance < 6 ? dt : -dt * 1.8), 0, 3)
    if (this.elapsed >= this.nextThink && this.elapsed >= this.reactionUntil) {
      this.nextThink = this.elapsed + .17
      const move = chooseMove({
        distance, angle: Math.abs(error), flank: this.flank, radialSpeed: radial, shots: this.rangedPressure,
        magic: !!this.flare, reaper: !!this.reaper, drinking: this.drinking, edge, bossEdge,
        ice: this.rage, dodges: this.dodgeBias,
      }, id => this.canStart(id) && (!pending || !flight(id)), this.recent)
      if (move) { this.begin(move); return }
    }
    this.walk(dt, yaw, distance, bossEdge < (pending ? 10 : 4.5))
  }

  private walk(dt: number, yaw: number, distance: number, center: boolean) {
    const walkYaw = center ? Math.atan2(-this.m.x, -this.m.z) : yaw
    const turning = wrap(walkYaw - this.bossYaw)
    const speedTurn = this.flank > .45 && !center ? 1.12 : 3.2
    this.bossYaw += clamp(turning, -speedTurn * dt, speedTurn * dt)
    const reacting = this.elapsed < this.reactionUntil
    const stride = reacting || Math.abs(turning) > 1.05 ? 0
      : center || distance > 7 ? (distance > 10 ? .62 : .39)
      : distance < 2.4 ? -.30 : 0
    const speed = this.monster.data.speed * (this.rage ? 1.15 : 1) * (Math.abs(stride) > .5 ? 1 : .73)
    if (stride) this.moveEntity(this.m, forward(this.bossYaw, this.heading), Math.sign(stride) * speed * dt, this.monster.data.radius, this.p, .44)
    this.gait += dt * (stride ? Math.abs(stride) * 13 + 5 : 7)
    this.bossState = reacting ? 'hit' : stride ? 'approach' : Math.abs(turning) > .25 ? 'turn' : 'idle'
    this.pose({ gait: this.gait, stride: stride || Math.min(Math.abs(turning) * .12, .21),
      turn: clamp(turning, -1, 1), pitch: reacting ? -.12 : 0, crouch: reacting ? -.12 : 0 })
  }

  private canStart(id: WyvernMove) {
    return this.elapsed >= (this.cooldown.get(id) ?? 0) &&
      (!flight(id) || this.elapsed >= this.flightReady && (!this.recent[0] || !flight(this.recent[0])))
  }

  private begin(id: WyvernMove) {
    const side = this.nextTailSide
    if (id !== 'breath') this.nextTailSide = side === 1 ? -1 : 1
    this.attackToken = { id, ice: this.rage, side, awarded: false, damaged: false, hits: new Set() }
    this.recent.unshift(id)
    this.recent.length = Math.min(4, this.recent.length)
    this.cooldown.set(id, this.elapsed + moves[id].cooldown)
    this.events.clear()
    this.chainCount++
    this.origin.copy(this.m)
    this.windYaw = this.visualYaw
    this.aimCenter = this.lastYaw = this.bossYaw
    const offset = tailTurn[id]
    this.windTravel = offset === undefined ? 0
      : this.turnTravel(this.windYaw, this.aimCenter - restBladeBearing + offset * side, side)
    this.yawLocked = false
    const tell = offset === undefined || ultimate(id) ? moves[id].tell : '尾の回り込みに注意 · ' + moves[id].tell
    this.state('wind', label(id, this.rage) + ' · ' + tell)
    if (ultimate(id)) {
      this.fx.sound(id === 'spiral' ? 'wyvern-spiral' : 'wyvern-spread', this.m)
      this.fx.sound('wyvern-roar', this.m, .76)
    }
  }

  private wind(dt: number) {
    const { id, ice, side } = this.attackToken!
    const windTime = duration(id, 'wind', ice)
    const t = clamp(this.bt / windTime, 0, 1)
    if (!this.yawLocked) {
      const limit = ultimate(id) ? Math.PI : this.chainCount > 1 ? .70 : 1.45
      const lead = id === 'thrust' || id === 'slam' || id === 'wave' ? .13 : .06
      const prediction = this.offset.copy(this.p).addScaledVector(this.motion, lead)
      const bias = id === 'thrust' || id === 'slam' ? clamp(this.dodgeBias * .29, -.21, .21) : 0
      const desired = clamp(wrap(yawTo(this.origin, prediction) + bias - this.aimCenter), -limit, limit)
      this.lastYaw += clamp(wrap(this.aimCenter + desired - this.lastYaw), -3.45 * dt, 3.45 * dt)
      this.bossYaw = this.lastYaw
      this.prepareTarget(id)
      this.yawLocked = t > (id === 'spiral' ? .80 : .63)
    }
    const gather = smooth(t)
    const offset = tailTurn[id]
    const turnStart = Math.max(.30, .18 / windTime)
    const turn = smooth((t - turnStart) / (1 - turnStart))
    const bend = Math.sin(Math.PI * turn)
    const gatherTail = offset === undefined ? gather : smooth((t - .65) / .35)
    this.pose({
      yaw: offset === undefined ? 0 : wrap(this.windYaw - this.bossYaw) +
        (this.windTravel + this.bossYaw - this.aimCenter) * turn,
      tailLift: (id === 'slam' ? 1.17 : id === 'thrust' ? .34 : .48) * gatherTail,
      curl: (id === 'thrust' ? -.37 : .15) * gatherTail * side + .29 * bend * side,
      pitch: (id === 'breath' ? -.25 : .12) * gather,
      roll: -.14 * bend * side, stride: .17 * bend, gait: turn * Math.PI * 3 * side, brace: bend, tailForce: -.37 * bend * side,
      crouch: -.18 * gather - .12 * bend, spread: (flight(id) ? .78 : .17) * gather,
      jaw: (id === 'breath' || ultimate(id) ? .50 : .16) * gather,
    })
    this.warning(id)
    if (offset !== undefined && !ultimate(id)) {
      if (t <= turnStart) {
        const tailYaw = yawTo(this.origin, this.tip)
        this.visuals.sector(this.origin, tailYaw, Math.min(7.3, flatDistance(this.origin, this.tip) + .65), .36)
      } else if (t < .96) {
        this.trailActive = true
        this.once(19, () => this.fx.sound('wyvern-tail', this.tip, .62))
        const minimum = id === 'spin' ? 2.15 : 1.80
        if (flatDistance(this.p, this.m) >= minimum && this.touchedTail(.75)) this.hit(this.attackToken!, turnImpact, 33, 'normal', this.m)
      }
    }
    if (t < 1) return
    this.previousFlight.copy(this.m)
    if (id === 'reverse' || id === 'drop' || id === 'spiral') this.airborne = true
    this.state('active', label(id, ice))
  }

  private prepareTarget(id: WyvernMove) {
    const distance = flatDistance(this.p, this.origin)
    const yaw = this.bossYaw
    const travel = id === 'reverse' ? -this.openDistance(this.origin, yaw + Math.PI, 4.3)
      : id === 'drop' ? this.openDistance(this.origin, yaw, clamp(distance, 3.8, 10))
      : id === 'spiral' ? this.openDistance(this.origin, yaw, clamp(distance + 4.7, 9, 17))
      : id === 'spread' ? this.openDistance(this.origin, yaw, 3) : 0
    this.landingPoint.copy(this.groundPoint(this.origin, yaw, travel))
  }

  private warning(id: WyvernMove) {
    switch (id) {
      case 'double': this.visuals.sector(this.origin, this.bossYaw, 6.8, 1.28); break
      case 'thrust': this.visuals.lane(this.origin, this.bossYaw, 6.9, .80); break
      case 'slam':
        if (this.rage) this.visuals.lane(this.origin, this.bossYaw, 8, 1.08)
        else this.visuals.ring(this.groundPoint(this.origin, this.bossYaw, 5.1), 2.05)
        break
      case 'spin':
        this.visuals.ring(this.origin, 2.15)
        this.visuals.ring(this.origin, rangeSpin)
        break
      case 'wave':
        for (const off of tripleYaw) this.visuals.lane(this.origin, this.bossYaw + off, 20, .63, .28)
        break
      case 'reverse': this.visuals.sector(this.origin, this.bossYaw, 5.8, 1.1); break
      case 'breath': this.visuals.sector(this.origin, this.bossYaw, rangeBreath, breathAngle); break
      case 'fracture':
        this.visuals.sector(this.origin, this.bossYaw, 7, 1.22)
        for (const off of shardYaw) this.visuals.ring(this.groundPoint(this.origin, this.bossYaw + off, 5.2), 1.35, .42)
        break
      case 'drop': this.visuals.ring(this.landingPoint, 3.35); break
      case 'spiral': {
        const distance = flatDistance(this.origin, this.landingPoint)
        const rear = this.attackToken?.side === 1 ? spiralTailRear : 0
        const start = rear ? this.groundPoint(this.origin, this.bossYaw, -rear) : this.origin
        this.visuals.lane(start, this.bossYaw, distance + rear, spiralTailWidth, .17)
        this.visuals.lane(this.origin, this.bossYaw, distance, spiralBodyWidth)
        this.visuals.ring(this.landingPoint, 2.3, .55)
        break
      }
      case 'spread': this.visuals.ring(this.origin, spreadRadius, 1); break
    }
  }

  private active() {
    const token = this.attackToken!
    const { id, ice, side } = token
    const t = clamp(this.bt / duration(id, 'active', ice), 0, 1)
    if (id === 'spiral') this.spiral(t, token)
    else if (id === 'spread') this.spread(t, token)
    else if (id === 'drop') this.drop(t, token)
    else if (id === 'slam') this.slam(t, token)
    else if (id === 'spin') this.spin(t, token)
    else if (id === 'breath') this.breath(t, token)
    else if (id === 'thrust') {
      const push = Math.sin(Math.PI * Math.min(1, t * 1.35))
      this.pose({ yaw: -restBladeBearing + .13 * side * (1 - push), crouch: -.18 * push,
        tailLift: -.22 * push, curl: -.12 * side * (1 - push), wave: .31 * side })
      this.trailActive = t < .76
      this.once(0, () => this.fx.sound('wyvern-tail', this.tip, .82))
      if (t > .25 && t < .68 && this.inLane(this.origin, this.bossYaw, 6.55, .82) && this.touchedTail(1)) {
        this.hit(token, 0, 50, 'heavy', this.m)
      }
    } else if (id === 'double') {
      const beats = ice ? [.17, .49, .83] : [.22, .72]
      const index = t < (ice ? .34 : .47) ? 0 : ice && t >= .66 ? 2 : 1
      this.sweep(t, beats[index], ice ? .117 : .18, index, index % 2 ? -1 : 1, 24, 'light')
    } else if (id === 'reverse') {
      this.fly(t, flightHeights.reverse, .61, .29)
      if (t <= .35) this.sweep(t, .21, .18, 0, 1, 51, 'heavy', .75, 1.2)
      else {
        const sweepEnd = -restBladeBearing + side * (2 * tailSweep(.35, .21, .18) - 1) * 1.2
        this.flightPose(t, .61, mix(sweepEnd, -.30 * side, smooth((t - .35) / .38)))
      }
      this.visuals.ring(this.landingPoint, 1.55, .47)
    } else if (id === 'wave') {
      this.sweep(t, .39, .34, 0, 1, 0, 'normal')
      if (t >= .39) this.once(1, () => {
        for (const off of tripleYaw) {
          const yaw = this.bossYaw + off
          const start = this.groundPoint(this.origin, yaw, 2.3).clone()
          this.waves.push({ start, point: start.clone(), yaw, direction: forward(yaw, new Vector3()), at: this.elapsed, token })
        }
        this.fx.sound(ice ? 'crystal-burst' : 'fire-wave', this.tip, .9)
      })
    } else if (id === 'fracture') {
      this.sweep(t, .35, .23, 0, 1, 51, 'heavy')
      if (t >= .39) this.once(0, () => {
        for (const off of shardYaw) this.plant(this.groundPoint(this.origin, this.bossYaw + off, 5.2), 1.35, 1.2, 0, 25, token)
        this.fx.sound('crystal', this.tip)
      })
    }
    if (t === 1) this.finish()
  }

  private slam(t: number, token: Impact) {
    const ice = token.ice
    const drop = smooth(t / .43)
    this.pose({ yaw: -restBladeBearing - .70 * token.side * (1 - drop), pitch: mix(.20, .08, drop),
      tailLift: mix(1.17, -.38, drop), curl: .12, wave: drop, crouch: -.28 * drop })
    this.trailActive = t < .62
    if (t < .43) return
    this.once(0, () => {
      const point = this.groundPoint(this.origin, this.bossYaw, 5.1)
      this.explode(point, ice ? .9 : 2.05, ice ? frost : fire, true)
      if (ice) {
        for (const distance of [2.8, 5.1, 7.5]) {
          const shard = this.groundPoint(this.origin, this.bossYaw, distance)
          this.fx.burst(shard, frost, false, .40)
          this.fx.ring(shard, .2, 1.1, .40, frost)
        }
      } else this.plant(point, 2.05, .22, .82, 9, token)
      if (ice ? this.inLane(this.origin, this.bossYaw, 8, 1.08) : flatDistance(this.p, point) <= 2.05) {
        this.hit(token, 0, 54, 'heavy', this.m, true)
      }
    })
  }

  private spin(t: number, token: Impact) {
    this.pose({ yaw: -restBladeBearing + token.side * (Math.PI * 2 * smooth(t) - 1.05), roll: -.19 * token.side * Math.sin(Math.PI * t),
      tailLift: -.08, curl: .08 * token.side, wave: 1.15 * token.side, spread: .24 })
    this.trailActive = true
    this.once(0, () => this.fx.sound('wyvern-tail', this.tip))
    const d = flatDistance(this.m, this.p)
    if (t > .085 && t < .96 && d >= 2.15 && d < rangeSpin && this.touchedTail(d > 4.5 ? .83 : .57)) {
      this.hit(token, 0, d > 4.4 ? 54 : 36, d > 4.4 ? 'heavy' : 'normal', this.m)
    }
  }

  private breath(t: number, token: Impact) {
    this.pose({ pitch: .16 + .04 * Math.sin(t * 9), jaw: .68, spread: .20, crouch: -.19, curl: .26 })
    this.warning('breath')
    if (t < .19 || t > .91) return
    this.once(0, () => this.fx.sound(token.ice ? 'wyvern-freeze' : 'breath-fire', this.mouth, .84))
    this.once(1 + Math.floor(t * 15), () => {
      const jet = this.groundPoint(this.origin, this.bossYaw + (Math.random() - .5) * .89, 4.1 + Math.random() * 2.8)
      this.fx.burst(jet, token.ice ? frost : fire, false, .92)
      if (this.events.size % 3 === 0) {
        this.offset.copy(this.mouth).lerp(jet, .46)
        this.fx.burst(this.offset, token.ice ? frost : fire, false, .48)
      }
    })
    if (this.inSector(this.origin, this.bossYaw, rangeBreath, breathAngle)) this.hit(token, 0, 52, 'heavy', this.m)
  }

  private drop(t: number, token: Impact) {
    this.fly(t, flightHeights.drop, .45)
    const dive = smooth((t - .55) / .40)
    this.flightPose(t, .45, this.turnTravel(0, -restBladeBearing, token.side) * dive, .53)
    this.trailActive = t > .55
    this.visuals.ring(this.landingPoint, 3.35)
    if (t === 1) {
      this.explode(this.landingPoint, 3.35, frost, true)
      if (flatDistance(this.landingPoint, this.p) <= 3.35) this.hit(token, 0, 55, 'heavy', this.landingPoint, true)
    }
  }

  private sweep(t: number, contact: number, width: number, index: number, swing: TurnSide, damage: number,
    tier: ImpactClass, spread = .13, arc = 1.16) {
    const token = this.attackToken!
    const sign = swing * token.side
    const turn = tailSweep(t, contact, width)
    const whip = Math.sin(Math.PI * clamp(turn, 0, 1))
    this.pose({ yaw: -restBladeBearing + sign * (2 * turn - 1) * arc,
      roll: -.13 * sign * whip, pitch: .15 - .06 * whip, crouch: -.17 * whip,
      brace: whip, tailForce: sign * whip * .7, tuck: this.airborne ? .40 : 0,
      tailLift: (.053 - this.flightLift * .34) * whip, curl: .13 * sign * (1 - turn * 2), spread,
      flap: this.airborne ? Math.sin(t * 18) * .48 : 0, wave: whip * sign })
    if (Math.abs(t - contact) >= width) return
    this.trailActive = true
    this.once(10 + index, () => this.fx.sound('wyvern-tail', this.tip, .88))
    if (damage && flatDistance(this.p, this.m) >= 1.65 && this.touchedTail(.92)) {
      this.hit(token, index, damage, tier, this.m)
    }
  }

  private spiral(t: number, token: Impact) {
    // Climb above the player, then commit to the marked course at ground level.
    const dash = smooth((t - .58) / .33)
    this.airborne = t < 1
    this.moveTo(dash)
    const glide = .77 * smooth(t / .16) * (1 - smooth((t - .88) / .12))
    this.flightLift = glide + (flightHeights.spiral - glide) *
      (t < .31 ? smooth(t / .31) : 1 - smooth((t - .39) / .29))
    const drill = smooth((t - .40) / .53)
    const landing = smooth((t - .90) / .10)
    const rotation = -token.side
    this.pose({ yaw: Math.PI * 4 * drill * rotation, roll: .77 * Math.sin(Math.PI * drill) * rotation, pitch: .66 * Math.sin(Math.PI * drill),
      spread: mix(1.04, .31, drill), flap: Math.sin(t * 32) * (1 - drill) * .79,
      tuck: (1 - landing) * drill, brace: landing, curl: 1.32 * Math.sin(Math.PI * drill) * rotation, wave: 1.6 * (1 - landing) * rotation })
    this.warning('spiral')
    this.trailActive = this.airborne
    if (t >= .64 && t < .93 && this.flightLift <= 2.3) {
      this.once(1, () => this.fx.sound('wing-dive', this.m, .98))
      this.once(30 + Math.floor(flatDistance(this.m, this.origin) / 2.25), () => {
        this.plant(this.m, 1.46, .84, 0, 23, token)
        this.fx.ring(this.m, .4, 1.7, .34, frost)
      })
      const body = this.horizontalSegment(this.p, this.previousFlight, this.m) <= spiralBodyWidth ** 2
      const tail = !body && this.touchedTail(spiralTailContact)
      if (body || tail) {
        // One impact for the whole charge, even if the body and blade cross the same player.
        this.hit(token, 0, 53, 'heavy', this.m, true, tail ? '氷天螺旋撃 · 尾刃' : undefined)
      }
    }
    this.previousFlight.copy(this.m)
    if (t === 1) this.explode(this.m, 2.3, frost, true)
  }

  private spread(t: number, token: Impact) {
    const time = t * moves.spread.active
    const color = token.ice ? frost : fire
    this.warning('spread')
    if (time < .62) this.sweep(time, .26, .28, 0, 1, 26, 'normal')
    else if (time < 1.58) this.sweep(time, 1.09, .28, 1, -1, 26, 'normal')
    else if (time < 2.42) {
      const drop = smooth((time - 1.59) / .36)
      this.pose({ yaw: -restBladeBearing, tailLift: mix(1.15, -.42, drop), crouch: -.25 * drop, wave: drop })
      const point = this.groundPoint(this.origin, this.bossYaw, 5)
      this.visuals.ring(point, 2.5)
      if (time >= 1.95) this.once(2, () => {
        this.explode(point, 2.5, color, true)
        if (flatDistance(point, this.p) <= 2.5) this.hit(token, 2, 50, 'heavy', this.m)
      })
    } else if (time < 3.68) {
      this.pose({ yaw: -restBladeBearing + token.side * Math.PI * 2 * smooth((time - 2.42) / 1.03), tailLift: -.13, wave: 1.35 * token.side, spread: .33 })
      this.trailActive = true
      if (time >= 2.56 && time <= 3.40) {
        this.once(3, () => this.fx.sound('wyvern-tail', this.tip))
        if (flatDistance(this.p, this.m) >= 2 && this.touchedTail(.88)) this.hit(token, 3, 37, 'normal', this.m)
      }
    } else if (time < 5.10) {
      const t = (time - 3.68) / 1.42
      this.fly(t, flightHeights.spread, .40, 0, .89)
      if (t > .79) this.sweep(time, 4.99, .21, 4, 1, 49, 'heavy', 1)
      else this.flightPose(t, .40, this.turnTravel(0, -restBladeBearing, token.side) * smooth(t / .79), .46)
      this.visuals.ring(this.landingPoint, 3.4, .51)
    } else {
      this.airborne = false
      this.once(6, () => this.moveTo(1))
      this.pose({ spread: .58, jaw: .34, tailLift: -.40, crouch: -.24 })
      if (time >= 5.68) this.once(5, () => {
        this.explode(this.origin, spreadRadius, color, true)
        for (let i = 0; i < 6; i++) {
          const point = this.groundPoint(this.origin, i * Math.PI / 3, spreadRadius * .66)
          this.fx.burst(point, color, false, .94)
        }
        if (flatDistance(this.p, this.origin) <= spreadRadius) this.hit(token, 5, 56, 'heavy', this.origin, true)
      })
    }
  }

  private finish() {
    const { id, ice, damaged, hits } = this.attackToken!
    this.airborne = false
    this.restLength = duration(id, 'rest', ice)
    this.exhausted = ultimate(id)
    this.continuation = undefined
    if (flight(id)) this.flightReady = this.elapsed + 4.5
    if (ultimate(id)) this.specialReady = this.elapsed + 8
    if (id === 'spiral') {
      this.rage = this.spiralQueued = false
      this.hitCount = 0
      this.monster.setEnraged(false)
      this.fx.sound('crystal-burst', this.m, .68)
    }
    if (id === 'spread') {
      this.attention = 0
      this.spreadQueued = false
    }
    if (!this.exhausted && !this.rageQueued && !this.spiralQueued && !this.spreadQueued && (damaged || !hits.size)) {
      const next = comboMove(id, ice, this.chainCount, flatDistance(this.m, this.p))
      const approaching = this.motion.dot(forward(yawTo(this.m, this.p), this.heading)) < -.8
      if (next && this.canStart(next) && this.arena.edgeDistance(this.p.x, this.p.z) > 5 &&
        Math.random() < (approaching ? .66 : ice ? .51 : .40)) this.continuation = next
    }
    this.state('rest', this.exhausted ? (id === 'spiral' ? '氷化解除 · 疲労' : '疲労 · 反撃の好機') : '攻撃後の隙')
  }

  private recover() {
    const next = this.continuation
    const delay = next ? Math.min(this.restLength, .72) : this.restLength
    const fade = 1 - smooth(this.bt / Math.min(delay, .64))
    const tired = this.exhausted ? Math.sin(Math.PI * clamp(this.bt / this.restLength, 0, 1)) : 0
    const end = this.finalPose
    this.pose({ yaw: wrap(end.yaw ?? 0) * fade, pitch: (end.pitch ?? 0) * fade + tired * .26,
      roll: (end.roll ?? 0) * fade, crouch: (end.crouch ?? 0) * fade - tired * .37 - (this.elapsed < this.reactionUntil ? .13 : 0),
      curl: (end.curl ?? 0) * fade + tired * .26, tailLift: (end.tailLift ?? 0) * fade,
      spread: (end.spread ?? 0) * fade - tired * .28, jaw: tired * (.25 + Math.sin(this.elapsed * 7.5) * .13) })
    if (this.bt < delay) return
    if (next && !this.rageQueued && !this.spiralQueued && !this.spreadQueued && this.canStart(next)) { this.begin(next); return }
    this.exhausted = false
    this.ready()
  }

  private gainAttention(amount: number) {
    if (this.attention >= 100) return
    this.attention = Math.min(100, this.attention + amount)
    if (this.attention === 100 && !this.spreadQueued) {
      this.spreadQueued = true
      this.fx.sound('wyvern-spread', this.m, .58)
    }
  }

  private hit(token: Impact, index: number, amount: number, tier: ImpactClass, source: Vector3, knockdown = false, name?: string) {
    if (token.hits.has(index) || token.id === 'spiral' && token.damaged || this.outcome) return
    const damage = amount * this.weapon.hp / 100
    const isTurn = index === turnImpact
    const caption = name ?? (isTurn ? '尾の回り込み' : label(token.id, token.ice))
    const result = this.resolvePlayerDamage({ damage, knockdown, soloImpact:tier==='light'?'light':tier==='heavy'?'heavy':undefined, lightReaction: token.id === 'double' && !isTurn ? tailTap : undefined },
      source, token.ice ? 1.13 : 1, 1, undefined, caption)
    if (!result) return
    token.hits.add(index)
    token.damaged = true
    if (result === 'guarded' || result === 'parried') return
    if (!ultimate(token.id) && !token.awarded && !(this.attackToken && ultimate(this.attackToken.id) && this.phase !== 'rest')) {
      token.awarded = true
      this.gainAttention(attentionGain[tier])
    }
    if (!this.rage && !this.rageQueued) {
      this.hitCount = Math.min(this.hitCount + 1, rageOdds.length)
      this.rageQueued = Math.random() < rageOdds[this.hitCount - 1]
    }
  }

  private updateHazards() {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hazard = this.hazards[i]
      const remaining = hazard.at - this.elapsed
      if (remaining > 0) {
        if (hazard.token.ice) this.visuals.crystal(hazard.point, remaining, hazard.radius)
        else this.visuals.ring(hazard.point, hazard.radius, .61, fire)
        continue
      }
      if (!hazard.detonated) {
        hazard.detonated = true
        if (hazard.token.ice) this.explode(hazard.point, hazard.radius, frost, false)
      }
      if (flatDistance(hazard.point, this.p) <= hazard.radius) {
        this.hit(hazard.token, hazard.hit, hazard.damage, hazard.token.ice ? 'normal' : 'light', hazard.point)
      }
      if (this.elapsed >= hazard.until) this.hazards.splice(i, 1)
      else if (!hazard.token.ice) this.visuals.ring(hazard.point, hazard.radius, .57, fire)
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const shot = this.waves[i]
      const radius = (this.elapsed - shot.at) * (shot.token.ice ? 18 : 13.5)
      this.offset.copy(shot.point)
      shot.point.copy(shot.start).addScaledVector(shot.direction, radius)
      if (radius > 18 || this.arena.blocksGround(shot.point.x, shot.point.z, .12)) {
        this.waves.splice(i, 1)
        continue
      }
      if (this.horizontalSegment(this.p, this.offset, shot.point) <= .77 ** 2) this.hit(shot.token, 5, 50, 'heavy', shot.start)
      this.visuals.lane(shot.point, shot.yaw, 1.4, .62, .82, shot.token.ice ? frost : fire)
    }
  }

  private plant(point: Vector3, radius: number, delay: number, linger: number, damage: number, token: Impact) {
    const location = point.clone()
    location.y = this.arena.height(location.x, location.z)
    const at = this.elapsed + delay
    this.hazards.push({ point: location, radius, at, until: at + linger, hit: this.impactIndex++, damage, token, detonated: false })
  }

  private explode(point: Vector3, radius: number, color: number, heavy: boolean) {
    this.fx.sound(color === frost ? 'crystal-burst' : 'wyvern-blast', point, heavy ? 1 : .67)
    this.fx.ring(point, .3, radius, heavy ? .67 : .36, color, .92)
    this.fx.burst(point, color, heavy, Math.min(1.8, radius))
    this.fx.shake = Math.max(this.fx.shake, heavy ? .24 : .07)
  }

  private pose(pose: WyvernPose) {
    if (this.phase === 'active') this.finalPose = pose
    this.visualYaw = wrap(this.bossYaw + (pose.yaw ?? 0))
    this.monster.root.rotation.y = this.bossYaw
    this.monster.setFlightOffset(this.flightLift)
    this.monster.poseWyvern({ time: this.elapsed, ...pose })
    this.monster.emitter('jaw', this.mouth)
    for (let i = 0; i < this.path.length; i++) {
      this.oldPath[i].copy(this.path[i])
      if (i < tailPoints.length) this.monster.emitter(tailPoints[i], this.path[i])
    }
    this.monster.emitter('tail_blade', this.blade)
    this.tip.copy(this.blade).sub(this.path[this.path.length - 3]).multiplyScalar(1.06).add(this.blade)
    this.path[this.path.length - 1].copy(this.tip)
  }

  private touchedTail(width: number) {
    // Test the surface swept by each pair of bones, including the tail's previous position.
    // Height is evaluated along the hunter's torso so a high pass cannot hit at ground level.
    const radiusSquared = width ** 2
    for (const height of [.53, 1.18]) {
      this.test.copy(this.p).y += height
      for (let i = 1; i < this.path.length; i++) {
        const oldA = this.oldPath[i - 1], oldB = this.oldPath[i]
        const a = this.path[i - 1], b = this.path[i]
        if (pointSegmentSquared(this.test, a, b) <= radiusSquared) return true
        if (oldA.distanceToSquared(a) + oldB.distanceToSquared(b) < .000001) continue
        for (let triangle = 0; triangle < 2; triangle++) {
          this.surface.set(oldA, triangle === 0 ? oldB : b, triangle === 0 ? b : a)
          this.surface.closestPointToPoint(this.test, this.tailNearest)
          if (this.tailNearest.distanceToSquared(this.test) <= radiusSquared) return true
        }
      }
    }
    return false
  }

  private fly(t: number, top: number, apex: number, delay = 0, touchdown = 1) {
    this.airborne = t < touchdown
    this.moveTo(smooth(t))
    if (t < apex) {
      const hop = delay ? .25 * smooth(t / delay) : 0
      this.flightLift = mix(hop, top, smooth((t - delay) / (apex - delay)))
    } else {
      this.flightLift = top * (1 - smooth((t - apex) / (touchdown - apex)))
    }
  }

  private flightPose(t: number, apex: number, yaw: number, divePitch = .46) {
    const landing = smooth((t - .86) / .14)
    const drive = Math.sin(Math.PI * smooth(t / (apex + .12)))
    const diving = Math.sin(Math.PI * smooth((t - apex) / (1 - apex)))
    this.pose({
      yaw, pitch: -.32 * drive + divePitch * diving,
      roll: -.13 * diving, crouch: -.27 * landing,
      spread: mix(.95, .38, landing), flap: Math.sin(t * 17) * (.25 + .55 * drive) * (1 - landing),
      tuck: Math.sin(Math.PI * t), brace: landing, tailLift: .18 * drive - .39 * diving,
      tailForce: .48 * (drive - diving), wave: .45 + .52 * diving,
    })
  }

  private moveTo(t: number) {
    this.delta.copy(this.origin).lerp(this.landingPoint, t).sub(this.m).setY(0)
    this.moveEntity(this.m, this.delta, 1, this.monster.data.radius, this.p, this.airborne ? 0 : .44)
  }

  private groundPoint(from: Vector3, yaw: number, distance: number) {
    this.foot.copy(from).addScaledVector(forward(yaw, this.heading), distance)
    this.foot.y = this.arena.height(this.foot.x, this.foot.z)
    return this.foot
  }

  private inSector(from: Vector3, yaw: number, range: number, angle: number) {
    return flatDistance(this.p, from) <= range && Math.abs(wrap(yawTo(from, this.p) - yaw)) <= angle
  }

  private inLane(from: Vector3, yaw: number, range: number, width: number) {
    const d = flatDistance(this.p, from), bearing = wrap(yawTo(from, this.p) - yaw)
    const along = d * Math.cos(bearing)
    return along > 1.2 && along <= range && Math.abs(d * Math.sin(bearing)) <= width
  }

  private horizontalSegment(point: Vector3, from: Vector3, to: Vector3) {
    this.test.copy(point).y = from.y
    this.delta.copy(to).y = from.y
    return pointSegmentSquared(this.test, from, this.delta)
  }

  private openDistance(from: Vector3, yaw: number, max: number, radius = 1.45) {
    const direction = forward(yaw, this.heading)
    for (let d = .35; d < max; d += .35) {
      if (this.arena.blocksGround(from.x + direction.x * d, from.z + direction.z * d, radius)) return d - .35
    }
    return this.arena.blocksGround(from.x + direction.x * max, from.z + direction.z * max, radius) ? Math.max(0, max - .35) : max
  }

  private escapeAvailable(id: 'spiral' | 'spread', yaw: number) {
    if (id === 'spiral') {
      if (this.openDistance(this.m, yaw, 10) < 7 || this.playerEvadeDelay > 1.25) return false
      const clearance = spiralTailWidth + .65
      return [Math.PI / 2, -Math.PI / 2].some(offset => this.openDistance(this.p, yaw + offset, clearance, .52) >= clearance)
    }
    const distance = flatDistance(this.m, this.p)
    const required = Math.max(1, spreadRadius + .9 - distance)
    if (required > this.weapon.walk * (2.05 - this.playerEvadeDelay)) return false
    if (distance >= spreadRadius + .9) return true
    return [0, -.48, .48, -.85, .85].some(offset => {
      const travel = -distance * Math.cos(offset) + Math.sqrt((spreadRadius + .9) ** 2 - (distance * Math.sin(offset)) ** 2)
      return travel <= this.weapon.walk * (2.05 - this.playerEvadeDelay) &&
        this.openDistance(this.p, yaw + offset, travel, .52) >= travel
    })
  }

  private turnTravel(from: number, to: number, side: TurnSide) {
    const facing = wrap(to - from)
    return facing * side > 0 ? facing - side * Math.PI * 2 : facing
  }

  private once(key: number, action: () => void) {
    if (this.events.has(key)) return
    this.events.add(key)
    action()
  }
}
