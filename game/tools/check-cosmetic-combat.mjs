import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{port:0,host:'127.0.0.1',watch:null,hmr:false},logLevel:'error'})
await server.listen()
let browser
try{
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox']})
  const page=await browser.newPage()
  await page.goto(server.resolvedUrls.local[0]+'?test&balance-harness')
  await page.waitForFunction(()=>window.huntBalance)
  const result=await page.evaluate(async()=>{
    await huntBalance.load('balance-fixed')
    const {battle}=await huntBalance.equip('greatsword'),actor=battle.hunter
    const {SkinAppearance}=await import('/src/skins/appearance.ts')
    const {runBatch}=await import('/tools/balance-policy.mjs'),args={id:'greatsword',profile:'core',seeds:[12345],trace:true}
    const path='models/monster001_v4.glb',target=name=>actor.appearanceTarget(name)
    const original=(await runBatch(args))[0],cases=[
      [{slot:'motion',path,clip:'Idle',event:'swing'}],
      [{slot:'model',path},{slot:'motion',path,clip:'Idle',event:'swing'},{slot:'texture',path:'hunters/greatsword.webp'},
       {slot:'weapon',path},{slot:'effect',path,event:'swing'},{slot:'intro',path},{slot:'victory',path}],
      [{slot:'palette',target:'weapon',color:'#375493'},{slot:'voice',path:'audio/sfx/hit-flesh.wav',event:'intro'},{slot:'sound',path:'audio/sfx/hit-armor.wav',event:'victory'}],
    ]
    const {acquireSkinTexture}=await import('/src/skins/texture.ts')
    const [first,second]=await Promise.all([1,2].map(()=>acquireSkinTexture('hunters/greatsword.webp')))
    if(first.texture!==second.texture)throw Error('Duplicate texture')
    let disposals=0
    first.texture.addEventListener('dispose',()=>disposals++)
    first.release();first.release()
    if(disposals!==0)throw Error('Released a shared texture')
    second.release()
    if(disposals!==1)throw Error('Texture was not released')
    const results=[]
    for(const layers of cases){
      const children=actor.root.children.length,skin=await SkinAppearance.attach({layers},target),old=battle.update
      try{
        skin.sample('intro',0,0)
        battle.update=function(...a){const v=old.apply(this,a);skin.sample(this.playerState,this.presentationTime,0);return v}
        const row=(await runBatch(args))[0]
        skin.sample('victory',0,0)
        results.push({same:JSON.stringify(original)===JSON.stringify(row),attacks:row.attacks.length,damage:row.damage})
      }finally{battle.update=old;skin.dispose()}
      if(children!==actor.root.children.length)throw Error('Leaked visual root')
    }
    return results
  })
  assert.ok(result.every(r=>r.same))
  console.log(JSON.stringify(result))
}finally{await browser?.close();await server.close()}
