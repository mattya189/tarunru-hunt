// Compare against a clean worktree of the release. No networking, score submission or real saves.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
if(!process.argv[2])throw Error('Pass the baseline game directory')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox']})
async function collect(root){
  const cacheDir=mkdtempSync(tmpdir()+'/megane-parity-')
  const server=await createServer({root,cacheDir,server:{port:0,host:'127.0.0.1',watch:null,hmr:false},logLevel:'error'})
  const rows=[]
  let page
  try{
    await server.listen()
    async function fresh(){
      await page?.close()
      page=await browser.newPage()
      await page.route('https://**/*',route=>route.abort())
      await page.addInitScript(()=>{
        // AerialThorns captures its RNG at construction, before runBatch installs its seeded stream.
        const original=Math.random
        let active=original
        function delegated(){return active()}
        Object.defineProperty(Math,'random',{configurable:true,get:()=>active===original?delegated:active,set:f=>{active=f===delegated?original:f}})
      })
      await page.goto(server.resolvedUrls.local[0]+'?test&balance-harness')
      await page.waitForFunction(()=>window.huntBalance)
    }
    await fresh()
    const ids=await page.evaluate(()=>window.huntBalance.catalog.map(c=>c.id))
    for(const [index,scene] of ['balance-fixed',...ids].entries()){
      if(index&&index%4===0)await fresh()
      const check=async()=>{
        await page.evaluate(id=>huntBalance.load(id),scene)
        return page.evaluate(async scene=>{
          const {runBatch}=await import('/tools/balance-policy.mjs')
          const ids=scene==='balance-fixed'?['greatsword','flare','reaper','mimic','prankster','sniper','naganotama','tachi']:['greatsword']
          const rows=[]
          const {battle}=await huntBalance.equip('greatsword')
          const step=battle.update
          let previous,responded=false
          // Test the active actors, including group controllers whose host has no boss moves of its own.
          battle.update=function(...args){
            const result=step.apply(this,args)
            if(!responded){
              const targets=this.opponents??this.activeOpponents??[this]
              const snapshot=Array.from(targets,e=>[e.bossState,e.m.x.toFixed(2),e.m.z.toFixed(2),e.callout,e.attack?.id]).flat().join('|')
              if(previous!==undefined&&previous!==snapshot)responded=true
              previous=snapshot
            }
            return result
          }
          try{for(const id of ids){
            const batch=await runBatch({id,profile:'core',limit:30,seeds:scene==='emperor-mr4-shore-trio'?[1,2,3,4,5]:[2654435761]})
            for(const row of batch){
              if(!Number.isFinite(row.damage)||row.combatTime<=0)throw Error('Invalid simulation '+scene)
              rows.push(row)
            }
          }
          }finally{battle.update=step}
          if(scene!=='balance-fixed'&&!responded)throw Error('AI did not change state or position: '+scene)
          return rows
        },scene)
      }
      // External to the simulation thread so a synchronous AI spin cannot suppress the timeout.
      let timer
      try{rows.push(...await Promise.race([check(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Encounter timeout '+scene)),45000)})]))}
      finally{clearTimeout(timer)}
    }
    return rows
  }finally{await page?.close();await server.close();rmSync(cacheDir,{recursive:true,force:true})}
}
try{
  const before=await collect(resolve(process.argv[2])),after=await collect(process.cwd())
  assert.equal(after.length,before.length)
  const changes=[]
  for(const [i,row] of after.entries()){
    const keys=Object.keys(row).filter(k=>JSON.stringify(row[k])!==JSON.stringify(before[i][k]))
    if(keys.length)changes.push({encounter:row.encounter,id:row.id,seed:row.seed,keys})
  }
  console.log(JSON.stringify({compared:after.length,changed:changes}))
  assert.deepEqual(changes,[])
}finally{await browser.close()}
