import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname,resolve } from 'node:path'
const env=process.env
const cli=Object.fromEntries(process.argv.slice(2).map(p=>p.split('=')))
const parse=(key,def)=>cli[key]?.split(',')??def
const ids=parse('--hunters',['greatsword','flare','reaper','mimic','prankster','sniper','naganotama','tachi'])
const profiles=parse('--profiles',['beginner','basic','core','full','expert'])
const count=Number(cli['--seeds']??30),start=Number(cli['--start']??0),jobs=Number(cli['--jobs']??4)
const out=resolve(cli['--out']??'balance-results.jsonl')
mkdirSync(dirname(out),{recursive:true})
const origin=env.HUNT_URL??'http://127.0.0.1:5195'
const base=origin+'/?balance-harness&test'
const {chromium}=await import(env.HUNT_PLAYWRIGHT??'playwright')
const executablePath=env.HUNT_CHROMIUM
const browser=await chromium.launch({executablePath,args:['--no-sandbox','--no-zygote','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--renderer-process-limit='+Math.max(jobs+3,9)]})
const makePage=async()=>{
  const page=await browser.newPage({viewport:{width:950,height:520},hasTouch:true})
  page.on('pageerror',e=>console.error('PAGE',e.message))
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')||!r.request().url().startsWith('http')?r.continue():r.abort())
  await page.goto(base)
  await page.waitForFunction(()=>window.huntBalance,{},{timeout:45000})
  return page
}
try{
  const catalogPage=await makePage()
  const catalog=await catalogPage.evaluate(()=>window.huntBalance.catalog)
  await catalogPage.close()
  writeFileSync(out+'.catalog.json',JSON.stringify(catalog,null,2))
  if(cli['--catalog']==='1'){console.log(catalog.map(x=>[x.id,x.name,x.model].join('\t')).join('\n'));process.exitCode=0}
  else {
    const encounters=parse('--encounters',['balance-fixed',...catalog.map(x=>x.id)])
    const seeds=Array.from({length:count},(_,i)=>Math.imul(i+start+1,2654435761)>>>0)
    let finished=new Set()
    if(cli['--resume']==='1'){
      try {for(const line of readFileSync(out,'utf8').trim().split('\n')){const r=JSON.parse(line);finished.add([r.encounter,r.id,r.profile,r.seed].join('/'))}}catch{}
    }else writeFileSync(out,'')
    function todo(e,id,profile){return seeds.filter(seed=>!finished.has([e,id,profile,seed].join('/')))}
    const lanes=Math.min(jobs,ids.length,Number(cli['--lanes']??2))
    const work=encounters.flatMap(e=>Array.from({length:lanes},(_,lane)=>({e,lane,tasks:ids.filter((_,i)=>i%lanes===lane)
      .flatMap(id=>profiles.map(profile=>({id,profile,seeds:todo(e,id,profile)}))).filter(t=>t.seeds.length)}))).filter(t=>t.tasks.length)
    let cursor=0,success=0,failed=0
    await Promise.all(Array.from({length:jobs},async()=>{
      while(cursor<work.length){
        const {e,lane,tasks}=work[cursor++]
        let page
        try{
          page=await makePage()
          if(cli['--d-baseline']==='1' && e==='kogobon-d-infected'){
            // Only override the trial actor. The quest, pilot and seeds remain identical.
            await page.evaluate(async e=>{
              const {infectedKogobon}=await import('/src/kogobon/d-virus-config.ts')
              return window.huntBalance.load(e,{...infectedKogobon,hp:5400})
            },e)
          }else await page.evaluate(e=>window.huntBalance.load(e),e)
          for(const task of tasks){
            const rows=await page.evaluate(async args=>(await import('/tools/balance-policy.mjs')).runBatch(args),
              {...task,limit:Number(cli['--limit']??150),walkOnly:cli['--walk-only']==='1',trace:cli['--trace']==='1'})
            appendFileSync(out,rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
            success+=rows.length
            console.error(e,task.id,task.profile,'n='+rows.length,'wins='+rows.filter(r=>r.outcome==='victory').length,'dps='+(rows.reduce((n,r)=>n+r.dps,0)/rows.length).toFixed(1),'total='+success)
          }
        }catch(error){failed++;console.error('FAILED',e,lane,error.stack)}
        finally{await page?.close()}
      }
    }))
    console.error('completed',success,'failed work items',failed)
    if(failed)process.exitCode=1
  }
}finally{await browser.close()}
