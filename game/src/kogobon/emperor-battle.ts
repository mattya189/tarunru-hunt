import type { NormalImpact } from '../mimic/combat'
import { Group, Vector3 } from 'three'
import { Battle } from '../battle'
import { GanmelWarnings } from '../ganmel/warnings'
import { clamp, flatDistance, forward, smooth, wrap, yawTo } from '../math'
import { emperorAttacks as attacks, kogobonVoices } from './emperor-config'
import { EmperorPetals } from './emperor-petals'
import { KogobonTelegraph } from './telegraph'

type AttackId = keyof typeof attacks
interface Impact {
  at: number
  damage: number
  contains: (player: Vector3) => boolean
  warning: { hide(): void }
  shape: NormalImpact['shape']
  source: Vector3
  finish?: () => void
}

export class KogobonEmperorBattle extends Battle {
  readonly warning = new Group()
  private readonly cone = new KogobonTelegraph(this.arena.height)
  private readonly followup = new KogobonTelegraph(this.arena.height)
  private readonly opposite = new KogobonTelegraph(this.arena.height)
  private readonly lanes = Array.from({ length: 4 }, () => new GanmelWarnings())
  private readonly petals = new EmperorPetals()
  private readonly origin = new Vector3()
  private readonly side = new Vector3()
  private readonly destination = new Vector3()
  private readonly heading = new Vector3()
  private readonly sample = new Vector3()
  private id?: AttackId
  private last?: AttackId
  private impacts: Impact[] = []
  private impactIndex = 0
  private duration = 0
  private recovery = 0
  private adaptiveReady = 0
  private chainReady = 0
  private ultimateUsed = false
  private guardTime = 0
  private guardRead = false
  private dodges: number[] = []
  private shots: number[] = []
  private previousCast?: NonNullable<Battle['flare']>['cast']
  private sideLocked = false

  constructor(...args: ConstructorParameters<typeof Battle>) {
    super(...args)
    this.warning.add(this.cone.mesh, this.followup.mesh, this.opposite.mesh, ...this.lanes.map(lane => lane.root), this.petals.root)
  }

  override reset() {
    super.reset()
    this.id = this.last = undefined
    this.impacts = []
    this.dodges = []
    this.shots = []
    this.previousCast = undefined
    this.adaptiveReady = this.chainReady = this.guardTime = 0
    this.ultimateUsed = this.guardRead = false
    this.hideWarnings()
  }

  override get defeatDuration() { return 3 }
  override get rageLabel() { return '皇帝の激昂' }
  protected override canInterruptBoss() { return false }

  override update(...args: Parameters<Battle['update']>) {
    super.update(...args)
    if (this.outcome) this.hideWarnings()
  }

  protected override onDodge(direction: Vector3) {
    const toward = yawTo(this.m, this.p)
    const sideways = Math.abs(direction.x * Math.cos(toward) - direction.z * Math.sin(toward))
    if (flatDistance(this.m, this.p) <= 6 && sideways >= .69) this.dodges.push(this.elapsed)
  }

  private hideWarnings() {
    this.cone?.hide()
    this.followup?.hide()
    this.opposite?.hide()
    this.lanes?.forEach(lane => lane.hide())
    this.petals?.hide()
  }

  private readPlayer(dt: number, distance: number) {
    const cutoff = this.elapsed - 7
    while (this.dodges.length && this.dodges[0] < cutoff) this.dodges.shift()
    while (this.shots.length && this.shots[0] < cutoff) this.shots.shift()
    const frontal = Math.abs(wrap(yawTo(this.m, this.p) - this.bossYaw)) < Math.PI / 3
    this.guardTime = this.guarding && frontal && distance <= 6
      ? Math.min(2, this.guardTime + dt) : Math.max(0, this.guardTime - 2 * dt)
    this.guardRead = this.guardTime >= .46
    const cast = this.flare?.cast
    if (cast && cast !== this.previousCast && cast.clip === 'EnergyShot' && distance >= 4.5) this.shots.push(this.elapsed)
    this.previousCast = cast
  }

