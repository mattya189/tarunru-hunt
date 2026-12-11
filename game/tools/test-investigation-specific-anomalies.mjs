import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, hmr:false, watch: null },
  optimizeDeps: { noDiscovery:true, include:[] } })
const dir = '/src/investigation/data/anomalies/monster-specific'
try {
  const [{ SPECIFIC_ANOMALIES: rows, SPECIFIC_TIERS: tiers, MONSTER_ANOMALY_FAMILIES: families,
    COMPOSITE_ENCOUNTERS: composites, cueForActor }, { targets, fields }, { quests, onslaughtQuests },
    { registered, drawAnomalies, handlerKey }, { difficulty, progressionRules }] = await Promise.all([
    server.ssrLoadModule(dir+'/index.ts'),
    server.ssrLoadModule('/src/investigation/quest-generation/catalog.ts'),
    server.ssrLoadModule('/src/quests.ts'),
    server.ssrLoadModule('/src/investigation/quest-generation/anomalies.ts'),
    server.ssrLoadModule('/src/investigation/quest-generation/policy.ts'),
  ])
  assert.equal(families.length, 21)
  assert.equal(rows.length, families.length * 3)
  assert.equal(new Set(rows.map(a => a.id)).size, rows.length)
  assert.deepEqual(tiers.map(t => t.minLevel), [30,60,90])
  const targetIds = new Set(targets.map(t => t.id))
  const claimedTargets = new Map()
  const claimedActors = new Map()
  for (const family of families) {
    const entries = rows.filter(r => r.familyId === family.id)
    assert.deepEqual(entries.map(r => r.tier), [1,2,3], family.id)
    assert.ok(family.nativeMechanics.length > 10 && family.source.length >= 2)
    family.source.forEach(path => assert.ok(existsSync('src/'+path), path))
    for (const origin of family.targets) {
      assert.ok(targetIds.has(origin), origin)
      assert.ok(!claimedTargets.has(origin), origin)
      claimedTargets.set(origin,family.id)
      const actor = targets.find(t => t.id === origin).battleId
      entries.forEach(r => assert.ok(cueForActor(r,actor), origin + ' uses ' + actor))
    }
    for (const binding of family.forms) {
      assert.ok(!claimedActors.has(binding.actorId), binding.actorId)
      claimedActors.set(binding.actorId,family.id)
      assert.equal(binding.cues.length, 3)
      binding.cues.forEach((cue,i) => assert.equal(cueForActor(entries[i],binding.actorId),cue))
    }
    for (const a of entries) {
      const tier = tiers[a.tier-1], p = a.activation, s = a.safety, d = a.damage, v = a.presentation
      assert.equal(a.status,'draft')
      for (const key of ['minLevel','danger','cost','xpMultiplier']) assert.equal(a[key],tier[key],a.id)
      for (const message of [a.name,a.description,a.counterplay,p.condition,v.warning]) assert.ok(message.trim(),a.id)
      assert.equal(p.owner,'primary-target-actor')
      assert.ok(p.skipIf.includes('protected-route-unreachable'))
      assert.ok(p.probability > 0 && p.probability <= 1)
      assert.ok(v.warningMs >= 800 && v.warningMs <= p.durationMs)
      assert.ok(p.durationMs < p.cooldownMs && s.openingMs >= 800)
      assert.ok(s.reposition || s.dodge)
      assert.ok(!a.defense.justGuard || a.defense.guard)
      for (const [key,value] of Object.entries(d.area)) {
        if (key !== 'shape') assert.ok(Number.isFinite(value) && value > 0, a.id)
      }
      if (d.area.shape === 'ring') assert.ok(d.area.innerM < d.area.radiusM)
      if (d.area.shape === 'fan') assert.ok(d.area.angleDeg < 360)
      if (d.mode === 'inherit') {
        assert.deepEqual([d.base,d.maxHits,d.hitDamage],[null,null,null])
        assert.equal(d.source, 'native-actor-cue')
        assert.equal(a.defense.mode,'inherit')
      } else {
        assert.ok(Number.isSafeInteger(d.base) && d.base >= 0 && d.base <= 91)
        assert.equal(d.hitDamage.length, d.maxHits)
        assert.equal(d.hitDamage.reduce((sum,n) => n + sum,0),d.base)
        assert.equal(d.source,'specific-instance')
      }
      if (s.tags.includes('protected-route')) {
        for (const tag of ['ground','control','visibility']) assert.ok(s.excludesTags.includes(tag))
      }
      assert.doesNotThrow(() => structuredClone(a))
      assert.ok(Object.isFrozen(a) && Object.isFrozen(a.formBindings) && Object.isFrozen(d.area))
    }
  }
  assert.deepEqual(new Set(claimedTargets.keys()), targetIds)
  for (const [wrapper, members] of Object.entries(composites)) {
    assert.ok(members.every(id => families.some(f => f.id === id)), wrapper)
    assert.ok(!claimedTargets.has(wrapper) && !claimedActors.has(wrapper), wrapper)
  }
  // All published objective IDs are either explicitly bound forms or wrapper encounters.
  for (const { monster } of [...quests,...onslaughtQuests]) {
    assert.ok(claimedActors.has(monster.id) || Object.hasOwn(composites,monster.id),monster.id)
  }
  const maple = rows.find(a => a.id === 'specific-momimomi-g-true-rustle')
  assert.deepEqual(maple.damage.area,{shape:'outside-circle',radiusM:6})
  assert.equal(maple.safety.dodge,false)
  assert.ok(maple.excludes.includes('ankoku'))
  assert.deepEqual(rows.filter(a => a.familyId === 'ganmel').map(a => cueForActor(a,'ganmel')),['charge','slam','berserk'])
  assert.equal(cueForActor(maple,'emperor-mr4-momimomi'),'hide')
  assert.equal(cueForActor(maple,'summit-trio'),undefined)
  const registry = { version:'test-stage7', definitions:rows, implemented:new Set() }
  assert.deepEqual(registered(registry),[],'drafts are never available for generation')
  const ganmel = targets.find(t => t.id === 'ganmel')
  for (const a of rows.filter(r => r.familyId === 'ganmel')) {
    // Exercise the generator using a mock availability flag, not a registered handler.
    const available = registered({ ...registry, implemented:new Set([handlerKey(a)]) })
    const actual = difficulty(a.minLevel,progressionRules)
    assert.ok(actual.budget >= a.cost)
    const pendingPolicy = lv => ({ ...difficulty(lv,progressionRules), maxDanger:3 })
    assert.equal(drawAnomalies(available,[ganmel],fields[0],pendingPolicy(a.minLevel-1),()=>0).length,0)
    assert.equal(drawAnomalies(available,[ganmel],fields[0],pendingPolicy(a.minLevel),()=>0)[0]?.id,a.id)
    assert.equal(drawAnomalies(available,[ganmel],fields[0],actual,()=>0)[0]?.id,a.id,'tier becomes available at its declared level')
  }
  if (process.env.STAGE6_VERIFY === '1') {
    const { createCommonRegistry } = await server.ssrLoadModule('/src/investigation/common-anomalies/registry.ts')
    const { definitions, implemented } = createCommonRegistry({external: rows}).questRegistry()
    assert.equal(implemented.size,0)
    assert.equal(definitions.filter(d => d.kind==='monster').length,rows.length)
    assert.ok(definitions.find(d => d.id===maple.id).excludes.includes('genwaku'))
    assert.ok(definitions.find(d => d.id==='genwaku').excludes.includes(maple.id))
    assert.ok(definitions.find(d => d.id===maple.id).excludes.includes('kyuuin'))
    const allIds = new Set(definitions.map(d => d.id))
    rows.flatMap(a => a.excludes).forEach(id => assert.ok(allIds.has(id),id))
    console.log('Stage 6 external registry and reciprocal exclusions passed.')
  }
  console.log(`Stage 7 catalog passes: ${rows.length} definitions / ${families.length} families / ${claimedTargets.size} generation targets / ${claimedActors.size} actor IDs / ${Object.keys(composites).length} composite IDs.`)
} finally {
  await server.close()
}
