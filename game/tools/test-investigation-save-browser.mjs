import assert from 'node:assert/strict'
import { createServer } from 'vite'
const { chromium } = await import(process.env.HUNT_PLAYWRIGHT ?? 'playwright')
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, optimizeDeps: { noDiscovery: true } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.HUNT_CHROMIUM, args: ['--no-sandbox'] })
  const ctx = await browser.newContext()
  const url = server.resolvedUrls.local[0]
  const makePage = async () => {
    const page = await ctx.newPage()
    await page.route(url, route => route.fulfill({ contentType: 'text/html', body: '<title>Test</title>' }))
    await page.goto(url)
    return page
  }
  const page = await makePage()
  const second = await makePage()
  const profile = () => page.evaluate(async () =>
    (await import('/src/investigation/progression/storage.ts')).getInvestigationProfile())
  const seed = raw => page.evaluate(async raw => {
    const open = indexedDB.open('megane-hunt-investigation-progression')
    await new Promise(resolve => { open.onsuccess = resolve })
    const db = open.result
    const tx = db.transaction('profile', 'readwrite')
    tx.objectStore('profile').put(raw, 'player')
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = reject })
    db.close()
  }, raw)
  const result = {
    runId: 'first', hunterId: 'greatsword', outcome: 'clear', elapsedMs: 80000,
    quest: {
      level: 1, targets: [{ monsterId: 'mascute', stars: 2 }], timeLimitMs: 100000,
      commonDanger: 0, commonCost: 0, monsterAnomaly: 0, fieldAnomaly: 0, timePressure: 0,
    },
  }
  const settle = (p, r) => p.evaluate(async input =>
    (await import('/src/investigation/progression/storage.ts')).settleInvestigation(input), r)
  await page.evaluate(() => localStorage.setItem('megane-hunt-guild-v1:earth-invasion', 'existing'))
  assert.equal((await profile()).level, '1')
  for (const [level, price, award] of [[1,100,100],[100,398,199],[500,1797,599],[999,4392,1098],
    [1000,4396,1099],[1001,4396,1099],[10000,4396,1099]]) {
    await seed({ version: 0, level, xp: price - 1 })
    const before = await profile()
    const input = { ...result, runId: 'boundary-' + level, quest: { ...result.quest, level } }
    const receipt = await settle(page, input)
    assert.equal(receipt.gainedXp, award)
    assert.equal(receipt.levelAfter, String(level + 1))
    assert.equal(receipt.xpAfter, String(award - 1))
    await page.reload()
    const saved = await profile()
    assert.equal(saved.totalXp, String(BigInt(before.totalXp) + BigInt(award)))
    assert.equal(saved.level, receipt.levelAfter)
    assert.equal(saved.xp, receipt.xpAfter)
    assert.equal(saved.unlocks.includes('infinite-investigation'), level + 1 >= 1000)
    assert.deepEqual(await settle(page, input), receipt)
    assert.deepEqual(await profile(), saved)
  }

  await seed({ version: 0, level: 19, xp: 0 })
  const elite = { ...result, runId: 'multi-level', quest: { ...result.quest, level: 1000,
    targets: Array.from({ length: 3 }, () => ({ monsterId: 'mascute', stars: 4 })), monsterAnomaly: 10 } }
  const copies = await Promise.all(Array.from({ length: 100 }, (_, i) => settle(i % 2 ? second : page, elite)))
  assert.ok(Number(copies[0].levelAfter) >= 40)
  assert.deepEqual(copies[0].newlyUnlocked.slice(0,3), ['common-field-anomaly','monster-anomaly','field-specific-anomaly'])
  for (const receipt of copies) assert.deepEqual(receipt, copies[0])
  const once = await profile()
  assert.equal(once.totalXp, String(BigInt(copies[0].gainedXp) + BigInt(await page.evaluate(async () =>
    String((await import('/src/investigation/progression/rules.ts')).totalAtLevel(19))))))
  assert.equal(once.clears, '1')
  assert.equal(once.highestClearedLevel, '1000')
  assert.deepEqual(once.hunterClears, { greatsword: '1' })
  assert.deepEqual(once.monsterKills, { mascute: '3' })

  const death = { ...elite, runId: 'death', outcome: 'death', defeatedOnFailure: ['mascute'] }
  const timeout = { ...elite, runId: 'timeout', elapsedMs: 100000 }
  for (const receipt of await Promise.all([settle(page, death), settle(second, timeout)])) {
    assert.equal(receipt.gainedXp, 0)
    assert.equal(receipt.grade, null)
  }
  const after = await profile()
  assert.deepEqual(after, { ...once, failures: '2', monsterKills: { mascute: '4' } })
  await assert.rejects(settle(page, { ...death, runId: 'retry', defeatedOnFailure: ['unknown'] }))
  assert.deepEqual(await profile(), after)
  assert.equal((await settle(page, { ...death, runId: 'retry' })).outcome, 'death')

  // Force failure after profile.put has been queued; both the profile and receipt must roll back.
  await page.evaluate(() => { window.originalAdd = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = () => { throw new DOMException('simulated quota', 'QuotaExceededError') } })
  const beforeAbort = await profile()
  await assert.rejects(settle(page, { ...elite, runId: 'quota' }), /simulated quota/)
  assert.deepEqual(await profile(), beforeAbort)
  await page.evaluate(() => { IDBObjectStore.prototype.add = window.originalAdd })
  await settle(page, { ...elite, runId: 'quota' })
  assert.equal((await profile()).clears, '2')

  for (const raw of [{ version: 2 }, { level: -1 }, { totalXp: NaN }, { monsterKills: { mascute: -1 } },
    { ...once, level: '999' }]) {
    await seed(raw)
    await assert.rejects(profile())
    await assert.rejects(settle(page, { ...result, runId: 'invalid-save' }))
  }
  const huge = '1' + '0'.repeat(100)
  await seed({ level: huge, xp: 4395 })
  const high = await settle(page, { ...elite, runId: 'huge', quest: { ...result.quest, level: huge } })
  assert.equal(high.levelAfter, String(BigInt(huge) + 1n))
  assert.equal(high.xpAfter, '1098')
  await page.reload()
  assert.equal((await profile()).level, high.levelAfter)
  assert.equal(await page.evaluate(() => localStorage.getItem('megane-hunt-guild-v1:earth-invasion')), 'existing')
  console.log('Seven boundary saves/reloads, 100 cross-tab retries, distinct runs, migration, atomic rollback, invalid saves and 101-digit levels passed.')
} finally {
  await browser?.close()
  await server.close()
}