  private choose(distance: number, chaining = false): AttackId | undefined {
    if (!this.ultimateUsed && this.bossHp <= this.monster.data.hp * .35) return 'ultimate'
    if (this.elapsed >= this.adaptiveReady) {
      if (distance <= 4.8 && this.dodges.length >= 2) return 'tide'
      if (distance <= 5.7 && this.guardRead) return 'crush'
      if (!chaining && distance >= 4.5 && distance <= 9 && this.shots.length >= 2) return 'feint'
    }
    if (chaining) {
      if (distance > 4.8) return
      return this.guardRead || this.last === 'tide' ? 'crush' : 'tide'
    }
    if (distance <= 3.1 && this.last !== 'slam') return 'slam'
    if (distance <= 5.5 && this.last !== 'scream') return 'scream'
    if (distance >= 3.7 && distance <= 9 && this.last !== 'jump') return 'jump'
    if (distance >= 4.5 && distance <= 8 && this.last !== 'feint' && this.elapsed >= this.adaptiveReady) return 'feint'
    if (distance <= 3.1) return 'slam'
  }

  protected override updateBoss(dt: number) {
    const distance = flatDistance(this.m, this.p)
    this.readPlayer(dt, distance)
    if (!this.rage && this.bossHp <= this.monster.data.hp * .5) {
      this.rage = true
      this.monster.setEnraged(true)
    }
    if (this.id) {
      this.advance(this.id, dt)
      return
    }

    const next = this.choose(distance)
    if (next) {
      this.begin(next)
      return
    }
    if (this.bossState !== 'approach') this.setBoss('approach')
    const yaw = yawTo(this.m, this.p)
    this.face(this.bossYaw + clamp(wrap(yaw - this.bossYaw), -dt * 5.4, dt * 5.4))
    this.moveEntity(this.m, forward(yaw, this.heading), dt * this.monster.data.speed,
      this.monster.data.radius, this.p, .44)
    this.monster.animate('walk', dt)
  }

  private face(yaw: number) {
    this.bossYaw = yaw
    this.monster.root.rotation.y = yaw
  }

  private begin(id: AttackId) {
    const attack = attacks[id]
    this.id = id
    this.impactIndex = 0
    this.impacts = []
    this.sideLocked = false
    this.origin.copy(this.m)
    this.face(yawTo(this.m, this.p))
    this.recovery = attack.recovery
    this.setBoss('windup')
    this.callout = attack.label + ' · ' + attack.hint

    if (id === 'tide' || id === 'crush' || id === 'feint') {
      this.adaptiveReady = this.elapsed + 8
      if (id === 'tide') this.dodges.length = 0
      if (id === 'crush') this.guardTime = 0
      if (id === 'feint') this.shots.length = 0
    }

    const yaw = this.bossYaw
    if (id === 'tide') {
      this.duration = 1.14
      this.sector(this.cone, this.origin, yaw, 4.8, 1.04, .18, 52)
      this.sector(this.followup, this.origin, yaw + Math.PI / 2, 5.4, .49, .91, 26)
      this.sector(this.opposite, this.origin, yaw - Math.PI / 2, 5.4, .49, .91, 26)
      this.followup.hide()
      this.opposite.hide()
      this.fx.burst(this.origin, 0xffc383, false)
    } else if (id === 'crush') {
      this.duration = 1.12
      this.sector(this.cone, this.origin, yaw, 5.7, .68, .17, 24)
      this.destination.copy(this.origin).addScaledVector(forward(yaw, this.heading), 2.35)
      this.arena.resolve(this.destination, this.monster.data.radius)
      this.sector(this.followup, this.destination, yaw, 3.3, .88, .97, 54)
      this.followup.hide()
    } else if (id === 'feint') {
      this.duration = .52
      this.pickSide()
    } else if (id === 'ultimate') {
      this.ultimateUsed = true
      this.duration = 3.08
      this.planUltimate()
    } else if ('duration' in attack) {
      this.duration = attack.duration / 1.15
      this.recovery *= .9
      this.destination.copy(id === 'jump' ? this.p : this.origin)
      if (id === 'jump') this.arena.resolve(this.destination, this.monster.data.radius)
      this.sector(this.cone, this.destination, yaw, attack.radius, attack.halfAngle,
        attack.impact / 1.15, id === 'scream' ? 23 : 51)
    }
    this.monster.animate(attack.charge, 0, 0)
  }

