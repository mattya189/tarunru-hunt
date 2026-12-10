import {Vector3} from 'three'
import type {SpaceOptions} from '../space/runtime'
import {spaceFits} from '../space/fields'
import {randomFor} from '../quest-generation/random'
import type {HitVolume} from '../../flare/combat'
import type {WoodContext,WoodEffect,WoodKind} from './types'
import {createFlower} from './flower'
import {createRoot} from './root'
import {createPredator} from './predator'
export const woodNames={flower:'毒花開花',root:'樹根暴走',predator:'捕食植物'} as const
export const woodUnlock={flower:100,root:40,predator:200} as const
export type WoodOptions=Pick<SpaceOptions,'battle'|'arena'|'scene'|'strength'|'level'|'seed'|'notify'|'sound'> & {kind:WoodKind}
class WoodRuntime {
 readonly monsterMultiplier=1
 private c:WoodContext;private effect:WoodEffect
 private dead=false;private age=0;private hold=0;private blocked=false;private blockTime=0;private postponed=0;private skipped=0
 private hits=0;private preyHits=0
 constructor(private o:WoodOptions){
   if(o.arena.data.id!=='FIELD_005'||!Object.hasOwn(woodUnlock,o.kind)||o.level<woodUnlock[o.kind]||!Number.isSafeInteger(o.level)||![1,2,3].includes(o.strength))throw Error('密林専用異変の条件外')
   const {battle:b,arena,kind}=o,from=new Vector3()
   const c:WoodContext={kind,level:Math.min(1000,o.level),unlock:woodUnlock[kind],b,arena,scene:o.scene,rng:randomFor(o.seed+':9a:'+kind),low:false,
    fits:(p,r)=>spaceFits(arena,p.x,p.z,r),
    path:(a,q,r=.55)=>{const n=Math.max(1,Math.ceil(Math.hypot(q.x-a.x,q.z-a.z)/.38));for(let i=0;i<=n;i++){
      const x=a.x+(q.x-a.x)*i/n,z=a.z+(q.z-a.z)*i/n
      if(!spaceFits(arena,x,z,r)||Math.hypot(x-b.m.x,z-b.m.z)<b.opponentGroundRadius+r)return false
    }return true},
    playerHit:(p,v,label)=>{if(this.dead||this.blocked||b.spaceReserved||b.outcome)return;const hp=b.hp;b.weatherImpact(v,from.set(p.x,arena.height(p.x,p.z),p.z),label,false,'密林');if(b.hp<hp)this.hits++},
    enemyHit:(vol,v,label)=>{if(this.dead||this.blocked||b.spaceReserved||b.outcome)return 0;const dealt=b.woodlandEnemyHit(vol,v,label);if(dealt>0)this.preyHits++;return dealt},
    cue:(_,p)=>{if(!this.dead)o.sound?.('mimic-charge',from.set(p.x,arena.height(p.x,p.z),p.z))},
    say:s=>{if(!this.dead)o.notify?.(s)}}
   this.c=c;this.effect=({flower:createFlower,root:createRoot,predator:createPredator})[kind](c)
 }
 normalStrike(volume:HitVolume){if(!this.dead&&!this.blocked&&!this.o.battle.spaceReserved)this.effect.strike?.(1,volume)}
 normalShot(a:Vector3,b:Vector3){if(this.dead||this.blocked||this.o.battle.spaceReserved)return
   const t=this.c.arena.shotFraction(a,b);this.effect.shoot?.(a,t>=1?b:a.clone().lerp(b,t),1)}
 step(dt:number){if(this.dead||this.o.battle.outcome||!(dt>0)||!Number.isFinite(dt))return
   this.age+=dt
   if(this.o.battle.spaceReserved){
    if(!this.blocked){this.effect.cancel();this.blockTime=0;this.postponed++;this.blocked=true}
    this.blockTime+=dt;if(this.blockTime-dt<6&&this.blockTime>=6)this.skipped++
    this.hold=.6;return
   }
   if(this.hold>0){this.hold-=dt;return}
   this.blocked=false;this.effect.step(dt)
 }
 quality(low:boolean){this.c.low=low}
 snapshot(){const effect=this.effect.snapshot();return {...effect,placementSkipped:effect.placementSkipped??effect.skipped??effect.missed??0,kind:this.o.kind,time:this.age,level:this.c.level,postponed:this.postponed,skipped:this.skipped,disposed:this.dead,blocked:this.blocked,hits:this.hits,enemyHits:this.preyHits}}
 dispose(){if(this.dead)return;this.dead=true;this.effect.dispose();this.o.notify?.('')}
}
export function attachWood(o:WoodOptions){const runtime=new WoodRuntime(o);try{o.battle.installWeather(runtime)}catch(e){runtime.dispose();throw e}return runtime}
