import type {Vector3} from 'three'
import type {Battle,SecondaryStrike} from '../battle'
import {DosPouBattle} from '../dos-pou/battle'
import {earthPouTuning} from '../dos-pou/config'
import type {HitVolume} from '../flare/combat'
import {forward,yawTo} from '../math'

/** A full Pou encounter. Its escort props are part of its moves, not separate quest targets. */
export class TemplePouSupport extends DosPouBattle {
  private templeHost?:Battle
  bindTempleHost(host:Battle){ this.templeHost=host }
  arrive(spot:Vector3,towards:Vector3) {
    const offset=this.m.clone().sub(spot)
    for(const model of this.sceneModels){
      model.root.position.sub(offset)
      this.arena.resolve(model.root.position,model.data.radius)
    }
    this.bossYaw=yawTo(this.m,towards)
    this.monster.root.rotation.y=this.bossYaw
    this.monster.posePou('signal',0,0,0,0,0)
    for(const [i,escort] of this.sceneModels.slice(1).entries()){
      const p=escort.root.position.copy(this.m)
      p.addScaledVector(forward(this.bossYaw+i*Math.PI/2+Math.PI/4,offset),2.35)
      this.arena.resolve(p,escort.data.radius)
      escort.posePou('idle',0,0,i*.3,0,0)
    }
  }

  /** Let ordinary attacks interrupt the receiver or shield escorts, just as in its solo hunt. */
  hitEscorts(damage:number,volume?:HitVolume,area=false,targets?:Set<object>,spell?:string,ctx?:SecondaryStrike) {
    return super.strikeSecondary(damage,volume,area,targets,spell,ctx)
  }
  protected override bossPartDamage(part:Battle['monster']['parts'][number],damage:number) {
    const h=this.templeHost
    if(!h)return super.bossPartDamage(part,damage)
    const id=h.tachi?'tachi':h.naganotama?'naganotama':h.sniper?'sniper':h.mimic?'mimic':
      h.prankster?'prankster':h.reaper?'reaper':h.flare?'flare':'greatsword'
    const base=earthPouTuning.hunterDamage
    // Its actor drives combat while the Temple host owns the selected hunter.
    return super.bossPartDamage(part,damage*base[id]/base.greatsword)
  }
}
