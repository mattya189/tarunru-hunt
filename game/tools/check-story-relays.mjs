// Exercise the ordinary departure, transition and result with the release's ten sequential hunts.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const lineups={
  'emperor-mr4-shore-trio':['MON_001_OVERGROWTH','earth-utsumania','kogobon'],
  'emperor-mr4-shore-duo':['earth-wraith','shikouki'],
  'emperor-mr4-heian-duo':['revotenshi','earth-galdhand'],
  'emperor-mr4-jungle-wings':Array(3).fill('revotenshi-variant'),
  'kouper-raven-duo':['kouper-toiper','terracular-raven'],
  'summit-trio':['wanda-butterfly-king','shikouki','kabamagia'],
  'earth-tarunru-duo':Array(2).fill('monster001'),
  'earth-ganmel-trio':Array(3).fill('ganmel'),
  'earth-kaba-waves':Array(6).fill('kabamagia'),
  'cactus-revenge':Array(3).fill('MON_001')
}
const server=await createServer({plugins:[{name:'relay-test-selector',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/main.ts'))return
  const marker='    const recoverAudio=()=>{'
  assert.ok(code.includes(marker))
  return code.replace(marker,`    if(testMode) Object.assign(window,{selectRelay(id:string){
    const group=[...quests,...onslaughtQuests,...guildStories.flatMap(story=>story.quests.map(q=>q.hunt))].find(q=>q.monster.id===id)
    if(!group)throw Error('Missing relay '+id)
    selectedMonster=group.monster;ui.selectMonster(selectedMonster);switchTo('hunters')
  }})
`+marker)
}}],server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'})
await server.listen()
let browser
try{
  const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [id,lineup] of Object.entries(lineups)){
    const page=await browser.newPage({viewport:{width:844,height:390}})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('https://**/*',route=>route.abort())
    await page.addInitScript(()=>{
      localStorage.setItem('megane-hunt-veteran-revotenshi-v1',JSON.stringify({result:'victory'}))
      localStorage.setItem('shiosai-quality','minimum')
      localStorage.setItem('megane-hunt:first-quest-controls:v1','1')
    })
    try{
      await page.goto(server.resolvedUrls.local[0]+'?test')
      await page.waitForFunction(()=>window.selectRelay)
      await page.evaluate(id=>window.selectRelay(id),id)
      await page.locator('[data-cmd=deploy]').click()
      let field
      for(const [index,actor] of lineup.entries()){
        await page.waitForFunction(i=>document.body.dataset.screen==='battle'&&huntTest.progress()?.index===i,index,{timeout:60000})
        const state=await page.evaluate(()=>{
          const {battle:b}=huntTest
          return {id:b.monster.data.id,field:b.field.data.id,remaining:b.remainingPotions,total:huntTest.progress().total,
            objectives:b.reticleTargets.length}
        })
        assert.equal(state.id,actor);assert.equal(state.total,lineup.length);assert.equal(state.objectives,1)
        field??=state.field;assert.equal(state.field,field)
        if(index)assert.equal(state.remaining,2)
        // Inject the win only. Cross-stage carry, introduction, stage loading and settlement run normally.
        await page.evaluate(()=>{huntTest.battle.remainingPotions=2;huntTest.battle.outcome='victory'})
      }
      await page.waitForFunction(()=>document.body.dataset.screen==='victory',null,{timeout:30000})
      assert.deepEqual(errors,[])
      console.log(JSON.stringify({id,stages:lineup.length,field}))
    }finally{await page.close()}
  }
}finally{await browser?.close();await server.close()}
