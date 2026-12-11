// Install the examples in an isolated game root. Only the temporary build contains these IDs.
import assert from 'node:assert/strict'
import {mkdtempSync,cpSync,symlinkSync,mkdirSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {createServer} from 'vite'
const root=mkdtempSync(join(tmpdir(),'megane-examples-')),src=process.cwd()
let server,browser
try{
  for(const name of ['src','build','tools','package.json','vite.config.ts','tsconfig.json','index.html'])cpSync(join(src,name),join(root,name),{recursive:true})
  for(const name of ['node_modules','public'])symlinkSync(resolve(name),join(root,name),'dir')
  for(const [name,path] of Object.entries({abilities:'src/content/abilities/sample',hunter:'src/hunters/sample-swordsman',monster:'src/encounters/sample-shore-form',quest:'src/content/quests/sample-hunt',field:'src/content/fields/FIELD_1001',skin:'content/skins'})){
    const dest=join(root,path);mkdirSync(dest,{recursive:true});cpSync(join(src,'docs/templates',name),dest,{recursive:true})
  }
  const run=(command,args)=>execFileSync(command,args,{cwd:root,stdio:'inherit'})
  run(process.execPath,['tools/export-catalog.mjs','--write'])
  run(process.execPath,['tools/validate-content.mjs'])
  run(resolve('node_modules/.bin/tsc'),['--noEmit'])
  server=await createServer({root,cacheDir:join(root,'vite-cache'),server:{host:'127.0.0.1',port:0,hmr:false,watch:null,fs:{allow:[root,src,resolve('node_modules')]}},logLevel:'error'})
  await server.listen()
  const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:844,height:390}}),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('https://**/*',r=>r.abort())
  await page.goto(server.resolvedUrls.local[0]+'?test')
  const click=selector=>page.locator(selector).first().click()
  const directory=async(term,action)=>{
    await click('[data-directory]');await page.locator('dialog input[name=name]').fill(term)
    await click('dialog [data-cards] button')
    await page.getByRole('button',{name:action}).click()
  }
  await click('[data-cmd=quest-menu]');await directory('石浜の試験個体','クエスト詳細')
  await click('[data-cmd=start]');await directory('試験剣士','キャラクター詳細')
  await click('[data-wardrobe]');await click('dialog [data-cards] button')
  await page.getByRole('button',{name:'装備する',exact:true}).click()
  await click('[data-cmd=deploy]');await page.waitForSelector('body[data-screen=battle]')
  const state=await page.evaluate(()=>{
    const b=huntTest.battle,colors=[]
    b.hunter.appearanceTarget('weapon').traverse(n=>{if(n.material?.color)colors.push(n.material.color.getHex())})
    return {boss:b.questData.id,colors,skin:localStorage.getItem('megane-hunt-hunter-skin:sample-swordsman'),hp:b.weapon.hp}
  })
  assert.equal(state.boss,'sample-shore-form');assert.ok(state.colors.includes(0x174864));assert.equal(state.hp,130)
  assert.equal(state.skin,'sample-shore-blue')
  await page.evaluate(()=>{
    const {battle,input}=huntTest,hit=battle.strikeAbility.bind(battle)
    battle.strikeAbility=(volume,damage,name,area)=>{window.qaMove={damage,name};return hit(volume,damage,name,area)}
    input.press('mark');input.release('mark')
  })
  await page.waitForFunction(()=>window.qaMove?.name==='試験波')
  assert.equal(await page.evaluate(()=>qaMove.damage),35)
  assert.deepEqual(errors,[])
  console.log('Template quest, actor, field registration, skin preview, equipment and combat OK')
}finally{await browser?.close();await server?.close();rmSync(root,{recursive:true,force:true})}
