// Run from game/: ./node_modules/.bin/esbuild src/investigation/deepwood/predator.test.mjs --bundle --platform=node --outfile=/tmp/deepwood-predator-test.cjs && node /tmp/deepwood-predator-test.cjs
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {biteScore,createPredator} from './predator.ts'
function rig(level=1000,path=()=>true,eligible=true){
 const p=new Vector3(),m=new Vector3(),scene=new Scene(),hits=[],enemy=[],b={p,m,spaceReserved:false,outcome:null}
 const effect=createPredator({level,unlock:200,b,scene,arena:{height:()=>0},rng:()=>0,fits:()=>true,path,say(){},playerHit:(_p,d)=>hits.push(d),enemyHit:(vol,d)=>{if(!eligible||vol(m,.45)>1)return 0;enemy.push(d);return d}})
 const snap=()=>effect.snapshot()
 function to(phase){for(let n=0;n<4000&&snap().phase!==phase;n++)effect.step(1/60);assert.equal(snap().phase,phase)}
 return{b,p,m,scene,effect,hits,enemy,snap,to}
}
assert.equal(biteScore({x:0,z:0},0,2,6,{x:1,z:6}),0)
assert.equal(biteScore({x:0,z:0},0,2,6,{x:1.001,z:6}),Infinity)
for(const level of [200,500,750,1000,1001]){
 const r=rig(level);r.to('track');assert.equal(r.snap().plants,level>=750?2:1)
 const prev=r.snap().angle;r.p.x=3;r.effect.step(.01);assert.ok(Math.abs(r.snap().angle-prev)<=.01651);r.p.x=0;r.to('lock')
 const a=r.snap().angle;r.effect.step(.65);assert.equal(r.snap().angle,a);assert.equal(r.hits.length,0);r.to('retreat');assert.equal(r.hits.length,1);assert.equal(r.enemy.length,1);assert.equal(r.snap().cycles,1)
 r.to('idle');r.effect.dispose();r.effect.dispose();assert.equal(r.scene.children.length,0)
}
const lure=rig();lure.to('lock');lure.p.x=4;lure.to('retreat');assert.equal(lure.hits.length,0);assert.equal(lure.enemy.length,1)
const blocked=rig(1000,()=>false);blocked.effect.step(27);assert.equal(blocked.snap().cycles,0)
const protectedMonster=rig(1000,()=>true,false);protectedMonster.to('retreat');assert.equal(protectedMonster.enemy.length,0)
const ult=rig();ult.to('lock');ult.b.spaceReserved=true;ult.effect.step(2);assert.equal(ult.snap().phase,'idle');assert.equal(ult.hits.length+ult.enemy.length,0)
const a=rig(1000),b=rig(1001);a.to('lock');b.to('lock');assert.deepEqual(a.snap(),b.snap())
const p=a.snap();a.effect.step(0);assert.deepEqual(p,a.snap())
console.log('PASS predator: bands, five level anchors, finite tracking, lock, dual contact, single bite, lateral escape/lure, reservation, obstruction, protection passthrough, pause and disposal')

for(const [level,width,length] of [[200,2.6,5.2],[500,3,5.7],[750,3.45,6.1],[1000,3.9,6.6],[1001,3.9,6.6]]){
  const walker=rig(level);walker.to('lock')
  const state=walker.snap();assert.equal(state.width,width);assert.equal(state.length,length);assert.equal(state.lockSeconds,1.55)
  const same=state.angle;walker.effect.step(.22) // reaction time, no dodge, guard, or teleport
  for(let n=0;n<90;n++){walker.p.x+=2.5/60;walker.effect.step(1/60);assert.equal(walker.snap().angle,same)}
  walker.to('retreat');assert.equal(walker.hits.length,0);assert.equal(walker.enemy.length,1)
  assert.ok(biteScore(state.plant,same,width,length,{x:state.center.x+width*.49,z:state.center.z})<=1)
  assert.equal(biteScore(state.plant,same,width,length,{x:state.center.x+width*.51,z:state.center.z}),Infinity)
}
console.log('PASS expanded plant: five footprint anchors, low-speed lateral walk with reaction delay, no retarget during lock')
