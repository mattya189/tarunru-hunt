// Run against a local PostgREST endpoint or an isolated test queue. No ranked API calls.
import assert from 'node:assert/strict'
const url=process.env.COOP_RPC??'http://127.0.0.1:7788/'
const tokens=Array.from({length:8},()=>crypto.randomUUID())
const call=async(i,p_action,p_data={})=>{
  const res=await fetch(url,{method:'POST',headers:{'content-type':'application/json',apikey:process.env.COOP_KEY??'local'},
    body:JSON.stringify({p_token:tokens[i],p_action,p_data}),signal:AbortSignal.timeout(20000)})
  if(!res.ok)throw Error(await res.text())
  return res.json()
}
const profile={name:'接続試験',hunter:'greatsword'}
const base={version:crypto.randomUUID(),grade:'1',mode:'random',listed:true,ids:['a','b'],profile}
try {
 const h=await call(0,'join',base)
 const g=await call(1,'join',{...base,ids:['b','c']})
 assert.equal(h.room,g.room)
 assert.deepEqual(g.pool,['b'])
 const other=await call(4,'join',{...base,ids:['a']})
 assert.notEqual(h.room,other.room)
 await assert.rejects(call(4,'offer',{peer:g.self,generation:crypto.randomUUID()}).then(async()=>{if(!(await call(1,'poll')).members[1].generation)throw Error('isolated')}))
 const generation=crypto.randomUUID()
 await call(0,'offer',{peer:g.self,generation,signal:{sdp:'test'}})
 assert.equal((await call(1,'poll')).members[1].signal.sdp,'test')
 await call(1,'answer',{generation,signal:{sdp:'reply'}})
 assert.equal((await call(0,'poll')).members[1].signal.sdp,'reply')
 const room={...base,room:h.room}
 const party=await Promise.all([2,3].map(i=>call(i,'join',room)))
 await assert.rejects(call(5,'join',room))
 const members=[h.self,g.self,...party.map(x=>x.self)]
 await assert.rejects(call(1,'start',{members}))
 await assert.rejects(call(0,'start',{members}))
 await Promise.all([0,1,2,3].map(i=>call(i,'ready',{ready:true})))
 assert.ok((await call(0,'start',{members})).started)
 await call(2,'leave')
 await assert.rejects(call(5,'join',room))
 await call(0,'leave')
 await assert.rejects(call(1,'poll'))
 console.log('OK 4 seats, common pool, privacy, signaling, readiness, closure, no late join')
} finally {await Promise.allSettled([0,4].map(i=>call(i,'leave')))}
