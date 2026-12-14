import { Vector3 } from 'three'
import { Battle } from '../battle'
import { clamp, flatDistance, forward, smooth, wrap, yawTo } from '../math'
import { KogobonPractice } from './practice'
import { tutorialId, attacks, exhaustedTime, jumpRange, type KogobonAttack } from './config'
import { fundamentals, usesKogobonFundamentals } from './fundamentals'
import { KogobonTelegraph } from './telegraph'

const attackVoices = {
  scream: 'kogobon-voice-1',
  slam: 'kogobon-voice-2',
  jump: 'kogobon-voice-3',
} as const

export class KogobonBattle extends Battle {
  private readonly telegraph = new KogobonTelegraph(this.arena.height)
  readonly warning = this.telegraph.mesh
  private readonly origin = new Vector3()
  private readonly impactCenter = new Vector3()
  private readonly ground = new Vector3()
  private readonly heading = new Vector3()
  protected attackId: KogobonAttack | undefined
  private last: KogobonAttack | undefined
  private completed = 0
  private resolved = false
  private setupAge=0
  private readonly landingCheck=new Vector3()
  private readonly setup=new Vector3()
  private get lesson() { return usesKogobonFundamentals(this.monster.data) }

  declare practice?:KogobonPractice

  protected override onDodge(direction:Vector3) {
    super.onDodge(direction)
    if(this.attackId && !this.resolved)this.practice?.dodge()
  }

  protected clearKogobonCycle() {
    this.attackId = this.last = undefined
    this.completed = this.setupAge = 0
    this.resolved = false
    this.telegraph?.hide()
  }

  override reset() {
    super.reset()
    this.clearKogobonCycle()
    this.practice=this.monster.data.id===tutorialId?new KogobonPractice(this.p.clone()):undefined
  }

  override get defeatDuration() { return 3 }

  protected override canInterruptBoss() { return false }

  override update(...args: Parameters<Battle['update']>) {
    super.update(...args)
    if (this.outcome) this.telegraph.hide()
  }

  protected override afterOpponentStep() { if(this.outcome) this.telegraph.hide() }

  protected override updateBoss(dt: number) {
    const practice=this.practice
    if(practice) {
      practice.update(this.elapsed,this.p,this.bossHp<this.monster.data.hp)
      if(practice.waiting) {
        this.monster.animate('idle',dt)
        return
      }
    }
    if (this.attackId) {
      this.updateAttack(dt, this.attackId)
      return
    }

    const distance = flatDistance(this.m, this.p)
    const yaw = yawTo(this.m, this.p)
    if(this.lesson && this.mayStartAttack && this.completed>0 && this.completed<3)this.setupAge+=dt
    const teachingSlam=this.lesson && this.completed===1 && this.setupAge<2.4
    const teachingJump=!practice && this.lesson && this.completed===2 && this.last==='slam' && this.setupAge<1.65
    const jumpReady=this.lesson && distance>=4.4 && distance<=jumpRange && this.hasJumpRoute(yaw)
    const next = !this.mayStartAttack ? undefined
      : practice?.drill ? distance<=attacks[practice.drill].radius ? practice.drill : undefined
      : teachingSlam ? distance<=3.1 ? 'slam' : undefined
      : teachingJump ? jumpReady ? 'jump' : undefined
      : this.chooseKogobonAttack(distance)
    if(teachingJump && distance<4.4 && this.mayStartAttack && this.trySetUpJump(yaw,dt))return
    if (next) {
      this.bossYaw = yaw
      this.monster.root.rotation.y = yaw
      this.beginKogobonAttack(next)
      this.monster.animate(attacks[next].charge, dt, 0)
      return
    }

    if (this.bossState !== 'approach') this.setBoss('approach')
    this.bossYaw += clamp(wrap(yaw - this.bossYaw), -dt * this.monster.data.ai.turnSpeed, dt * this.monster.data.ai.turnSpeed)
    this.monster.root.rotation.y = this.bossYaw
    this.moveEntity(this.m, forward(yaw, this.heading), dt * this.monster.data.speed,
      this.monster.data.radius, this.p, .44)
    this.monster.animate('walk', dt)
  }

