import type { VirusConfig } from './config'

/** One per hunter. HP costs and low-health thresholds retain the weapon's base HP. */
export class Infection {
  value=0
  peak=0
  level=0
  noticeUntil=0
  lastGain=0
  constructor(readonly config:VirusConfig) {}
  get stage(){return this.config.stages[this.level]}
  cap(base:number){return Math.round(base*(1-this.value*this.config.capLoss)+1e-9)}
  reset(){this.value=this.peak=this.level=this.noticeUntil=this.lastGain=0}
  private set(next:number){
    this.value=Math.min(100,Math.max(0,next))
    this.peak=Math.max(this.peak,this.value)
    while(this.level>0 && this.value+1e-8<this.stage.at)this.level--
    while(this.value+1e-8>=this.config.stages[this.level+1]?.at)this.level++
  }
  expose(amount:number,now:number){
    if(amount<=0||this.value>=100)return
    const old=this.value
    this.set(old+amount)
    this.lastGain=this.value-old
    this.noticeUntil=now+1.15
  }
  cleanse(seconds:number){
    if(!seconds||!this.value)return
    this.set(this.value-seconds*this.config.cleanse)
    if(this.value<1e-8)this.value=0
  }
}
