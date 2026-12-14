import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
try {
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true})
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader Error'))errors.push(m.text())})
  await page.route('https://*.supabase.co/**',r=>r.abort())
  await page.addInitScript(quality=>{
    localStorage.setItem('shiosai-quality',quality)
  },process.env.HUNT_QUALITY??'low')
  const tap=s=>page.locator(s).first().tap()
  const cmd=s=>tap('[data-cmd="'+s+'"]')
  const state=screen=>page.waitForFunction(s=>document.body.dataset.screen===s,screen,{timeout:60000})
  await page.goto(server.resolvedUrls.local[0]+'?test')
  await state('title')
  await cmd('quest-menu')
  await cmd('event')
  await tap('[data-event-quest="school-tarunru"]')
  await state('quest')
  assert.match(await page.locator('#panel').innerText(),/葡萄の丘学園・グラウンド/)
  await cmd('start')
  await cmd('deploy')
  await state('battle')
  await page.waitForFunction(()=>huntTest.battle.elapsed>.25)
  const result=await page.evaluate(async()=>{
    const {isRankedQuest,visibleEvents}=await import('/src/quests.ts')
    const {field,questData}=huntTest.battle
    const quest=visibleEvents.find(q=>q.monster.id===questData.id)
    return [field.data.id,questData.id,isRankedQuest(quest),
      field.blocksGround(24,24,.5),field.blocksGround(25,0,.5),
      field.height(24,24),field.height(0,0),field.obstacles.length]
  })
  assert.deepEqual(result,['FIELD_010','school-tarunru',false,false,true,0,0,0])
  assert.deepEqual(errors,[])
  console.log('School event passed',result)
} finally {await browser.close();await server.close()}