  private chooseKogobonAttack(distance: number): KogobonAttack | undefined {
    if (!this.last) return distance <= attacks.scream.radius ? 'scream' : undefined
    if (distance <= attacks.slam.radius && this.last !== 'slam') return 'slam'
    if (distance <= attacks.scream.radius && this.last !== 'scream') return 'scream'
    if (distance >= 4.5 && distance <= jumpRange && this.last !== 'jump'
      && (!this.lesson || this.hasJumpRoute(yawTo(this.m,this.p)))) return 'jump'
    return undefined
  }

  private trySetUpJump(yaw:number,dt:number) {
    for(const angle of [Math.PI,Math.PI*.75,-Math.PI*.75]) {
      const heading=forward(yaw+angle,this.heading)
      this.setup.copy(this.m).addScaledVector(heading,.75)
      if(this.arena.blocksGround(this.setup.x,this.setup.z,this.monster.data.radius+.12))continue
      this.bossYaw=yaw
      this.monster.root.rotation.y=yaw
      if(this.bossState!=='approach')this.setBoss('approach')
      this.callout='跳び込む構え'
      this.moveEntity(this.m,heading,Math.min(4.6,this.monster.data.speed*1.25)*dt,this.monster.data.radius,this.p,.44)
      this.monster.animate('walk',dt)
      return true
    }
    this.setupAge=Infinity
    return false
  }

  private hasJumpRoute(yaw:number) {
    const radius=this.monster.data.radius
    this.landingCheck.copy(this.p)
    this.arena.resolve(this.landingCheck,radius)
    if(this.arena.blocksGround(this.landingCheck.x,this.landingCheck.z,radius))return false
    const distance=flatDistance(this.m,this.landingCheck)
    if(distance<4 || distance>jumpRange+.1)return false
    // Jump must not travel through architecture; verify both the hop and an on-foot exit.
    for(let i=1;i<=10;i++) {
      this.setup.lerpVectors(this.m,this.landingCheck,i/10)
      if(this.arena.blocksGround(this.setup.x,this.setup.z,radius*.88))return false
    }
    const escape=attacks.jump.radius+.52+flatDistance(this.p,this.landingCheck)
    if(escape>4.5)return false
    return [Math.PI*.5,-Math.PI*.5,Math.PI*.28,-Math.PI*.28,0].some(turn=>{
      const heading=forward(yaw+turn,this.heading)
      for(let i=1;i<=10;i++){
        this.setup.copy(this.p).addScaledVector(heading,escape*i/10)
        if(this.arena.blocksGround(this.setup.x,this.setup.z,.46))return false
      }
      return flatDistance(this.setup,this.landingCheck)>attacks.jump.radius+.20
    })
  }

  private beginKogobonAttack(id: KogobonAttack) {
    const attack = attacks[id]
    this.practice?.begin()
    this.attackId = id
    this.resolved = false
    this.origin.copy(this.m)
    this.impactCenter.copy(id === 'jump' ? this.p : this.origin)
    if (id === 'jump') this.arena.resolve(this.impactCenter, this.monster.data.radius)
    this.setupAge=0
    this.telegraph.show(this.impactCenter, this.bossYaw, attack.radius, attack.halfAngle,
      this.lesson ? id : undefined)
    this.setBoss('windup')
    this.callout = attack.label + ' · ' + (this.lesson ? fundamentals[id].hint : attack.hint)
  }

