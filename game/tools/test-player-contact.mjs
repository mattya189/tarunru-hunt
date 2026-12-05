import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Vector3 } from 'three'

const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true}})
try {
  const {Battle}=await server.ssrLoadModule('/src/battle.ts')
  const {MultiBattle}=await server.ssrLoadModule('/src/multi-battle.ts')
  const {assistedContactScore,meleeContactPadding,sweptBladeDistanceSquared,withContactAssist}=
    await server.ssrLoadModule('/src/player-contact.ts')
  const {pointSegmentSquared}=await server.ssrLoadModule('/src/math.ts')
  const v=(x,y,z)=>new Vector3(x,y,z)
  const part=(center,multiplier=1.5)=>({center,config:{name:'weak-point',bone:'Head',radius:.25,stagger:1.3,multiplier}})
  const model=(...parts)=>({parts,root:{position:v(7,0,0)},data:{scale:1,id:'test-monster'}})
  const makeBattle=(monster,proto=Battle.prototype)=> {
    const b=Object.assign(Object.create(proto),{
      monster,p:v(0,0,0),bladeA:v(0,1,0),bladeB:v(1.2,1,2.1),
      previousA:v(0,1,0),previousB:v(-1.2,1,2.1),continuousBlade:true,
    })
    b.bladeStrikeDistance=Object.assign(p=>b.strikeDistanceSquared(p),{graze:(p,r)=>b.bladeGrazeScore(p,r,0)})
    return b
  }

  const between=part(v(0,1,1.50))
  const monster=model(between)
  const b=makeBattle(monster)
  assert.ok(b.strikeDistanceSquared(between.center)>(.25+.18)**2,'only the swept interior overlaps')
  const graze=b.findStrike(monster)
  assert.equal(graze?.config.multiplier,1,'a visible near contact counts at neutral damage')
  assert.equal(graze.config.bone,'','no weak-point or part break credit')
  assert.equal(graze.config.stagger,.75)
  assert.ok(assistedContactScore(graze)>=1)
  assert.equal(between.config.multiplier,1.5,'never mutate a configured weak spot')

  b.continuousBlade=false
  assert.equal(b.findStrike(monster),undefined,'no phantom cross-swing hit')
  b.continuousBlade=true
  const overhead=part(v(0,1.58,1.50))
  assert.equal(b.findStrike(model(overhead)),undefined,'extra sideways reach must not hit a high enemy')
  assert.equal(b.findStrike(model(part(v(0,1,2.9)))),undefined,'a clear whiff stays a whiff')
  assert.equal(b.findStrike(model(part(v(0,1,-1)))),undefined,'no rear hit from forward blades')
  const jump=sweptBladeDistanceSquared(between.center,b.bladeA,b.bladeB,v(-8,1,0),b.previousB,true,.43,.17)
  assert.ok(jump>(.43+.17)**2,'no hit through a position discontinuity')
  assert.ok(meleeContactPadding(10)<=.32,'large models cannot get arbitrarily large padding')

  const exact=part(v(1.08,1,1.89))
  assert.equal(b.findStrike(model(between,exact)),exact,'exact contact has priority and keeps its original weak-point multiplier')
  assert.equal(b.findStrike(model(exact)),exact,'an actual limb hit counts even when the root is seven metres away')

  const ineligible=makeBattle(monster)
  ineligible.bossPartEnabled=()=>false
  assert.equal(ineligible.findStrike(monster),undefined,'untargetable parts stay untargetable')

  const rayStart=v(0,1,0),rayEnd=v(0,1,2)
  const shot=(p,r)=>pointSegmentSquared(p,rayStart,rayEnd)/r**2
  const edge=part(v(.50,1,1))
  assert.equal(b.findStrike(model(edge),shot),undefined,'untagged volumes are unchanged')
  assert.equal(b.findStrike(model(edge),withContactAssist(shot,'shot'))?.config.multiplier,1)
  assert.equal(b.findStrike(model(part(v(.65,1,1))),shot),undefined,'a clean projectile miss stays a miss')
  assert.equal(b.findStrike(model(edge),p=>p.distanceToSquared(rayStart)/.25),undefined,'no aim or area expansion')

  const first=makeBattle(monster)
  const second=makeBattle(model(exact))
  const immune=makeBattle(model(exact))
  immune.acceptBossDamage=()=>false
  const group=makeBattle(monster,MultiBattle.prototype)
  group.opponents=[first,second,immune]
  group.hit=(boss,hitPart)=>({boss,hitPart})
  assert.equal(group.findStrike(immune.monster),undefined,'boss-specific immunity stays intact')
  assert.ok(assistedContactScore(group.findStrike(monster))>=1,'multi-target combat uses the host blade trajectory')
  assert.deepEqual(group.strikeSecondary(50),{boss:second,hitPart:exact},'normal single-target strikes prefer a direct hit over a graze')
  const hitTargets=new Set()
  const dealt=[]
  group.hit=boss=>(dealt.push(boss.monster),50)
  group.strikeSecondary(50,undefined,true,hitTargets)
  group.strikeSecondary(50,undefined,true,hitTargets)
  assert.deepEqual(dealt,[first.monster,second.monster],'existing multi-hit attacks still apply only once per monster per strike')
  console.log('Player contact verified: frame sweep, bounds, distance, weak points, immunity, shots, group priority and dedupe.')
} finally {
  await server.close()
}
