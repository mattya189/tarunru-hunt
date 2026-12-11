import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
const load=path=>server.ssrLoadModule('/src/investigation/'+path+'.ts')
try {
  const {candidates,intensity,evasionPattern,specificModifiers}=await load('specific/encounter')
  const {liveGenerator,playableRegistry,previousLiveGenerator}=await load('quest-generation/live')
  const {targets}=await load('quest-generation/catalog')
  const {rewardQuest}=await load('quest-generation/board')
  const {evaluateReward}=await load('progression/rules')
  const {FIELD_COMMON_ANOMALIES}=await load('data/anomalies/field-catalog')
  assert.equal(candidates.length,9)
  const registry=playableRegistry.questRegistry()
  assert.equal(registry.implemented.size,9)
  for(const rank of [1,2,3]){
    const values=[30,60,90,500,1000,1001].map(level=>intensity(String(level),rank))
    assert.deepEqual(values,[...values].sort((a,b)=>a-b))
    assert.equal(new Set(values).size,5)
    assert.equal(values[4],values[5])
    const patterns=values.map(evasionPattern)
    for(const key of Object.keys(patterns[0])){
      const numbers=patterns.map(p=>p[key])
      const order=['fistWindup','pincerDelay','crossingSeconds'].includes(key)?-1:1
      assert.deepEqual(numbers,[...numbers].sort((a,b)=>(a-b)*order))
      assert.equal(new Set(numbers).size,5)
    }
    assert.ok(patterns.at(-1).refugeCore<4 && 5.3-patterns.at(-1).beamSideWidth>=1.5)
    for(const tier of [1,2,3]){
      const minimum=specificModifiers(String(30*tier),rank,tier), cap=specificModifiers('1000',rank,tier)
      assert.ok(minimum.monsterHealth>1&&minimum.monsterAttack>1)
      assert.ok(cap.monsterAttack>minimum.monsterAttack&&cap.monsterHealth>minimum.monsterHealth)
      assert.deepEqual(cap,specificModifiers('1001',rank,tier))
    }
  }
  const seen=new Set()
  for(const d of candidates){
    const team=[targets.find(t=>d.monsters.includes(t.id))]
    const pick={kind:'monster',id:d.id,revision:1,strength:1,cost:d.cost,danger:d.danger,targetIndex:0}
    const encounter={level:d.minLevel,fieldId:'FIELD_001',team,anomalies:[pick]}
    playableRegistry.resolve(encounter)
    for(const override of [{level:d.minLevel-1},{team:[...team,...team]},{anomalies:[pick,pick]},
      {anomalies:[pick,{...pick,id:FIELD_COMMON_ANOMALIES[0].id,kind:'fieldCommon',targetIndex:null}]},
      {anomalies:[pick,{...pick,id:'kyousoku',kind:'common',targetIndex:null}]}])
      assert.throws(()=>playableRegistry.resolve({...encounter,...override}))
    const entry=registry.definitions.find(a=>a.id===d.id)
    for(const id of d.excludes)assert.ok(entry.excludes.includes(id),id)
  }
  for(let seed=0;seed<2500;seed++){
    const q=liveGenerator.generate({level:90,reachedLevel:90,seed:'check-'+seed})
    if(!q.anomalies.length)continue
    assert.equal(q.targetCount,1)
    assert.equal(q.anomalies.length,1)
    const def=candidates.find(a=>a.id===q.anomalies[0].id)
    const reward=rewardQuest(q)
    assert.equal(reward.specificXpFactor,def.xpMultiplier)
    assert.equal(reward.timeLimitMs,q.limitSeconds*1000)
    const clear=evaluateReward(reward,90,'clear',3000)
    assert.equal(clear.factors.monsterAnomaly,def.xpMultiplier)
    assert.ok(q.maxAttempts>=1&&q.maxAttempts<=5)
    seen.add(def.id)
    if(seen.size===9)break
  }
  assert.equal(seen.size,9)
  assert.equal(previousLiveGenerator.generate({level:90,reachedLevel:90,seed:'legacy'}).anomalies.length,0)
  console.log('Nine live selections, solo owner, level locks/cap, conflict and XP contracts passed.')
}finally{await server.close()}
