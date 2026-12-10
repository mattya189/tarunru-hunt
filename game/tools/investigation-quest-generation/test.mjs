import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

// Bundle the same TS entry that Vite imports, including the game's real field and monster data.
const entry = fileURLToPath(new URL('../../src/investigation/quest-generation/index.ts',import.meta.url))
const bundle = await build({entryPoints:[entry],bundle:true,platform:'node',format:'esm',write:false,
  define:{'import.meta.env.BASE_URL':'"/"'}})
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const { createGenerator, maxAttemptsForRoll, QuestTimer, fields, targets, fits, handlerKey, NoEligibleQuest } = api

const ids = targets.map(t => t.id)
const byId = new Map(targets.map(t => [t.id,t]))
const fieldById = new Map(fields.map(f => [f.id,f]))
assert.equal(new Set(ids).size,29)
assert.equal(fieldById.size,9)
const common = {kind:'common',cost:1,danger:1,revision:1,minLevel:1}
const definitions = [
  ...Array.from({length:7},(_,i) => ({...common,id:'common-'+i})),
  {...common,id:'powerful',cost:3,danger:5,minLevel:700,excludes:['common-0']},
  {...common,id:'lightning',cost:2,danger:2,fields:['FIELD_001','FIELD_009']},
  {...common,id:'floor',kind:'fieldCommon',excludes:['common-2'],forbiddenMechanics:['reserved-ground']},
  {...common,id:'current',kind:'fieldSpecific',fields:['FIELD_001','FIELD_008','FIELD_009']},
  ...[1,2,3].map(tier => ({...common,id:'personal-'+tier,kind:'monster',tier,monsters:ids})),
  {...common,id:'hammer',kind:'monster',tier:1,monsters:['ganmel']},
  {...common,id:'draft'}, {...common,id:'stale',revision:2},
]
const registry = { version:'fixtures-1',definitions,
  implemented:new Set([...definitions.filter(a => !['draft','stale'].includes(a.id)).map(handlerKey),'stale@1']) }
const entries = new Map(definitions.map(a => [a.id,a]))
const live = createGenerator()
const exercise = createGenerator({registry})
const percentages = {normal:100,rapid:80,tense:65,extreme:50,extended:130}
const seenMonsters = new Set(), seenFields = new Set(), seenModes = new Set(), seenEntries = new Set(), seenStrengths = new Set()
const seenIds = new Set(), commonCounts = new Set()
const summaries = []
let minimumSlack = Infinity
const levels = [1,20,30,100,300,500,900,1000,1001,10000]