  private pickSide() {
    forward(this.bossYaw + Math.PI / 2, this.heading)
    this.side.copy(this.origin).addScaledVector(this.heading, 2.4)
    this.arena.resolve(this.side, this.monster.data.radius)
    this.sample.copy(this.origin).addScaledVector(this.heading, -2.4)
    this.arena.resolve(this.sample, this.monster.data.radius)
    if (flatDistance(this.side, this.origin) < flatDistance(this.sample, this.origin)) this.side.copy(this.sample)
  }

  private sector(warning: KogobonTelegraph, center: Vector3, yaw: number, radius: number, angle: number, at: number, damage: number) {
    const source = center.clone()
    warning.show(source, yaw, radius, angle)
    this.impacts.push({ at, damage, warning, source,
      shape:angle===Math.PI?{kind:'circle',radius,distance:flatDistance(source,this.m)}:{kind:'arc',range:radius,halfAngle:angle},
      contains: player => {
      const distance = flatDistance(source, player)
      return distance <= radius && (distance < .01 || Math.abs(wrap(yawTo(source, player) - yaw)) <= angle)
    }, finish: () => this.fx.ring(source, .35, radius, .30, 0xffbd97) })
  }

  private line(warning: GanmelWarnings, start: Vector3, direction: Vector3, length: number, width: number, at: number, damage: number, color = 0xffe1dd) {
    const source = start.clone()
    const { x, z } = direction
    warning.line(source, direction, length, width, false)
    warning.styleLane(color, .23)
    this.impacts.push({ at, damage, warning, source,shape:{kind:'line',range:length,halfWidth:width/2},contains: player => {
      const dx = player.x - source.x, dz = player.z - source.z
      const along = dx * x + dz * z
      return along >= 0 && along <= length && Math.abs(dx * z - dz * x) <= width / 2
    } })
  }

  private planUltimate() {
    const radius = this.arena.data.radius
    const center = clamp(this.p.x, -radius + 8, radius - 8)
    const sign = this.p.x > 0 ? -1 : 1
    const x = [center, center - sign * 3.8, center + sign * 3.8, center + sign * 5.4]
    const width = [3.8, 3.8, 3.8, 7]
    const time = [.22, 1.06, 1.89, 2.88]
    for (let i = 0; i < 4; i++) {
      const color = i === 3 ? 0xff8f9b : 0xffe5ef
      this.line(this.lanes[i], new Vector3(x[i], 0, -radius), new Vector3(0, 0, 1),
        radius * 2, width[i], time[i], i === 3 ? 55 : 24, color)
      this.lanes[i].styleLane(color, i === 0 ? .59 : .18)
    }
  }

  private advance(id: AttackId, dt: number) {
    const attack = attacks[id]
    if (this.bossState === 'windup') {
      const windup = 'duration' in attack ? .64 : attack.windup
      const t = clamp(this.bt / windup, 0, 1)
      if (id === 'feint') {
        this.m.lerpVectors(this.origin, this.side, smooth(t / .52))
        if (t >= .52 && !this.sideLocked) this.lockRush()
      }
      this.cone.pulse(t)
      if (id === 'ultimate') this.petals.show(this.origin, this.bt, .8 * t)
      this.monster.animate(attack.charge, dt, t)
      if (t >= 1) {
        this.setBoss('attack')
        const voice = id === 'scream' || id === 'slam' || id === 'jump' ? kogobonVoices[id] :
          id === 'ultimate' ? kogobonVoices.jump : id === 'crush' ? kogobonVoices.scream : kogobonVoices.slam
        this.fx.sound(voice, this.m)
      }
      return
    }

    if (this.bossState === 'attack') {
      const t = clamp(this.bt / this.duration, 0, 1)
      if (id === 'jump' || id === 'feint') this.m.lerpVectors(this.origin, this.destination, smooth(t))
      if (id === 'crush') this.m.lerpVectors(this.origin, this.destination, smooth((this.bt - .35) / .62))
      this.m.y = this.arena.height(this.m.x, this.m.z)
      this.monster.animate(attack.action, dt, t)
      if (id === 'ultimate') this.petals.show(this.origin, attack.windup + this.bt, .8 * (1 - t))
      while (this.impactIndex < this.impacts.length && this.bt + 1e-6 >= this.impacts[this.impactIndex].at && !this.outcome) {
        this.resolve(this.impacts[this.impactIndex++], attack.label)
        if (this.impactIndex === 1 && (id === 'tide' || id === 'crush')) this.revealFollowup(id)
        if (id === 'ultimate') this.lanes[this.impactIndex - 1].root.visible = true
      }
      if (id === 'ultimate' && this.impactIndex > 0) {
        const waveIndex = this.impactIndex - 1
        const flash = clamp(1 - (this.bt - this.impacts[waveIndex].at) / .17, 0, 1)
        if (flash > 0) this.lanes[waveIndex].styleLane(0xffecee, .86 * flash)
        else this.lanes[waveIndex].hide()
        if (this.impactIndex < 4) this.lanes[this.impactIndex].styleLane(this.impactIndex === 3 ? 0xff8f9b : 0xffe5ef, .58)
      }
      if (t >= 1 && !this.outcome) this.finishAttack(id)
      return
    }

    const t = clamp(this.bt / this.recovery, 0, 1)
    this.monster.animate(id === 'ultimate' ? 'kogobonExhausted' : id === 'feint' ? 'emperorRest' : 'kogobonRecovery', dt, t)
    if (t >= 1) {
      this.id = undefined
      this.callout = ''
      this.setBoss('idle')
    }
  }

