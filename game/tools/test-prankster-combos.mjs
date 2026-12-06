import assert from 'node:assert/strict'
import { Group,Vector3 } from 'three'
import { createServer } from 'vite'
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true}})
try {
  const {Battle,battleStep:dt}=await server.ssrLoadModule('/src/battle.ts')
  const {pranksterWeapon,shotMoves}=await server.ssrLoadModule('/src/prankster/combat.ts')
  const {HunterModel}=await server.ssrLoadModule('/src/hunter.ts')
  const rig=new HunterModel()
  const enemy={data:{hp:5000,radius:.6,scale:1,ai:{enabledAttacks:[]}},root:new Group(),
    parts:[{center:new Vector3(0,1.45,2),config:{bone:'Body',name:'胴',radius:1.15,stagger:1,multiplier:1}}],
    setEnraged(){},animate(){}}
  const arena={data:{playerSpawn:[0,0],monsterSpawn:[0,2]},resolve(){},blocksGround:()=>false}
  const hits=[],trails=[],sound=[]
  const fx={root:new Group(),limit:6,clear(){},endBlade(){},trickDust(){},sound(c){sound.push(c)},burst(){},ring(){},
    pellet(a,z){trails.push(z.clone().sub(a))}}
  const b=new Battle(enemy,rig,arena,fx,pranksterWeapon)
  b.selectHunter(undefined,undefined,true)
  b.updateBoss=()=>{}
  let accepted=true,dealt=true
  b.acceptBossDamage=()=>accepted
  b.applyMonsterHit=(_part,power,label)=>{if(!dealt)return 0;hits.push([label,power]);return power}
  const held=new Set(),pressed=new Set()
  const input={movement:o=>{o.x=o.y=0},held:k=>held.has(k),take:k=>pressed.delete(k),has:k=>pressed.has(k),
    clearCombatBuffer:()=>pressed.clear(),takeChargeRelease:()=>false,takeChargeCancel:()=>false,updateGestures(){},cancelGestures(){}}
  const frame=()=>b.update(dt,input,0)
  const press=k=>{pressed.add(k);frame()}
  const wait=t=>{for(let i=0;i<Math.round(t/dt);i++)frame()}
  function reset(){b.reset();held.clear();pressed.clear();hits.length=trails.length=sound.length=0;b.selectLockTarget(enemy);b.playerYaw=0;accepted=dealt=true}
  reset();press('scatter');assert.equal(b.stamina,92);wait(.50)
  assert.equal(trails.length,5);assert.equal(hits.reduce((n,x)=>n+x[1],0),3*shotMoves.spread.damage)
  assert.equal(b.playerState,'free');press('scatter');assert.equal(b.playerState,'free')
  reset();press('attack');press('scatter');wait(.56)
  assert.deepEqual(hits.map(h=>h[0]),['パチンコ',...Array(3).fill('速射三連弾')])
  reset();press('attack');while(b.playerState!=='free')frame()
  wait(.48);press('scatter');assert.equal(b.prankster.action,'burst')
  reset();press('attack');while(b.playerState!=='free')frame()
  wait(.64);press('scatter');assert.equal(b.prankster.action,'spread')
  reset();press('attack');held.add('charge');press('charge');wait(.9);assert.ok(b.prankster.quickDraw);assert.equal(b.chargeValue,1)
  assert.equal(sound.filter(c=>c==='crystal').length,1);press('dodge');assert.equal(b.playerState,'dodge')
  const kit=b.prankster, plant=kit.plant.bind(kit)
  let transferGap=Infinity
  kit.plant=(...args)=>{
    const before=kit.marker.getWorldPosition(new Vector3()), carried=!!kit.marker.parent
    plant(...args)
    if(carried) transferGap=before.distanceTo(kit.marker.getWorldPosition(new Vector3()))
  }
  reset();press('attack');press('skill');wait(.51);assert.ok(kit.sidePlant);assert.ok(kit.mark)
  assert.ok(transferGap<1e-6,'the casing must stay at the fingertips on its attachment frame')
  press('scatter');assert.equal(b.prankster.action,'retreat');wait(.5)
  assert.equal(b.prankster.mark,undefined)
  assert.equal(hits.filter(h=>h[0]===shotMoves.retreat.label && h[1]>shotMoves.retreat.damage).length,1)
  for(const miss of ['immune','zero','wall','ice','away']){
    reset();b.prankster.plant(enemy,b.p,b.elapsed,true);b.prankster.plantUntil=1
    if(miss==='immune')accepted=false
    if(miss==='zero')dealt=false
    b.strikeRangedObstacle=()=>miss==='ice'
    if(miss==='wall'){enemy.parts[0].center.z=5;arena.blocksGround=()=>true}
    if(miss==='away'){b.selectLockTarget(enemy,true);b.playerYaw=Math.PI}
    press('scatter');wait(.45)
    assert.ok(b.prankster.mark,miss);arena.blocksGround=()=>false;enemy.parts[0].center.z=2
  }
  reset();press('dodge');wait(.57);b.prankster.perfectUntil=3;pressed.add('scatter');wait(.4)
  assert.equal(trails.length,2);assert.equal(b.prankster.perfectUntil,3)
  reset();press('dodge');while(b.playerState!=='free')frame()
  wait(.48);press('scatter');assert.equal(b.prankster.action,'pass')
  reset();held.add('guard');pressed.add('guard');press('scatter');held.clear();frame();assert.equal(b.prankster.action,undefined)
  reset();press('attack');pressed.add('skill');b.setPlayer('hit');assert.equal(pressed.size,0);assert.equal(b.prankster.context(b.elapsed),'free')
  const {MultiBattle}=await server.ssrLoadModule('/src/multi-battle.ts')
  const group=Object.create(MultiBattle.prototype)
  const neighbor={root:new Group(),data:{radius:.8}}
  neighbor.root.position.set(1.3,0,0)
  Object.assign(group,{arena,opponents:[{m:neighbor.root.position,opponentGroundRadius:.8}],zero:new Vector3(),
    prankster:{sidePlant:true},playerState:'skill',p:new Vector3()})
  group.moveEntity(group.p,new Vector3(1,0,0),.6,.44,new Vector3(0,0,10),1)
  assert.ok(group.p.distanceTo(neighbor.root.position)>=1.24-1e-8)
  console.log('OK: legacy release, buffered K/E/R, dodge, firecracker success/immune/zero/wall/miss, shared timer and spread cap')
}finally{await server.close()}