function inspect(q,level,testCatalog) {
  const n = Math.min(level,1000), team = q.targetIds.map(id => byId.get(id)), field = fieldById.get(q.fieldId)
  assert.equal(q.level,String(level))
  assert.equal(q.difficultyLevel,n)
  assert.ok(q.targetCount >= 1 && q.targetCount <= (n < 300 ? 1 : 3))
  assert.equal(q.targetCount,team.length)
  assert.deepEqual(q.battleIds,team.map(t => t.battleId))
  assert.ok(team.reduce((s,t) => s+t.slots,0) <= 3)
  assert.ok(team.reduce((s,t) => s+5+4*t.radius,0) <= field.radius)
  assert.ok(team.every(t => (!t.fields || t.fields.includes(field.id)) && t.minFieldRadius <= field.radius))
  assert.ok(team.filter(t => t.mechanics.includes('reserved-ground')).length <= 1)
  const commons = q.anomalies.filter(a => a.kind === 'common')
  assert.ok(commons.length <= 6)
  assert.equal(new Set(commons.map(a => a.id)).size,commons.length)
  commonCounts.add(commons.length)
  const personal = q.anomalies.filter(a => a.kind === 'monster').map(a => a.targetIndex)
  assert.equal(personal.length,new Set(personal).size)
  assert.ok(q.anomalies.filter(a => a.kind.startsWith('field')).length <= 1)
  assert.ok(testCatalog || !q.anomalies.length)
  assert.equal(q.anomalyCost,q.anomalies.reduce((s,a) => s+a.cost,0))
  assert.ok(q.anomalyCost <= q.costBudget)
  for (const a of q.anomalies) {
    const def = entries.get(a.id)
    assert.ok(registry.implemented.has(handlerKey(a)))
    assert.equal(a.revision,def.revision)
    assert.equal(a.kind,def.kind)
    assert.ok(def.minLevel <= n && a.danger === def.danger && a.danger <= Math.min(5,1+Math.floor((n-1)*5/999)))
    assert.ok(a.strength >= 1 && a.strength <= Math.min(3,1+Math.floor((n-1)*3/999)))
    assert.equal(a.cost,def.cost*a.strength)
    assert.ok(!def.excludes?.some(id => q.anomalies.some(other => other.id === id)))
    assert.ok(!def.fields || def.fields.includes(q.fieldId))
    if (a.kind === 'monster') {
      assert.ok(Number.isInteger(a.targetIndex) && a.targetIndex >= 0 && a.targetIndex < team.length)
      assert.ok(n >= [0,30,60,90][def.tier])
    } else assert.equal(a.targetIndex,null)
    assert.ok(a.kind !== 'fieldCommon' || n >= 20)
    assert.ok(a.kind !== 'fieldSpecific' || n >= 40)
    for (const t of a.targetIndex === null ? team : [team[a.targetIndex]]) {
      assert.ok(!def.monsters || def.monsters.includes(t.id))
      assert.ok(!def.forbiddenMechanics?.some(tag => t.mechanics.includes(tag)))
    }
    seenEntries.add(a.id)
    seenStrengths.add(a.strength)
  }
  assert.ok(q.baseSeconds >= 120 && q.baseSeconds <= 240)
  assert.equal(q.limitSeconds,Math.min(300,Math.max(60,Math.ceil(q.baseSeconds*percentages[q.condition]/100))))
  assert.ok(q.limitSeconds >= Math.ceil(q.expectedSeconds*1.10))
  assert.deepEqual(q.xpInputs,{level:String(level),difficultyLevel:n,targetCount:team.length,stars:team.map(t=>t.stars),
    anomalyCost:q.anomalyCost,danger:q.anomalies.reduce((s,a)=>s+a.danger*a.strength,0),
    condition:q.condition,expectedSeconds:q.expectedSeconds,limitSeconds:q.limitSeconds})
  minimumSlack = Math.min(minimumSlack,q.limitSeconds-q.expectedSeconds)
  q.targetIds.forEach(id => seenMonsters.add(id))
  seenFields.add(q.fieldId)
  seenModes.add(q.condition)
}

for (const level of levels) {
  const summary = {level,play:0,fixture:0,maxTargets:0,maxCommon:0,minSeconds:300,maxSeconds:60,fallbacks:0}
  for (let i=0;i<1000;i++) {
    const request = {level,reachedLevel:10000,seed:'check-'+i}
    for (const [name,generator] of [['play',live],['fixture',exercise]]) {
      const q = generator.generate(request)
      inspect(q,level,name === 'fixture')
      assert.ok(!seenIds.has(q.id))
      seenIds.add(q.id)
      if (i < 10) assert.deepEqual(generator.generate(request),q)
      if (level > 1000) {
        const cap = generator.generate({...request,level:1000})
        const encounter = ({level,id,xpInputs,...rest}) => rest
        assert.deepEqual(encounter(q),encounter(cap))
      }
      summary[name]++
      summary.maxTargets = Math.max(summary.maxTargets,q.targetCount)
      summary.maxCommon = Math.max(summary.maxCommon,q.anomalies.filter(a => a.kind === 'common').length)
      summary.minSeconds = Math.min(summary.minSeconds,q.limitSeconds)
      summary.maxSeconds = Math.max(summary.maxSeconds,q.limitSeconds)
      summary.fallbacks += Number(q.fallback)
    }
  }
  summaries.push(summary)
}
assert.equal(seenMonsters.size,targets.length)
assert.equal(seenFields.size,9)
assert.equal(seenModes.size,5)
assert.deepEqual([...seenStrengths].sort(),[1,2,3])
assert.ok(commonCounts.has(6))
assert.equal(seenEntries.size,definitions.length-2)
console.table(summaries)

