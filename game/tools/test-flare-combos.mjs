import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { AnimationClip, AnimationMixer, Group, NumberKeyframeTrack, Vector3 } from 'three'

const server=await createServer({optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false}})
try{
  const {FlareCombat,flareSpells,quickSpells}=await server.ssrLoadModule('/src/flare/combat.ts')
  const m=new FlareCombat()
  m.attach(new Group())
  const hand=new Vector3(0,1,0),empty={resolve(p){p.y=0},blocksFireball:()=>false}
  for(const dt of [1/120,1/60,1/30,1/15]){
    m.reset();assert.ok(m.begin(true,false,0,false))
    let t=0,shots=0,opened=0
    while(t<.53){
      if(t<.25-1e-9)assert.equal(m.reserve('focus',t),false)
      const beat=m.release(t,t)
      if(beat){
        assert.equal(beat.kind,'bolt');opened=t;shots++;m.launch(hand,0,'bolt')
        assert.ok(m.reserve('focus',t));assert.ok(m.reserve('skill',t));assert.equal(m.pending,'focus')
      }
      m.tick(dt,empty,()=>-1,t);t+=dt
    }
    assert.equal(shots,1);assert.equal(m.open(1.099),true);assert.equal(m.open(1.100001),false)
    assert.equal(m.followingBolt(opened+.450001),false,'existing animation duration unchanged')
    assert.equal(m.pending,'focus');assert.equal(m.pendingQuick,true);assert.ok(m.begin(false,false,.85,false,true,true))
    assert.equal(m.pending,undefined);assert.equal(m.open(.86),false)
    assert.equal(m.release(.149,.999),undefined);assert.equal(m.release(.15,1).kind,'left')
    assert.equal(m.release(.21,1.06),undefined);assert.equal(m.release(.30,1.15).kind,'right')
    assert.equal(m.release(.45,1.3),undefined);assert.equal(m.begin(false,false,9,false,true),false)
    assert.ok(m.begin(false,false,10.85,false,true));assert.equal(m.release(.35,11.20).kind,'focus')
  }
  m.reset();assert.ok(m.begin(true,false,0,false));m.release(.25,.25)
  assert.equal(m.open(.70,true),false,'hold-fire does not light the combo buttons')
  assert.equal(m.open(.70,false),true,'release-fire shows the last bolt window')
  assert.ok(m.reserve('focus',.70,true));assert.equal(m.pendingQuick,false)
  assert.ok(m.reserve('skill',.73,false));assert.equal(m.pending,'focus');assert.equal(m.pendingQuick,false)
  m.cancelCombo();assert.equal(m.pending,undefined)
  m.reset();assert.ok(m.begin(true,false,0,false));m.release(.25,.25,1.4)
  assert.equal(m.open(1.195),true,'longer recovery must not consume grace')
  assert.equal(m.open(1.201),false)
  assert.deepEqual(flareSpells.map(s=>s.damage),[180,500,1100])
  assert.deepEqual(quickSpells.map(s=>s.damage),[135,375,825])
  assert.ok(quickSpells.every((s,i)=>s.damage/s.duration<flareSpells[i].damage/flareSpells[i].duration))
  for(const [index,spell] of flareSpells.entries()){
    for(const quick of [false,true]){
      m.reset();m.energy=spell.cost;const spec=quick?quickSpells[index]:spell
      assert.ok(m.begin(false,true,2,false,false,quick));assert.equal(m.energy,0)
      assert.equal(m.cast.spell.name,spec.name)
      assert.equal(m.release(spec.release-.001,2+spec.release-.001),undefined)
      assert.equal(m.release(spec.release,2+spec.release).cast.spell.damage,spec.damage)
      assert.equal(m.canDodge(spec.release+.01),false);assert.equal(m.canDodge(spec.release+spec.dodgeDelay),true)
    }
  }
  m.reset();assert.equal(m.begin(true,true,0,false),false);assert.equal(m.cast,undefined)
  for(const [kind,amount,gain] of [['bolt',49,49*.42],['focus',68,15],['left',42,7.5],['right',42,7.5]]){
    m.reset();m.launch(hand,0,kind);m.tick(.01,empty,(_v,d)=>{assert.equal(d,amount);return 0},0);assert.equal(m.energy,0)
    m.launch(hand,0,kind);m.tick(.01,empty,()=>amount,.01);assert.equal(m.energy,gain)
    m.energy=299;m.launch(hand,0,kind);m.tick(.01,empty,()=>amount,.02);assert.equal(m.energy,300)
  }
  m.reset();for(const kind of ['bolt','focus','left','right'])m.launch(hand,0,kind)
  const hits=[];m.tick(.01,empty,(_v,d)=>{hits.push(d);return d},0)
  assert.deepEqual(hits,[49,68,42,42]);assert.ok(Math.abs(m.energy-(49*.42+30))<1e-8)
  for(const [distance,damage] of [[2,49],[5,30],[8,10]]){
    m.reset();m.launch(hand,0,'bolt')
    m.tick(distance/25,empty,(_v,d)=>{assert.equal(d,damage);return d},0)
    assert.ok(Math.abs(m.energy-damage*.42)<1e-8)
  }
  m.tick(.01,empty,()=>assert.fail('spent projectile hit twice'),.01)
  m.reset();m.launch(hand,0,'focus')
  m.tick(1/60,{resolve(p){p.x+=1}},()=>assert.fail('hit behind a wall'),0)
  m.plantEmber(hand,1,true);m.trace(new Vector3(0,1,1));m.trace(new Vector3(1,1,1))
  assert.equal(m.releaseEmber(1.599),undefined);assert.ok(m.releaseEmber(1.6))
  assert.equal(m.releaseEmber(1.61),undefined);assert.ok(m.pathScore(new Vector3(.4,1,1),0)<1)
  assert.ok(m.pathScore(new Vector3(3,1,3),0)>1)
  m.reset();assert.equal(m.focusReady,0);assert.equal(m.energy,0);assert.equal(m.pathCount,0)
  assert.equal(m.pending,undefined);assert.equal(m.releaseEmber(999),undefined)
  m.fire.startFrame(true)
  m.fire.erupt(hand,2,true)
  const light=m.fire.root.children.find(node=>node.isPointLight)
  assert.ok(light?.intensity>0);m.fire.finishFrame(.25);assert.ok(light.intensity<1)
  m.fire.startFrame(false);assert.equal(light.parent,null)
  // A held potion pose used to keep a nonzero animation weight after recovery.
  // That moved the next normal shot's muzzle and changed actual shield contacts.
  const {FlareModel}=await server.ssrLoadModule('/src/flare/model.ts')
  const wrist=new Group()
  const mixer=new AnimationMixer(wrist)
  const actions=new Map([['Drink',.25],['Idle',0],['EnergyShot',1.35]].map(([name,height])=>{
    const track=new NumberKeyframeTrack('.position[y]',[0,.5],[height,height])
    return [name,mixer.clipAction(new AnimationClip(name,.5,[track]))]
  }))
  const model=Object.assign(Object.create(FlareModel.prototype),{mixer,actions,potion:new Group()})
  model.pose('Drink',0,.30);model.pose('Idle',0);model.pose('EnergyShot',1/60,0)
  for(let frame=1;frame<=16;frame++)model.pose('EnergyShot',1/60,frame/60)
  assert.ok(Math.abs(wrist.position.y-1.35)<1e-6,'potion must release the casting wrist')
  console.log('Flare timing at 15/30/60/120 Hz, all tiers, reservations, cooldowns, projectile contacts, energy, trail, potion muzzle and reset passed.')
}finally{await server.close()}
