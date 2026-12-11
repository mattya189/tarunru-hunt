import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {readFileSync} from 'node:fs'
import {compileSkins} from '../build/skins.mjs'

const server=await createServer({server:{middlewareMode:true},optimizeDeps:{noDiscovery:true}})
try{
  const {AssetRequests}=await server.ssrLoadModule('/src/content/requests.ts')
  const loads=[],gates=new Map()
  const pool=new AssetRequests((key,signal)=>{
    loads.push(key)
    return new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
      gates.set(key,()=>resolve(key))
    })
  },()=>2,4,2)
  const cancel=new AbortController(),first=pool.get('a',0,cancel.signal)
  const remaining=pool.get('a'),speculative=pool.get('b'),priority=pool.get('c',1)
  cancel.abort()
  await assert.rejects(first)
  assert.deepEqual(loads,['a','c'])
  gates.get('a')();assert.equal(await remaining,'a')
  gates.get('c')();await priority
  gates.get('b')();await speculative
  assert.deepEqual(pool.usage,{active:0,requests:0,retainedBytes:4,items:2})
  assert.equal(await pool.get('b'),'b')
  const {CharacterRegistry}=await server.ssrLoadModule('/src/content/registry.ts')
  const data=JSON.parse(readFileSync('src/content/base-catalog.json'))
  assert.throws(()=>new CharacterRegistry([...data.cards,data.cards[0]],data.quests))
  assert.throws(()=>new CharacterRegistry([{...data.cards[0],quests:['unregistered']}],data.quests))
  const skin={id:'qa',owner:'hunter/greatsword',name:'試験',unlock:{type:'default'},appearance:{layers:[{slot:'palette',color:'#ABCDEF'}]}}
  assert.ok(compileSkins([skin]).files.size)
  assert.throws(()=>compileSkins([skin,skin]))
  assert.throws(()=>compileSkins([{...skin,hp:4}]))
  assert.throws(()=>compileSkins([{...skin,appearance:{layers:[{slot:'model',path:'bad.glb'}]}}],()=>false))
  assert.throws(()=>compileSkins([{...skin,appearance:{layers:[{slot:'palette',color:'#ABCDEF',damage:9}]}}]))
  console.log('Registry, skin schema, resource sharing, cancellation, priority and eviction OK')
}finally{await server.close()}
