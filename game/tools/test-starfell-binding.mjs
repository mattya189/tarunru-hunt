import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server=await createServer({server:{middlewareMode:true},appType:'custom'})
try {
  const {StarfellBattle}=await server.ssrLoadModule('/src/starfell/battle.ts')
  const b=Object.create(StarfellBattle.prototype)
  Object.assign(b,{elapsed:0,bindingsEnd:-Infinity,outcome:null,fx:{ring(){}}})
  b.applyBinding('guarded')
  assert.equal(b.movementPenalty,1)
  b.applyBinding('hit')
  assert.equal(b.movementPenalty,.2)
  assert.equal(b.dodgeLockSeconds,2)
  b.elapsed=1.99
  assert.equal(b.movementPenalty,.2)
  assert.ok(b.dodgeLockSeconds>0)
  b.elapsed=2
  assert.equal(b.dodgeLockSeconds,0)
  assert.equal(b.movementPenalty,.65)
  assert.match(b.statusNotice,/8秒.*回避可能/)
  b.elapsed=6
  b.applyBinding('hit')
  assert.equal(b.bindingsEnd,10,'subsequent hits do not extend the effect')
  b.elapsed=10
  assert.equal(b.movementPenalty,1)
  assert.equal(b.dodgeLockSeconds,0)
  assert.equal(b.statusNotice,'')
  b.elapsed=12.99
  b.applyBinding('hit')
  assert.equal(b.movementPenalty,1,'existing post-binding protection still applies')
  b.elapsed=13
  b.applyBinding('hit')
  assert.equal(b.dodgeLockSeconds,2)
  console.log('Starfell guard, hard lock, slow, expiry and reapplication passed.')
} finally {
  await server.close()
}