  protected updateAttack(dt: number, id: KogobonAttack) {
    const attack = attacks[id]
    if (this.bossState === 'windup') {
      const progress = clamp(this.bt / (this.lesson ? fundamentals[id].windup : attack.windup), 0, 1)
      this.telegraph.pulse(progress)
      if(id==='scream' && this.practice && fundamentals[id].windup-this.bt+attack.impact<=this.justGuardWindow)this.practice.signal()
      this.monster.animate(attack.charge, dt, progress)
      if (progress >= 1 - 1e-6) {
        this.setBoss('attack')
        if(!this.lesson || id!=='scream')this.fx.sound(attackVoices[id], this.m)
        if(this.lesson && id==='jump')this.fx.burst(this.m,0xb8a38a,false,.45)
      }
      return
    }

    if (this.bossState === 'attack') {
      const progress = clamp(this.bt / attack.duration, 0, 1)
      if(!this.resolved && id==='scream' && this.practice && attack.impact-this.bt<=this.justGuardWindow)this.practice.signal()
      if (id === 'jump') {
        const travel=this.lesson ? smooth(clamp((progress-.045)/.955,0,1)) : smooth(progress)
        this.m.lerpVectors(this.origin, this.impactCenter, travel)
        this.m.y = this.arena.height(this.m.x, this.m.z)
      }
      this.monster.animate(attack.action, dt, progress)
      if (!this.resolved && this.bt + 1e-6 >= attack.impact) {
        this.resolved = true
        this.telegraph.hide()
        this.resolveImpact(id)
      }
      if (this.bt + 1e-6 >= attack.duration && !this.outcome) {
        this.completed++
        this.setBoss('recovery')
        this.callout = this.completed % 3 === 0 ? (this.lesson ? '息切れ · 大きな反撃のチャンス' : '息切れ · 反撃のチャンス')
          : this.lesson ? '攻撃後の隙 · 短く反撃' : '攻撃後の隙'
      }
      return
    }

    const exhausted = this.completed % 3 === 0
    const duration = exhausted ? exhaustedTime : attack.recovery
    this.monster.animate(exhausted ? 'kogobonExhausted' : 'kogobonRecovery', dt, clamp(this.bt / duration, 0, 1))
    if (this.bt + 1e-6 >= duration) {
      this.last = id
      this.attackId = undefined
      this.callout = ''
      this.setBoss('idle')
    }
  }

  private resolveImpact(id: KogobonAttack) {
    const attack = attacks[id]
    const distance = flatDistance(this.impactCenter, this.p)
    const angle = Math.abs(wrap(yawTo(this.impactCenter, this.p) - this.bossYaw))
    this.fx.sound(id === 'scream' ? 'air-pressure' : 'elastic-slam', this.impactCenter, id === 'jump' ? 1 : .88)
    if (id !== 'scream') this.fx.ring(this.impactCenter, .45, attack.radius, .36, 0xffa263)
    if(this.lesson) {
      if(id==='scream') {
        this.fx.sound(attackVoices.scream,this.m)
        this.ground.copy(this.m).addScaledVector(forward(this.bossYaw,this.heading),.85)
        this.ground.y+=1.1
        this.fx.burst(this.ground,0xf2dfc2,false,.39)
      } else {
        this.fx.burst(this.impactCenter,id==='slam'?0xb7a08a:0xd3b083,true,id==='slam'?.65:.78)
        this.fx.shake=Math.max(this.fx.shake,id==='slam'?.049:.065)
      }
    }
    if (distance > attack.radius || distance > .01 && angle > attack.halfAngle) {
      this.practice?.impact(this.elapsed,false)
      return
    }

    // Direct landings still push the player away from the boss.
    const source = distance < .01
      ? this.ground.copy(this.impactCenter).add(forward(this.bossYaw + Math.PI, this.heading))
      : this.impactCenter
    const precise=this.playerJustGuarding
    const result=this.resolvePlayerDamage(
      { damage: this.practice?.drill ? 8 : this.lesson ? fundamentals[id].damage : Math.round(this.weapon.hp * attack.damagePercent / 100),
        knockdown: false, ...(this.lesson?{soloImpact:'fixed' as const}:{}) },
      source, 1, 1, { push: attack.push }, this.lesson ? attack.label : undefined,
    )
    this.practice?.impact(this.elapsed,result,precise)
  }
}
