import assert from 'node:assert/strict'
import test from 'node:test'
import { FIELD_ANOMALY_RULES as rules } from '../src/investigation/data/anomalies/field-contract.ts'
import { FIELD_COMMON_ANOMALIES as common } from '../src/investigation/data/anomalies/field-common/definitions.ts'
import { FIELD_SPECIFIC_ANOMALIES as specific } from '../src/investigation/data/anomalies/field-specific/definitions.ts'
import { FIELD_ANOMALY_PROFILES as fields } from '../src/investigation/data/fields/field-anomaly-profiles.ts'
import {createServer} from 'vite'

const server=await createServer({server:{middlewareMode:true},logLevel:'error'})
const {fieldFor}=await server.ssrLoadModule('/src/fields.ts').finally(()=>server.close())

const all = [...common, ...specific]
const sum = (array, fn) => array.reduce((total, entry) => total + Number(fn(entry)), 0)

test('catalog quotas, stable IDs, unlock boundaries and dormant data', () => {
  assert.equal(common.length, 20)
  assert.equal(specific.length, 27)
  assert.equal(Object.keys(fields).length, 9)
  assert.equal(new Set(all.map(a => a.id)).size, all.length)
  for (const a of all) {
    assert.match(a.id, /^field\.(?:\d{3}\.)?[a-z-]+$/)
    assert.equal(a.revision, 1)
    assert.ok(a.name && a.effect && a.counterplay)
    assert.equal(a.enabled, false)
    assert.ok(a.fieldIds.length && new Set(a.fieldIds).size === a.fieldIds.length)
    if (a.kind === 'field-specific') {
      assert.equal(a.fieldIds.length, 1)
      assert.ok(a.id.startsWith(`field.${a.fieldIds[0].slice(-3)}.`))
    }
  }
  assert.ok(common.every(a => a.kind === 'field-common'))
  assert.ok(specific.every(a => a.kind === 'field-specific'))
  for (const handler of ['periodic-floor', 'moving-line', 'shifting-refuge', 'local-phenomenon']) {
    assert.equal(sum(common, a => a.handler === handler), 5)
  }
  for (const [level, expected] of [[19,0],[20,5],[29,5],[30,11],[39,11],[40,15],[49,15],[50,20]]) {
    assert.equal(sum(common, a => a.unlockLevel <= level), expected, `common Lv.${level}`)
  }
  for (const id of Object.keys(fields)) {
    const group = specific.filter(a => a.fieldIds.includes(id))
    assert.deepEqual(group.map(a => a.unlockLevel).sort((a,b) => a-b), [40,100,200])
  }
  assert.equal(rules.maxEquipped, 1)
  assert.ok(all.every(a => a.conflicts.exclusionGroup === 'investigation.field'))
})

test('field profiles agree with game geometry, fog, lighting and landscape camera', () => {
  for (const [id, f] of Object.entries(fields)) {
    const source = fieldFor(id)
    assert.equal(source.id, id)
    assert.equal(f.fieldId, id)
    assert.deepEqual(f.boundary, { shape: source.boundary ?? 'circle', radiusM: source.radius })
    assert.deepEqual(f.fog, source.fog)
    assert.equal(f.lighting.fill, source.lighting.fill)
    assert.equal(f.lighting.sun, source.lighting.sun?.intensity ?? 2.5)
    assert.equal(f.camera.pitch, source.camera?.pitch ?? .37)
    assert.equal(f.camera.focusY, source.camera?.focusHeight.landscape ?? 1.58)
    assert.equal(f.camera.landscapeDistanceM, source.camera?.distance.landscape ?? 7.45)
    for (const [anchor, { axis, slotsXZ }] of Object.entries(f.anchors)) {
      assert.ok(axis === 'x' || axis === 'z')
      assert.ok(slotsXZ.length >= 2, `${id} ${anchor}`)
      assert.equal(new Set(slotsXZ.map(v => v.join(','))).size, slotsXZ.length)
      for (const [x, z] of slotsXZ) {
        const distance = f.boundary.shape === 'circle' ? Math.hypot(x,z) : Math.max(Math.abs(x),Math.abs(z))
        assert.ok(Number.isFinite(distance) && distance <= f.boundary.radiusM - rules.coexistence.minEdgeClearanceM)
      }
    }
  }
})