  private finishAttack(id: AttackId) {
    this.last = id
    this.setBoss('recovery')
    this.hideWarnings()
    this.callout = '攻撃後の隙'
    const basic = id === 'slam' || id === 'jump' || id === 'scream'
    if (basic && this.rage && this.elapsed >= this.chainReady && this.elapsed >= this.adaptiveReady) {
      const distance = flatDistance(this.m, this.p)
      const next = distance < 4.8 ? this.choose(distance, true) : undefined
      if (next) {
        this.chainReady = this.elapsed + 9
        this.begin(next)
      }
    }
  }

  private revealFollowup(id: 'tide' | 'crush') {
    const yaw = this.bossYaw
    if (id === 'tide') {
      this.followup.show(this.origin, yaw + Math.PI / 2, 5.4, .49)
      this.opposite.show(this.origin, yaw - Math.PI / 2, 5.4, .49)
      this.followup.mesh.material.color.setHex(0xffede4)
      this.opposite.mesh.material.color.setHex(0xffede4)
      this.fx.burst(this.origin, 0xffc383, false)
    } else {
      this.followup.show(this.destination, yaw, 3.3, .88)
      this.followup.mesh.material.color.setHex(0xff783e)
    }
  }

  private lockRush() {
    this.sideLocked = true
    this.origin.copy(this.side)
    this.face(yawTo(this.origin, this.p))
    const direction = forward(this.bossYaw, this.heading)
    this.destination.copy(this.origin).addScaledVector(direction, Math.min(10, flatDistance(this.origin, this.p) + 1.45))
    this.arena.resolve(this.destination, this.monster.data.radius)
    direction.subVectors(this.destination, this.origin).setY(0).normalize()
    this.face(Math.atan2(direction.x, direction.z))
    this.line(this.lanes[0], this.origin, direction, flatDistance(this.origin, this.destination), 2.5, .39, 53)
    this.fx.burst(this.origin, 0xffc383, false)
  }

  private resolve(impact: Impact, label: string) {
    impact.warning.hide()
    impact.finish?.()
    this.fx.sound('emperor-impact', this.m)
    this.fx.burst(this.m, this.id === 'ultimate' ? 0xffadcf : 0xffc28a, impact.damage >= 50)
    if (impact.contains(this.p)) {
      const source = this.id === 'ultimate' ? this.m : impact.source
      const facingSource = flatDistance(source, this.p) < .01
        ? this.sample.copy(source).add(forward(this.bossYaw + Math.PI, this.heading)) : source
      this.damagePlayer({ damage: Math.ceil(this.weapon.hp * impact.damage / 100), knockdown: false },
        facingSource, 1, 1, { push: .25 }, label,
        this.id && this.id!=='ultimate'?{name:label,windup:impact.at,shape:impact.shape}:undefined)
    }
  }
}
