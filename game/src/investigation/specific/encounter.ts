import { Group, LineBasicMaterial, BufferGeometry, LineLoop, Vector3 } from 'three'
import { cueForActor, SPECIFIC_ANOMALIES } from '../data/anomalies/monster-specific'
import type { SpecificAnomaly } from '../data/anomalies/monster-specific'
import type { Battle } from '../../battle'

import { clampAnomalyLevel } from '../common-anomalies/registry'

// Explicit revisions: editing a definition requires re-certifying its combat handler.
export const implemented = new Set([
  'specific-makua-penguin-pride-salvo@1', 'specific-makua-penguin-icicle-key@1', 'specific-makua-penguin-pride-break@1',
  'specific-mascute-orbit-shot@1', 'specific-mascute-split-feed@1', 'specific-mascute-royal-knuckle@1',
  'specific-momimomi-g-leaf-order@1', 'specific-momimomi-g-marked-waypoints@1', 'specific-momimomi-g-true-rustle@1',
])
export const candidates = SPECIFIC_ANOMALIES.filter(a => implemented.has(a.id+'@'+a.revision))
export function intensity(level: string, rank: number) {
  return .8 * (clampAnomalyLevel(level)-1)/999 + .2 * (rank-1)/2
}

export function specificModifiers(level:string,rank:number,tier:number){
  const strength=intensity(level,rank)
  return {monsterHealth:1.08+.04*tier+.08*strength,monsterAttack:1.12+.05*tier+.10*strength}
}

/** Distances in metres, times in simulation seconds. The inner refuge never closes. */
export function evasionPattern(strength:number){
  return {
    beamSideWidth:2.6+1.2*strength, spikeRadius:2+.55*strength, coreWaveSpeed:5+2*strength,
    pincerDelay:1.95-.24*strength, feedArc:1.1+.55*strength, fistWindup:1.05-.22*strength,
    crossingSeconds:3.6-.65*strength, echoWidth:1.45+.7*strength, refugeCore:2.75+1.05*strength,
  }
}

/** Per objective and per run. All cast timers use the battle simulation clock. */
export class SpecificEncounter {
  readonly strength: number
  readonly pattern:ReturnType<typeof evasionPattern>
  readonly cue: string
  private next = -Infinity
  activations = 0
  readonly aura = new Group()
  private readonly material: LineBasicMaterial
  private readonly geometry: BufferGeometry
  constructor(readonly definition: SpecificAnomaly, readonly actor: Battle, level: string, rank: number,
    readonly announce: (text:string)=>void, private readonly random = Math.random) {
    const cue=cueForActor(definition,actor.monster.data.id)
    if(!cue || !implemented.has(definition.id+'@'+definition.revision) || clampAnomalyLevel(level)<definition.minLevel || !Number.isInteger(rank)||rank<1||rank>3 || actor.specific) throw Error('専用異変の対象・段階が一致しない')
    this.cue=cue
    this.strength=intensity(level,rank)
    this.pattern=evasionPattern(this.strength)
    const color=[0x85faff,0xfbcbff,0xffb76b][definition.tier-1]
    this.material=new LineBasicMaterial({color,transparent:true,opacity:.85,depthWrite:false})
    this.geometry=new BufferGeometry().setFromPoints(Array.from({length:36},(_,i)=>{
      const angle=i*Math.PI/18, radius=i%6===0?1.12:1
      return new Vector3(Math.cos(angle)*radius,0,Math.sin(angle)*radius)
    }))
    for(let i=0;i<definition.tier;i++) {
      const orbit=new LineLoop(this.geometry,this.material)
      orbit.rotation.z=(i-1)*.25;orbit.scale.setScalar(1+.12*i)
      this.aura.add(orbit)
    }
    actor.monster.root.add(this.aura)
    actor.specific=this
  }
  begin(cue:string, eligible=true) {
    if(cue!==this.cue || !eligible || this.actor.outcome || this.actor.elapsed<this.next ||
      (this.definition.activation.maxActivationsPerActor && this.activations>0))return false
    const {probability,cooldownMs}=this.definition.activation
    if(this.random()>=Math.min(1,probability+.1*this.strength))return false
    this.activations++
    this.next=this.actor.elapsed+cooldownMs/1000
    this.announce(this.definition.name+' · '+this.definition.presentation.warning)
    return true
  }
  tick(time:number,active:boolean) {
    this.aura.position.y=.6+.12*Math.sin(time*2.4)
    this.aura.rotation.y=time*(active?1.7:.7)
    this.aura.scale.setScalar(active?1.25+.10*Math.sin(time*9):1)
  }
  get opening(){return this.definition.safety.openingMs/1000}
  dispose(){
    if(this.actor.specific!==this)return
    this.aura.removeFromParent();this.geometry.dispose();this.material.dispose()
    this.actor.specific=undefined
  }
}
