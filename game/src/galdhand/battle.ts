import { ConeGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { Battle, dodgeTiming } from '../battle'
import { heianDuoDamage } from '../emperor-mr4/heian-duo-config'
import { GanmelWarnings } from '../ganmel/warnings'
import { clamp, flatDistance, forward, smooth, wrap, yawTo } from '../math'
import { attackVoice, galdhandVoice } from './voice'
import { earthGaldhand, earthGaldhandTuning, hasEmergencyGaldhandProfile, mr4HeianGaldhand, moves, trap, type MoveId } from './config'

const purple = 0xc67bff
const red = 0xff5544
const amber = 0xffa44f
const clawGeometry = new ConeGeometry(.34,1.28,5)
const clawMaterial = new MeshStandardMaterial({ color: 0x211336, emissive: 0x6d22a7, emissiveIntensity: .35 })
const downTime = 3

type AttackRun = {
  id: MoveId
  start: number
  hit: number
  voice: number
}

export class GaldhandBattle extends Battle {
  onRecordedOpening(available:boolean) { this.setRecordedVoices(true,available) }
  readonly effects = new Group()
  private readonly warning = new GanmelWarnings()
  private readonly secondLane = new GanmelWarnings()
  private readonly curseWarning = new GanmelWarnings()
  private readonly claws = new Group()
  private readonly thrust = new Mesh(clawGeometry,clawMaterial)
  private readonly thrustTip = new Vector3()
  private readonly up = new Vector3(0,1,0)
  private readonly origin = new Vector3()
  private readonly sideOrigin = new Vector3()
  private readonly laneDirection = new Vector3()
  private readonly side = new Vector3()
  private readonly curse = new Vector3()
  private readonly rollStart = new Vector3()
  private active?: AttackRun
  private lastMove?: MoveId
  private readyAt = .9
  private downAt = -Infinity
  private specialUsed = false
  private charge = 0
  private cracks = 0
  private cursePending = false
  private curseAt = -Infinity
  private curseHit = false
  private purpleReadyAt = 0
  private voiceEnabled = false
  private introSpoken = false
  private defeatSpoken = false
  private get heianDuo() { return this.monster.data.id===mr4HeianGaldhand.id }

  // The main hunt announces the opening line separately from attack voices.
  setRecordedVoices(enabled: boolean, introAlreadyPlayed = false) {
    this.voiceEnabled = enabled
    this.introSpoken = introAlreadyPlayed
  }

  constructor(...args: ConstructorParameters<typeof Battle>) {
    super(...args)
    for (let i=0; i<3; i++) {
      const claw = new Mesh(clawGeometry,clawMaterial)
      claw.position.set((i-1)*.44,.44 + (i===1 ? .10 : 0),i===1 ? .13 : -.12)
      claw.rotation.z = (1-i)*.37
      this.claws.add(claw)
    }
    this.effects.add(this.warning.root,this.secondLane.root,this.curseWarning.root,this.claws,this.thrust)
    this.monster.groundHeight = this.arena.height
    this.reset()
  }

  override reset() {
    super.reset()
    if (!this.effects) return
    this.active = undefined
    this.introSpoken = this.defeatSpoken = false
    this.lastMove = undefined
    this.readyAt = .9
    this.downAt = -Infinity
    this.specialUsed = false
    this.charge = this.cracks = this.purpleReadyAt = 0
    this.cursePending = false
    this.curseAt = -Infinity
    this.curseHit = false
    this.clearEffects()
    this.poseIdle()
  }

  override get statusNotice() {
    const notices = []
    if (this.charge) notices.push(this.charge === 2 ? '黒爪発光 2/2 · 二連突き' : '黒爪発光 1/2')
    if (this.cracks === 1) notices.push('紫晶のひび 1/2')
    return notices.join(' · ')
  }

  protected override get movementPenalty() {
    return this.curseHit && this.elapsed < this.curseAt+trap.linger && flatDistance(this.p,this.curse) < trap.radius ? trap.speed : 1
  }
  get curseMovementScale() { return this.movementPenalty }

  protected override canInterruptBoss() { return false }

  protected override get soloImpactTuningId() {
    return hasEmergencyGaldhandProfile(this.monster.data)?earthGaldhand.id:super.soloImpactTuningId
  }

  protected override bossPartDamage(part: Battle['monster']['parts'][number], damage: number) {
    const weak=this.elapsed<this.downAt+downTime&&part.config.bone==='GaldhandCrystal'?1.4:1
    if(!hasEmergencyGaldhandProfile(this.monster.data)) return weak===1?damage:Math.round(damage*weak)
    const id=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    const adjusted=Math.round(damage*weak*earthGaldhandTuning.hunterDamage[id])
    // Keep the strongest shot below full boss HP while compensating for this fight's short openings.
    return this.sniper?Math.min(adjusted,earthGaldhandTuning.sniperHitCap):adjusted
  }

  protected override onDodge() {
    this.rollStart.copy(this.p)
  }

  override update(...args: Parameters<Battle['update']>) {
    super.update(...args)
    this.afterOpponentStep()
  }

  protected override afterOpponentStep() {
    if (this.outcome) this.clearEffects()
    if (this.outcome === 'victory' && this.voiceEnabled && !this.defeatSpoken) {
      this.defeatSpoken = true
      this.fx.sound(galdhandVoice.defeat, this.m)
    }
  }

  protected override animateBossDefeat() {
    const progress = smooth(this.outcomeTime/.76)
    this.monster.poseGaldhand({ bank: 1.48*progress, pitch: -.36*progress, lift: .05*(1-progress) })
  }

  protected override updateBoss(dt: number) {
    if (this.outcome) return
    if (this.voiceEnabled && !this.introSpoken) {
      this.introSpoken = true
      this.fx.sound(galdhandVoice.intro, this.m)
    }
    this.updateCurse()
    if (this.outcome) return
    if (this.elapsed < this.downAt+downTime) {
      const settle = smooth((this.elapsed-this.downAt)/.21)
      this.monster.poseGaldhand({ pitch: -.37*settle, bank: 1.42*settle, lift: .035 })
      return
    }
    if (this.cracks === 2) {
      this.cracks = 0
      this.setBoss('idle')
      this.callout = ''
    }
    if (this.active) this.runAttack(this.active)
    else this.decide(dt)
  }

  private poseIdle() {
    this.monster.poseGaldhand({ pitch: -.12, bank: .045*Math.sin(this.elapsed*2.7), lift: .43+.075*Math.sin(this.elapsed*4.1) })
    this.monster.glowGaldhand(0,this.charge,this.cracks)
  }

  private decide(dt: number) {
    const distance = flatDistance(this.p,this.m)
    const angle = wrap(yawTo(this.m,this.p)-this.bossYaw)
    this.bossYaw += clamp(angle,-6.9*dt,6.9*dt)
    this.monster.root.rotation.y = this.bossYaw
    if (distance>4.1 && (this.elapsed<this.readyAt || distance>10)) {
      forward(this.bossYaw,this.laneDirection)
      this.moveEntity(this.m,this.laneDirection,dt*this.monster.data.speed,this.monster.data.radius,this.p,.44)
    }
    this.poseIdle()
    if (!this.mayStartAttack || this.elapsed<this.readyAt || distance>11 || Math.abs(angle)>.19) return

    const purpleReady = this.elapsed>=this.purpleReadyAt
    const late = this.bossHp/this.monster.data.hp < .45
    let next: MoveId
    if (this.charge === 2) next = 'charged'
    else if (late && !this.specialUsed && purpleReady && distance<6.2) next = 'ultimate'
    else if (distance>4.6) next = 'stake'
    else if (purpleReady && this.lastMove !== 'palm' && (this.cracks || this.charge || this.lastMove !== 'stake' || !late)) next = 'palm'
    else if (this.lastMove === 'stake' || this.guarding && this.lastMove !== 'grab') next = 'grab'
    else next = this.lastMove === 'claws' ? 'stake' : 'claws'

    if (next === 'ultimate') this.specialUsed = true
    this.active = { id: next, start: this.elapsed, hit: 0, voice: 0 }
    this.lastMove = next
    this.setBoss('windup')
    this.aimLane()
    this.showWarning(next,0)
  }

  private aimLane() {
    this.origin.copy(this.m)
    forward(this.bossYaw,this.laneDirection)
    this.side.set(this.laneDirection.z,0,-this.laneDirection.x)
  }

  private strikeTime(id:MoveId,index:number) {
    return moves[id].hits[index].at+(this.heianDuo?.30+index*.11:0)
  }

  private showWarning(id: MoveId, index: number) {
    const hit = moves[id].hits[index]
    const color = 'purple' in hit ? purple : 'unblockable' in hit ? red : amber
    const outer = id === 'ultimate' && index === 0
    if (outer) {
      this.sideOrigin.copy(this.origin).addScaledVector(this.side,-3)
      this.warning.line(this.sideOrigin,this.laneDirection,hit.reach,hit.width,false)
      this.sideOrigin.copy(this.origin).addScaledVector(this.side,3)
      this.secondLane.line(this.sideOrigin,this.laneDirection,hit.reach,hit.width,false)
      this.secondLane.styleLane(color,.35)
    } else {
      this.warning.line(this.origin,this.laneDirection,hit.reach,hit.width,color===red)
      this.secondLane.hide()
    }
    this.warning.styleLane(color,.42)
    this.callout = [moves[id].label,'purple' in hit ? 'ガードで反撃のチャンス' : 'unblockable' in hit ? '横へ回避' : outer ? '中央の切れ目へ' : ''].filter(Boolean).join(' · ')
    this.fx.sound('air-pressure',this.m,.84)
  }

  private runAttack(run: AttackRun) {
    const move = moves[run.id]
    const hit = move.hits[run.hit]
    const elapsed = this.elapsed-run.start
    if (this.voiceEnabled) {
      const cues = attackVoice[run.id]
      while (run.voice < cues.length && elapsed >= cues[run.voice][0]+(this.heianDuo&&cues[run.voice][0]>0?.23:0)) {
        this.fx.sound(galdhandVoice[cues[run.voice++][1]], this.m)
      }
    }
    const lastHit = run.hit>0?this.strikeTime(run.id,run.hit-1):0
    if (!hit) {
      const recovery = elapsed-lastHit
      const planted = run.id==='stake' && recovery<.58
      const release = 1-smooth(recovery/.48)
      this.thrust.visible = planted
      if (planted) {
        const hit = moves.stake.hits[0]
        this.thrust.position.copy(this.origin).addScaledVector(this.laneDirection,hit.reach-.72)
        this.thrust.position.y += .54
        this.thrust.rotation.set(.15,0,.14)
        this.thrust.scale.set(.68,1.12,.68)
      }
      this.monster.poseGaldhand({
        pitch: planted ? 1.23 : 1.12*release-.12*(1-release),
        lift: planted ? .04 : .40*(1-release), bank: planted ? .34 : .18*release,
      })
      this.monster.glowGaldhand(0,this.charge,this.cracks)
      if (recovery>=move.recovery) {
        this.active = undefined
        this.readyAt = this.elapsed+(this.heianDuo?.53:.17)
        this.setBoss('idle')
        this.callout = ''
      }
      return
    }

    const hitAt=this.strikeTime(run.id,run.hit)
    const strike = smooth((elapsed-hitAt+.105)/.105)
    const load = smooth((elapsed-lastHit)/(hitAt-lastHit))
    const sign = run.hit%2 ? -1 : 1
    const signal = 'purple' in hit ? purple : 'unblockable' in hit ? red : 0
    this.monster.glowGaldhand(signal,this.charge,this.cracks)
    const thrusting = run.id==='stake' || run.id==='charged'
    this.thrust.visible = thrusting && strike>0
    if (this.thrust.visible) {
      const reach = 2.1+(hit.reach-2.1)*strike
      this.thrust.position.copy(this.origin).addScaledVector(this.laneDirection,reach*.54)
      this.thrust.position.y += 1.03-.44*strike
      this.thrustTip.copy(this.laneDirection).y = -.15-.22*strike
      this.thrust.quaternion.setFromUnitVectors(this.up,this.thrustTip.normalize())
      this.thrust.scale.set(.86,reach*.62,.86)
    }
    this.monster.poseGaldhand({
      pitch: -.17-.5*load+(run.id==='grab' ? 1.35 : 1.95)*strike,
      bank: (run.id==='claws' ? .78 : run.id==='charged' ? .48 : .14)*sign*(load-1.6*strike),
      lift: .4+.78*load*(1-strike)-.36*strike,
      curl: run.id==='grab' ? -.34+1.05*strike : .08*load,
      sweep: .23*sign*load,
    })
    if (elapsed+1e-8<hitAt) return
    if (run.id==='charged' && run.hit===0) this.charge = 0
    this.impact(run.id,run.hit)
    if (this.outcome || this.active!==run) return

    run.hit++
    if (run.hit<move.hits.length) {
      // The second lane turns once at the start of its own warning and then stays fixed.
      this.bossYaw = yawTo(this.m,this.p)
      this.monster.root.rotation.y = this.bossYaw
      this.aimLane()
      this.showWarning(run.id,run.hit)
    } else {
      this.warning.hide()
      this.secondLane.hide()
      this.setBoss('recovery')
    }
  }

  private impact(id: MoveId, index: number) {
    const hit = moves[id].hits[index]
    const outer = id==='ultimate' && index===0
    const purpleHit = 'purple' in hit
    if (purpleHit) this.purpleReadyAt = this.elapsed+2.1
    this.fx.sound('elastic-slam',this.m,.82)
    this.fx.ring(this.origin,1,outer ? 5.2 : 3.3,.22,purpleHit ? purple : amber,.46)

    const inRange = (point: Vector3) => {
      const x = point.x-this.origin.x, z = point.z-this.origin.z
      const along = x*this.laneDirection.x+z*this.laneDirection.z
      const lateral = Math.abs(x*this.side.x+z*this.side.z)
      return along>=-.18 && along<=hit.reach && Math.abs(lateral-(outer ? 3 : 0))<=hit.width*.5
    }
    const touching = inRange(this.p)
    const evaded = purpleHit && this.playerRolling && (
      touching ? this.playerCollisionImmune : this.playerStateTime<=dodgeTiming.duration && inRange(this.rollStart))
    const result = touching && this.resolvePlayerDamage({
      damage: this.heianDuo?heianDuoDamage.galdhand:hit.damage, knockdown: false, guardDamage: this.heianDuo?Math.min(6,hit.chip):hit.chip,
      fixedImpact:this.heianDuo,unblockable: 'unblockable' in hit,
      lightReaction: { stun: .21, immunity: this.heianDuo?.60:.31 },
    },this.origin,1,1,undefined,moves[id].label)

    if (!purpleHit || this.outcome) return
    if (result === 'guarded') this.rebound()
    else if (!result && evaded) {
      this.charge = Math.min(2,this.charge+1)
      this.cursePending = true
      this.callout = this.charge===2 ? '回避 · 黒爪の呪印 · 次は二連突き' : '回避 · 黒爪の呪印'
    }
  }

  private rebound() {
    this.charge = Math.max(0,this.charge-1)
    this.cracks++
    this.fx.ring(this.origin,.6,3.4,.42,purple)
    this.callout = '反震 · 紫晶にひび'
    if (this.cracks===2) {
      this.downAt = this.elapsed
      this.readyAt = this.downAt+downTime+.2
      this.active = undefined
      this.warning.hide()
      this.secondLane.hide()
      this.setBoss('fall')
      this.callout = '反震ダウン · 手首の紫晶を狙え'
    }
    this.monster.glowGaldhand(0,this.charge,this.cracks)
  }

  private updateCurse() {
    if (this.cursePending && !this.playerRolling) {
      this.cursePending = false
      this.curse.copy(this.p)
      this.curseAt = this.elapsed+trap.delay
      this.curseHit = false
      this.claws.visible = false
      this.curseWarning.circle(this.curse,trap.radius,purple)
      this.fx.ring(this.curse,.12,trap.radius,trap.delay,purple,.92)
    }
    if (this.elapsed<this.curseAt) return

    if (!this.curseHit && Number.isFinite(this.curseAt)) {
      this.curseHit = true
      this.curseWarning.circle(this.curse,trap.radius,0x8458a6)
      this.claws.position.copy(this.curse)
      this.claws.visible = true
      this.fx.burst(this.curse,purple,false,.7)
      this.fx.sound('elastic-slam',this.curse,.6)
      if (flatDistance(this.curse,this.p)<=trap.radius) {
        this.resolvePlayerDamage({ damage: this.heianDuo?heianDuoDamage.galdhand:trap.damage, knockdown: false, guardDamage: trap.chip,
          fixedImpact:this.heianDuo,lightReaction: { stun: 0, immunity: this.heianDuo?.60:.21 } },this.curse,1,1,undefined,'黒爪の呪印')
      }
    }
    if (this.elapsed>=this.curseAt+trap.linger) {
      this.curseAt = -Infinity
      this.curseHit = false
      this.curseWarning.hide()
      this.claws.visible = false
    }
  }

  private clearEffects() {
    this.warning.hide()
    this.secondLane.hide()
    this.curseWarning.hide()
    this.claws.visible = false
    this.thrust.visible = false
    this.monster.glowGaldhand(0,0,0)
  }
}
