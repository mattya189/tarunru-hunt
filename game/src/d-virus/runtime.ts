import { between,type VirusConfig } from './config'

/** Shared by all attackers. Times are measured on Battle.elapsed, including the
 * last fraction of a suppression tick, never on the rendering or wall clock. */
export class Virus {
  latent=0
  suppressedUntil=0
  activeSince=0
  nextCore=0
  coreUntil=0
  now=0
  notice=''
  noticeUntil=0
  // One-step transitions for presentation. The clock advances once per monster.
  opened=false
  reactivated=false
  warning=false
  breaks=0
  collapses=0
  constructor(readonly config:VirusConfig){this.reset()}
  get suppressed(){return this.suppressedUntil>this.now}
  get remaining(){return this.suppressed?this.suppressedUntil-this.now:this.activeSince+this.config.ultimate.cycle-this.now}
  get charging(){return !this.suppressed && this.remaining<=this.config.ultimate.wind+1e-8}
  get core(){return !this.suppressed && (this.charging || this.coreUntil>this.now)}
  get preview(){return !this.suppressed&&!this.core && Math.min(this.nextCore-this.now,this.remaining-this.config.ultimate.wind)<=this.config.preview}
  reset(){
    this.breaks=this.collapses=this.now=this.noticeUntil=0
    this.opened=this.reactivated=this.warning=false
    this.notice=''
    this.activate(0)
  }
  private activate(at:number){
    this.latent=this.config.latent
    this.suppressedUntil=this.coreUntil=0
    this.activeSince=at
    this.nextCore=at+between(this.config.first)
  }
  announce(text:string,seconds=1.5){this.notice=text;this.noticeUntil=this.now+seconds}
  advance(now:number){
    const start=this.now,previous=this.remaining,wasCore=this.core,wasSuppressed=this.suppressed
    this.now=now
    const healing=Math.max(0,Math.min(now,this.suppressedUntil)-start)
    if(this.suppressedUntil && now+1e-8>=this.suppressedUntil){
      this.activate(this.suppressedUntil)
      this.announce('Dウイルス再活性化')
    }
    if(!this.suppressed && now>=this.nextCore && !this.charging){
      this.coreUntil=this.nextCore+this.config.visible
      this.nextCore+=between(this.config.interval)
    }
    this.opened=!wasCore && this.core
    this.reactivated=wasSuppressed && !this.suppressed
    this.warning=!this.suppressed && previous>5+1e-8 && this.remaining<=5+1e-8
    if(this.opened)this.announce('D核出現！ 攻撃のチャンス')
    if(!this.suppressed && !this.charging && previous>10+1e-8 && this.remaining<=10+1e-8){
      this.announce((this.opened?'D核出現！ 攻撃のチャンス · ':'')+'臨界警告 · 大崩壊まで10秒',2)
    }
    return healing
  }
  /** Both channels use the same pre-core damage. Keep fractional latent damage. */
  strike(damage:number){
    if(this.suppressed)return Math.max(1,Math.round(damage))
    const core=this.core,c=this.config
    this.latent-=damage*(core?c.coreDrain:c.normalDrain)
    if(this.latent<=1e-8){
      this.latent=this.coreUntil=0
      this.suppressedUntil=this.now+c.suppression
      this.nextCore=Infinity
      this.breaks++
      this.announce('Dウイルス抑制成功',2)
    }
    return Math.max(1,Math.round(damage*(core?c.corePower:1)))
  }
  collapse(){
    this.collapses++
    this.activeSince+=this.config.ultimate.cycle
    this.coreUntil=0
    if(this.nextCore<=this.now)this.nextCore=this.now+between(this.config.first)
  }
}
