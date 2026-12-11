import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{port:0,host:'127.0.0.1',watch:null,hmr:false},logLevel:'error'})
await server.listen()
let browser
try{
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const page=await browser.newPage()
  await page.goto(server.resolvedUrls.local[0]+'?test&balance-harness')
  await page.waitForFunction(()=>window.huntBalance)
  for(const [level,rank] of [[undefined,1],[1000,3]]){
    const checks=await page.evaluate(async ([lv,r])=>(await import('/tools/investigation-specific-scenarios.mjs')).checkCombat(huntBalance,lv??undefined,r),[level,rank])
    console.log(JSON.stringify({level:level??'unlock',rank,checks:checks.length}))
  }
}finally{await browser?.close();await server.close()}