test('placement prerequisites, bounds and planned visual budgets', () => {
  for (const a of all) {
    const r = a.range
    for (const id of a.fieldIds) {
      assert.ok(Object.hasOwn(fields, id), `${a.id}: unknown field ${id}`)
      const f = fields[id]
      const anchor = f.anchors[r.anchor]
      assert.ok(anchor, `${a.id}: ${id} lacks anchor ${r.anchor}`)
      if (r.placement === 'sequence') assert.ok(anchor.slotsXZ.length >= a.phases.pulses)
      const arenaArea = (f.boundary.shape === 'circle' ? Math.PI : 4) * f.boundary.radiusM ** 2
      const footprint = r.shape === 'disc' ? Math.PI * r.radiusM ** 2
        : r.shape === 'annulus' ? Math.PI * r.outerRadiusM ** 2
          : r.shape === 'band' ? r.lengthM * (r.halfWidthM * 2 + (r.travelM ?? 0))
            : Math.PI * r.footprintRadiusM ** 2
      assert.ok(footprint / arenaArea <= rules.coexistence.maxFootprintRatio, `${a.id}: ${id} too large`)
    }
    if (r.shape === 'annulus') assert.ok(r.innerRadiusM > 0 && r.innerRadiusM < r.outerRadiusM)
    if (r.shape === 'refuge-pair') {
      assert.ok(r.refugeRadiusM >= rules.coexistence.minSafeRadiusM)
      assert.ok(r.footprintRadiusM >= r.refugeRadiusM * 2)
    }
    if (r.placement.startsWith('sweep')) {
      assert.ok(r.travelM > 0 && r.shape === 'band')
      assert.equal(a.mobile.movingZones, 1)
    } else {
      assert.equal(a.mobile.movingZones, 0)
    }
    if (r.placement === 'snapshot-offset') assert.ok(r.targetOffsetM >= 4)
    assert.ok(r.maxZones <= rules.mobile.maxFieldZones)
    assert.ok(a.mobile.movingZones <= rules.mobile.maxMovingZones)
    assert.ok(a.mobile.majorWarnings <= rules.mobile.maxMajorWarnings)
    assert.ok(a.telegraphStyle)
  }
})

test('timing, protected windows, damage budgets, XP and time multipliers', () => {
  const baseCap = {1: 10, 2: 20, 3: 30}
  assert.equal(rules.coexistence.useMonsterLevelDamageMultiplier, false)
  assert.equal(rules.coexistence.countHitsAcrossAllPulses, true)
  for (const a of all) {
    const { trigger: t, phases: p, damage: d } = a
    assert.ok(Number.isFinite(a.xpMultiplier) && a.xpMultiplier >= 1 && a.xpMultiplier <= 1.08)
    assert.ok(Number.isFinite(a.timeLimitMultiplier) && a.timeLimitMultiplier >= 1.00 && a.timeLimitMultiplier <= 1.30)
    assert.ok(t.firstEligibleS >= 10 && t.maxPending === 1 && t.expireAfterS > 0)
    assert.ok(t.minIdleS >= rules.coexistence.minClearAttackWindowS)
    assert.ok(p.telegraphS >= 1.6 && p.activeS > 0)
    assert.ok(p.pulses === 1 ? p.pulseIntervalS === 0 : p.pulseIntervalS >= Math.max(p.telegraphS, p.activeS))
    const effectSpan = p.telegraphS + p.activeS + (p.pulses - 1) * p.pulseIntervalS
    assert.ok(t.minIntervalS >= effectSpan + t.minIdleS)
    assert.ok(d.base * d.maxHitsPerActivation <= baseCap[a.danger], a.id)
    if (d.unit === 'statusOnly') {
      assert.equal(d.base, 0)
      assert.equal(d.maxHitsPerActivation, 0)
      assert.ok(a.status?.multiplier >= .9 && a.status?.maxDurationS <= p.activeS)
    } else {
      assert.ok(d.base > 0 && a.defense.guard && a.defense.justGuard && a.defense.evade)
      if (d.unit === 'tick') assert.ok(d.intervalS >= .5 && d.intervalS < p.activeS)
    }
    assert.ok(a.conflicts.forbiddenTags.includes('arena-wide-attack'))
    assert.ok(a.conflicts.forbiddenTags.includes('visibility-denial'))
    assert.ok(rules.universalProtectedWindows.every(w => a.conflicts.requiresProtectedWindows.includes(w)))
    assert.ok(a.cost >= 2 && a.cost <= 5)
    assert.deepEqual(JSON.parse(JSON.stringify(a)), a)
  }
})