for (const [gate,id] of [[20,'floor'],[30,'personal-1'],[40,'current'],[60,'personal-2'],[90,'personal-3']]) {
  const one = createGenerator({registry:{...registry,definitions:[entries.get(id)]}})
  const appears = level => Array.from({length:100},(_,i)=>one.generate({level,reachedLevel:100,seed:'gate-'+i}))
    .some(q=>q.anomalies.some(a=>a.id===id))
  assert.equal(appears(gate-1),false)
  assert.equal(appears(gate),true)
}
for (const level of [299,300]) {
  const generated = Array.from({length:100},(_,i)=>live.generate({level,reachedLevel:300,seed:'multi-'+i}))
  assert.equal(generated.some(q=>q.targetCount>1),level===300)
}
const input = {level:100,reachedLevel:100,seed:'retry'}
const arbitraryLevel = '1'+'0'.repeat(100)
assert.equal(live.generate({...input,level:arbitraryLevel,reachedLevel:arbitraryLevel}).level,arbitraryLevel)
for (const level of [0,-1,1.1,NaN,Number.MAX_SAFE_INTEGER+1,'01','']) assert.throws(()=>live.generate({...input,level}))
assert.throws(()=>live.generate({...input,reachedLevel:99}))
assert.notEqual(live.generate({level:1,reachedLevel:1}).id,live.generate({level:1,reachedLevel:1}).id)
const locked = createGenerator({registry,progression:{version:'adapter',unlocks:()=>({fieldCommon:false,fieldSpecific:false,monsterTier:0,multiple:false})}})
for (let i=0;i<100;i++) {
  const q = locked.generate({level:1000,reachedLevel:1000,seed:String(i)})
  assert.ok(q.targetCount===1 && q.anomalies.every(a=>a.kind==='common'))
}
assert.throws(()=>createGenerator({registry:{...registry,definitions:[definitions[0],definitions[0]]}}))
const forced = createGenerator({registry,balance:{version:'only-plain',estimate:({anomalies})=>anomalies.length ? null : 200}})
const fallback = forced.generate(input)
assert.ok(fallback.fallback && fallback.targetCount===1 && !fallback.anomalies.length)
assert.deepEqual(forced.generate(input),fallback)
for (const seconds of [null,NaN,Infinity,-1,0,273]) {
  const none = createGenerator({balance:{version:'invalid',estimate:()=>seconds}})
  assert.throws(()=>none.generate(input),NoEligibleQuest)
}
assert.ok(!fits([byId.get('momimomi_g')],fieldById.get('FIELD_003')))
assert.ok(!fits([byId.get('utsumania'),byId.get('ganmel')],fieldById.get('FIELD_007')))

const buckets = [0,0,0,0,0]
for (let roll=0;roll<100;roll++) buckets[maxAttemptsForRoll(roll)-1]++
assert.deepEqual(buckets,[10,25,30,25,10])
const counts = [0,0,0,0,0]
for(let i=0;i<10000;i++) counts[live.generate({...input,seed:'attempt-'+i}).maxAttempts-1]++
for(let i=0;i<5;i++) assert.ok(Math.abs(counts[i]-buckets[i]*100)<180)
console.log('10,000 seeds by max attempts:',counts)

let now = 0
const timer = new QuestTimer(60,()=>now)
const introEnd = timer.pause()
now=25000
assert.equal(timer.start().status,'paused')
now+=10000
introEnd()
now+=15000
const endMovie = timer.pause()
const endTransition = timer.pause()
now+=90000
endMovie()
endMovie()
assert.deepEqual(timer.update(),{status:'paused',remainingMs:45000,reason:null})
endTransition()
now+=44999
assert.equal(timer.update().remainingMs,1)
now+=1
assert.deepEqual(timer.clear(),{status:'failed',remainingMs:0,reason:'timeout'})
timer.pause()()
assert.equal(timer.start().status,'failed')
const win = new QuestTimer(60,()=>now)
win.start()
now+=59999
assert.equal(win.clear().status,'cleared')
now+=100000
assert.equal(win.update().remainingMs,1)
assert.throws(()=>new QuestTimer(301))
console.log('PASS: 20,000 quests, '+seenMonsters.size+' huntable forms, '+seenFields.size+' fields, 5 time conditions. Minimum modeled margin: '+minimumSlack+'s. Boundary, draw, fallback and timer checks passed.')
